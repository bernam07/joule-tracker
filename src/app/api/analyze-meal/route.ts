import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { DetectedFoodItem, PhotoAnalysisResult } from "@/types/nutrition";

const RequestSchema = z.object({
  imageBase64: z.string().min(50, "Imagem inválida ou demasiado pequena."),
  mimeType: z
    .enum(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"])
    .default("image/jpeg"),
  contextNote: z.string().max(400).optional(),
});

const SYSTEM_INSTRUCTION =
  "És um nutricionista clínico rigoroso especializado em estimativa visual de porções e composição nutricional (Tabela da Composição de Alimentos de Portugal / USDA). Devolve sempre JSON estrito sem texto fora do objeto JSON.";

const MEAL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    meal_summary: {
      type: "string",
      description: "Nome curto e natural do prato em português europeu.",
    },
    items: {
      type: "array",
      description: "Lista de cada alimento ou componente visível na refeição.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Nome do alimento em português europeu (ex: Peito de frango grelhado).",
          },
          estimated_grams: {
            type: "number",
            description: "Peso estimado da porção visível em gramas.",
          },
          calories: {
            type: "number",
            description: "Calorias estimadas (kcal) para essa porção.",
          },
          protein_g: { type: "number", description: "Proteína em gramas." },
          carbs_g: { type: "number", description: "Hidratos de carbono em gramas." },
          fat_g: { type: "number", description: "Gordura em gramas." },
          fiber_g: { type: "number", description: "Fibra em gramas." },
          confidence: {
            type: "string",
            enum: ["high", "medium", "low"],
            description: "Grau de confiança na identificação e estimativa da porção.",
          },
          notes: {
            type: "string",
            description: "Nota breve sobre preparação ou suposições (ex: inclui ~5g de azeite).",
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
      description: "Soma total das calorias de todos os itens.",
    },
  },
  required: ["meal_summary", "items", "total_calories"],
};

const DEFAULT_OPENROUTER_MODELS = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "qwen/qwen3.8-27b:free",
  "openrouter/free",
];

function buildUserPrompt(contextNote?: string): string {
  return [
    "Analisa esta fotografia de refeição e estima as calorias e macronutrientes de cada alimento visível.",
    "Sê realista com porções portuguesas/europeias e considera gorduras de confeção prováveis (ex: azeite em salteados ou saladas), indicando-o nas notas.",
    "Devolve todos os nomes em português europeu.",
    contextNote?.trim() ? `Nota adicional do utilizador: ${contextNote.trim()}` : "",
    'Responde APENAS com JSON válido neste formato exato: {"meal_summary": string, "total_calories": number, "items": [{"name": string, "estimated_grams": number, "calories": number, "protein_g": number, "carbs_g": number, "fat_g": number, "fiber_g": number, "confidence": "high"|"medium"|"low", "notes": string}]}',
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
      name: String(item.name || "Alimento detetado"),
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
    throw new Error("O modelo não conseguiu identificar alimentos na fotografia.");
  }

  return {
    meal_summary:
      typeof raw.meal_summary === "string" && raw.meal_summary.trim()
        ? raw.meal_summary.trim()
        : "Refeição analisada",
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

  const modelsList = Array.from(
    new Set([
      ...(envPrimary ? [envPrimary] : []),
      ...(envFallbacks.length > 0 ? envFallbacks : DEFAULT_OPENROUTER_MODELS),
    ])
  );

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      "X-Title": "Joule PWA",
    },
    body: JSON.stringify({
      model: modelsList[0],
      models: modelsList,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_INSTRUCTION },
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
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`OpenRouter HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const json = (await response.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = json.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenRouter devolveu resposta vazia.");
  }

  const parsed = extractJsonObject(content);
  return sanitizeResult(parsed, "openrouter", json.model || modelsList[0]);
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
    throw new Error("Gemini devolveu resposta vazia.");
  }

  const parsed = extractJsonObject(rawText);
  return sanitizeResult(parsed, "gemini", model);
}

export async function POST(request: NextRequest) {
  try {
    const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    if (!openRouterKey && !geminiKey) {
      return NextResponse.json(
        {
          error:
            "Nenhuma chave de IA configurada (.env.local). Adiciona OPENROUTER_API_KEY (recomendado) e/ou GEMINI_API_KEY.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Pedido inválido." },
        { status: 400 }
      );
    }

    const { imageBase64, mimeType, contextNote } = parsed.data;
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");

    if (cleanBase64.length > 8_000_000) {
      return NextResponse.json(
        { error: "A imagem é demasiado grande. Comprime ou escolhe uma foto mais leve." },
        { status: 413 }
      );
    }

    const userPrompt = buildUserPrompt(contextNote);

    // Ordem configurável: por defeito OpenRouter primeiro -> fallback automático para Gemini Flash-Lite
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
    return NextResponse.json(
      {
        error:
          "Todos os providers de visão atingiram o limite ou falharam temporariamente. Tenta novamente dentro de instantes.",
      },
      { status: 502 }
    );
  } catch (err) {
    console.error("[analyze-meal] unexpected error:", err);
    return NextResponse.json(
      { error: "Não foi possível analisar a fotografia agora. Verifica a ligação e tenta novamente." },
      { status: 500 }
    );
  }
}
