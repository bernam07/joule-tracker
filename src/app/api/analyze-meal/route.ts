import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { requireApiAuth } from "@/lib/supabase/server";
import type { DetectedFoodItem, PhotoAnalysisResult } from "@/types/nutrition";

const RequestSchema = z.object({
  imageBase64: z.string().min(50, "Invalid or too small image."),
  mimeType: z
    .enum(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"])
    .default("image/jpeg"),
  contextNote: z.string().max(400).optional(),
});

const SYSTEM_INSTRUCTION =
  "You are a rigorous clinical nutritionist specializing in visual portion estimation and nutritional composition (USDA / European food databases). Always return strict JSON with no text outside the JSON object.";

const MEAL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    meal_summary: {
      type: "string",
      description: "Short, natural title for the dish in English.",
    },
    items: {
      type: "array",
      description: "List of each food item or component visible in the meal.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Food name in English (e.g., Grilled chicken breast).",
          },
          estimated_grams: {
            type: "number",
            description: "Estimated visible portion weight in grams.",
          },
          calories: {
            type: "number",
            description: "Estimated calories (kcal) for this portion.",
          },
          protein_g: { type: "number", description: "Protein in grams." },
          carbs_g: { type: "number", description: "Carbohydrates in grams." },
          fat_g: { type: "number", description: "Fat in grams." },
          fiber_g: { type: "number", description: "Fiber in grams." },
          confidence: {
            type: "string",
            enum: ["high", "medium", "low"],
            description: "Confidence level in item identification and portion estimate.",
          },
          notes: {
            type: "string",
            description: "Brief note on preparation or assumptions (e.g., includes ~5g olive oil).",
          },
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
    total_calories: {
      type: "number",
      description: "Total sum of calories across all items.",
    },
  },
  required: ["meal_summary", "items", "total_calories"],
};

// Verified live vision-capable :free models on OpenRouter
const DEFAULT_OPENROUTER_VISION_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "openrouter/free",
];

function buildUserPrompt(contextNote?: string): string {
  return [
    SYSTEM_INSTRUCTION,
    "Analyze this meal photo and estimate the calories and macronutrients for every visible food item.",
    "Be realistic with portion sizes and account for likely cooking fats or dressings (e.g. olive oil, butter, sauces), noting them briefly.",
    "Return all names and notes in English.",
    contextNote?.trim() ? `Additional user note: ${contextNote.trim()}` : "",
    'Respond ONLY with valid JSON in this exact shape: {"meal_summary": string, "total_calories": number, "items": [{"name": string, "estimated_grams": number, "calories": number, "protein_g": number, "carbs_g": number, "fat_g": number, "fiber_g": number, "confidence": "high"|"medium"|"low", "notes": string}]}',
  ]
    .filter(Boolean)
    .join("\n");
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const slice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;

  return JSON.parse(slice) as Record<string, unknown>;
}

function sanitizeResult(
  raw: Record<string, unknown>,
  provider: "openrouter" | "gemini",
  modelUsed: string
): PhotoAnalysisResult {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: DetectedFoodItem[] = rawItems.map((entry) => {
    const item = entry as Record<string, unknown>;
    const conf = item.confidence;
    return {
      name: String(item.name || "Detected food item"),
      estimated_grams: Math.max(1, Math.round(Number(item.estimated_grams) || 100)),
      calories: Math.max(0, Math.round(Number(item.calories) || 0)),
      protein_g: Math.max(0, Math.round((Number(item.protein_g) || 0) * 10) / 10),
      carbs_g: Math.max(0, Math.round((Number(item.carbs_g) || 0) * 10) / 10),
      fat_g: Math.max(0, Math.round((Number(item.fat_g) || 0) * 10) / 10),
      fiber_g: Math.max(0, Math.round((Number(item.fiber_g) || 0) * 10) / 10),
      confidence:
        conf === "high" || conf === "medium" || conf === "low" ? conf : "medium",
      notes: typeof item.notes === "string" && item.notes.trim() ? item.notes.trim() : undefined,
    };
  });

  if (items.length === 0) {
    throw new Error("Could not identify any food items in this photo.");
  }

  return {
    meal_summary:
      typeof raw.meal_summary === "string" && raw.meal_summary.trim()
        ? raw.meal_summary.trim()
        : "Analyzed meal",
    items,
    total_calories: items.reduce((acc, i) => acc + i.calories, 0),
    provider_used: provider,
    model_used: modelUsed,
  };
}

