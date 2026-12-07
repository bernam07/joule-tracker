import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { requireApiAuth } from "@/lib/supabase/server";
import type { DetectedFoodItem, PhotoAnalysisResult } from "@/types/nutrition";

const RequestSchema = z.object({
  query: z.string().trim().min(2, "Describe at least one food item.").max(500),
});

const SYSTEM_INSTRUCTION =
  "You are a clinical nutritionist specializing in USDA / European food composition. Given a plain-text meal description (in English or Portuguese), break it into individual food items with realistic portion weights, calories, and macros. Always respond with strict JSON only.";

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    meal_summary: { type: "string" },
    total_calories: { type: "number" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          estimated_grams: { type: "number" },
          calories: { type: "number" },
          protein_g: { type: "number" },
          carbs_g: { type: "number" },
          fat_g: { type: "number" },
          fiber_g: { type: "number" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          notes: { type: "string" },
        },
        required: [
          "name",
          "estimated_grams",
          "calories",
          "protein_g",
          "carbs_g",
          "fat_g",
          "fiber_g",
          "confidence",
        ],
      },
    },
  },
  required: ["meal_summary", "items", "total_calories"],
};

const DEFAULT_OPENROUTER_TEXT_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
];

function extractJson(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  const slice = first !== -1 && last > first ? candidate.slice(first, last + 1) : candidate;
  return JSON.parse(slice) as Record<string, unknown>;
}

function sanitize(
  raw: Record<string, unknown>,
  provider: "openrouter" | "gemini",
  modelUsed: string
): PhotoAnalysisResult {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: DetectedFoodItem[] = rawItems.map((entry) => {
    const item = entry as Record<string, unknown>;
    const conf = item.confidence;
    return {
      name: String(item.name || "Food item"),
      estimated_grams: Math.max(1, Math.round(Number(item.estimated_grams) || 100)),
      calories: Math.max(0, Math.round(Number(item.calories) || 0)),
      protein_g: Math.max(0, Math.round((Number(item.protein_g) || 0) * 10) / 10),
      carbs_g: Math.max(0, Math.round((Number(item.carbs_g) || 0) * 10) / 10),
      fat_g: Math.max(0, Math.round((Number(item.fat_g) || 0) * 10) / 10),
      fiber_g: Math.max(0, Math.round((Number(item.fiber_g) || 0) * 10) / 10),
      confidence: conf === "high" || conf === "medium" || conf === "low" ? conf : "medium",
      notes: typeof item.notes === "string" && item.notes.trim() ? item.notes.trim() : undefined,
    };
  });

  if (items.length === 0) {
    throw new Error("No foods could be parsed from that description.");
  }

  return {
    meal_summary:
      typeof raw.meal_summary === "string" && raw.meal_summary.trim()
        ? raw.meal_summary.trim()
        : "Estimated meal",
    items,
    total_calories: items.reduce((s, i) => s + i.calories, 0),
    provider_used: provider,
    model_used: modelUsed,
  };
}

export async function POST(request: NextRequest) {
  try {
    const authError = await requireApiAuth();
    if (authError) return authError;

    const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!openRouterKey && !geminiKey) {
      return NextResponse.json(
        { error: "No AI API key configured on the server." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input." },
        { status: 400 }
      );
    }

    const prompt = [
      `Meal description: "${parsed.data.query}"`,
      "Return realistic portion weights and nutritional values in English.",
      'Respond ONLY with valid JSON: {"meal_summary": string, "total_calories": number, "items": [{"name": string, "estimated_grams": number, "calories": number, "protein_g": number, "carbs_g": number, "fat_g": number, "fiber_g": number, "confidence": "high"|"medium"|"low", "notes": string}]}',
    ].join("\n");

    const orderRaw = (process.env.AI_PROVIDER_ORDER || "openrouter,gemini")
      .split(",")
      .map((s) => s.trim().toLowerCase());

    const providers: Array<"openrouter" | "gemini"> = [];
    for (const p of orderRaw) {
      if (p === "openrouter" && openRouterKey && !providers.includes("openrouter")) providers.push("openrouter");
      if (p === "gemini" && geminiKey && !providers.includes("gemini")) providers.push("gemini");
    }
    if (openRouterKey && !providers.includes("openrouter")) providers.push("openrouter");
    if (geminiKey && !providers.includes("gemini")) providers.push("gemini");

    for (const provider of providers) {
      try {
        if (provider === "openrouter") {
          const primary = process.env.OPENROUTER_MODEL?.trim();
          const fallbacks = (process.env.OPENROUTER_FALLBACK_MODELS || "")
            .split(",")
            .map((m) => m.trim())
            .filter(Boolean);
          const modelsList = Array.from(
            new Set([
              ...(primary ? [primary] : []),
              ...fallbacks,
              ...DEFAULT_OPENROUTER_TEXT_MODELS,
            ])
          );

          let succeeded: PhotoAnalysisResult | null = null;
          for (const model of modelsList) {
            try {
              const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${openRouterKey}`,
                  "Content-Type": "application/json",
                  "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://joule-tracker.vercel.app",
                  "X-Title": "Joule PWA",
                },
                body: JSON.stringify({
                  model,
                  temperature: 0.2,
                  messages: [
                    { role: "user", content: `${SYSTEM_INSTRUCTION}\n${prompt}` },
                  ],
                }),
              });
              if (!res.ok) continue;
              const json = (await res.json()) as {
                model?: string;
                choices?: Array<{ message?: { content?: string } }>;
              };
              const content = json.choices?.[0]?.message?.content;
              if (!content) continue;
              succeeded = sanitize(extractJson(content), "openrouter", json.model || model);
              break;
            } catch {
              continue;
            }
          }
          if (!succeeded) throw new Error("All OpenRouter models failed");
          return NextResponse.json(succeeded);
        } else {
          const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
          const client = new GoogleGenAI({ apiKey: geminiKey! });
          const interaction = await client.interactions.create({
            model,
            store: false,
            system_instruction: SYSTEM_INSTRUCTION,
            input: prompt,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: RESPONSE_SCHEMA,
            },
          });
          if (!interaction.output_text) throw new Error("Empty Gemini response");
          return NextResponse.json(
            sanitize(extractJson(interaction.output_text), "gemini", model)
          );
        }
      } catch (err) {
        console.warn(`[estimate-text] provider ${provider} failed:`, err);
      }
    }

    return NextResponse.json(
      { error: "Could not estimate that meal right now. Try searching by name or manual entry." },
      { status: 502 }
    );
  } catch (err) {
    console.error("[estimate-text] unexpected error:", err);
    return NextResponse.json({ error: "Failed to estimate meal." }, { status: 500 });
  }
}