async function analyzeWithOpenRouter(
  apiKey: string,
  cleanBase64: string,
  mimeType: string,
  userPrompt: string
): Promise<PhotoAnalysisResult> {
  const envPrimary = process.env.OPENROUTER_MODEL?.trim();
  const envFallbacks = (process.env.OPENROUTER_FALLBACK_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const modelsToTry = Array.from(
    new Set([
      ...(envPrimary ? [envPrimary] : []),
      ...envFallbacks,
      ...DEFAULT_OPENROUTER_VISION_MODELS,
    ])
  );

  const attemptErrors: string[] = [];

  for (const model of modelsToTry) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 22000);

      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://joule-tracker.vercel.app",
          "X-Title": "Joule PWA",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          // Keep instructions inside the user turn for 100% compatibility with Gemma & vision models
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: userPrompt },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${mimeType};base64,${cleanBase64}`,
                  },
                },
              ],
            },
          ],
        }),
      }).finally(() => clearTimeout(timeout));

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        attemptErrors.push(`${model} (${response.status}): ${errText.slice(0, 120)}`);
        continue;
      }

      const json = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
      };

      const rawContent = json.choices?.[0]?.message?.content;
      const content =
        typeof rawContent === "string"
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent.map((p) => p.text || "").join("\n")
            : "";

      if (!content.trim()) {
        attemptErrors.push(`${model}: empty response`);
        continue;
      }

      const parsed = extractJsonObject(content);
      return sanitizeResult(parsed, "openrouter", json.model || model);
    } catch (err) {
      attemptErrors.push(
        `${model}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  throw new Error(attemptErrors.slice(0, 3).join(" | "));
}

async function analyzeWithGemini(
  apiKey: string,
  cleanBase64: string,
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "image/heif",
  userPrompt: string
): Promise<PhotoAnalysisResult> {
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const client = new GoogleGenAI({ apiKey });

  const interaction = await client.interactions.create({
    model,
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: [
      { type: "text", text: userPrompt },
      {
        type: "image",
        data: cleanBase64,
        mime_type: mimeType,
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: MEAL_RESPONSE_SCHEMA,
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = extractJsonObject(rawText);
  return sanitizeResult(parsed, "gemini", model);
}

export async function POST(request: NextRequest) {
  try {
    const authError = await requireApiAuth();
    if (authError) return authError;

    const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    if (!openRouterKey && !geminiKey) {
      return NextResponse.json(
        {
          error:
            "No AI API key configured on the server. Add OPENROUTER_API_KEY and/or GEMINI_API_KEY in Vercel Environment Variables.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    const { imageBase64, mimeType, contextNote } = parsed.data;
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");

    if (cleanBase64.length > 8_000_000) {
      return NextResponse.json(
        { error: "Image is too large. Choose or capture a smaller photo." },
        { status: 413 }
      );
    }

    const userPrompt = buildUserPrompt(contextNote);

    const orderRaw = (process.env.AI_PROVIDER_ORDER || "openrouter,gemini")
      .split(",")
      .map((s) => s.trim().toLowerCase());

    const providers: Array<"openrouter" | "gemini"> = [];
    for (const p of orderRaw) {
      if (p === "openrouter" && openRouterKey && !providers.includes("openrouter")) {
        providers.push("openrouter");
      }
      if (p === "gemini" && geminiKey && !providers.includes("gemini")) {
        providers.push("gemini");
      }
    }
    if (openRouterKey && !providers.includes("openrouter")) providers.push("openrouter");
    if (geminiKey && !providers.includes("gemini")) providers.push("gemini");

    const errors: string[] = [];

    for (const provider of providers) {
      try {
        const result =
          provider === "openrouter"
            ? await analyzeWithOpenRouter(openRouterKey!, cleanBase64, mimeType, userPrompt)
            : await analyzeWithGemini(geminiKey!, cleanBase64, mimeType, userPrompt);

        return NextResponse.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[analyze-meal] provider ${provider} failed, trying fallback:`, msg);
        errors.push(`${provider}: ${msg}`);
      }
    }

    console.error("[analyze-meal] all providers failed:", errors);
    const briefDetail = errors[0]?.slice(0, 180) || "Upstream vision error";
    return NextResponse.json(
      {
        error: `Vision analysis failed (${briefDetail}).`,
      },
      { status: 502 }
    );
  } catch (err) {
    console.error("[analyze-meal] unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to analyze the photo right now. Check your connection and try again." },
      { status: 500 }
    );
  }
}
