import { NextRequest, NextResponse } from "next/server";
import type { BarcodeProduct } from "@/types/nutrition";

interface OpenFoodFactsResponse {
  status?: number;
  product?: {
    product_name_pt?: string;
    product_name?: string;
    generic_name_pt?: string;
    generic_name?: string;
    brands?: string;
    image_front_small_url?: string;
    image_url?: string;
    serving_size?: string;
    serving_quantity?: number | string;
    nutriscore_grade?: string;
    nutriments?: Record<string, number | string | undefined>;
  };
}

function toNum(value: number | string | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseServingGrams(
  servingQuantity: number | string | undefined,
  servingSizeLabel: string | undefined
): number {
  const q = Number(servingQuantity);
  if (Number.isFinite(q) && q > 0 && q <= 2000) return Math.round(q);

  if (servingSizeLabel) {
    const match = servingSizeLabel.match(/(\d+(?:[.,]\d+)?)\s*(?:g|ml)\b/i);
    if (match) {
      const parsed = Number(match[1].replace(",", "."));
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 2000) {
        return Math.round(parsed);
      }
    }
  }
  return 100;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = code.replace(/\D/g, "");

  if (cleanCode.length < 8 || cleanCode.length > 14) {
    return NextResponse.json(
      { error: "Código de barras inválido. Deve ter entre 8 e 14 dígitos." },
      { status: 400 }
    );
  }

  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${cleanCode}.json?fields=product_name,product_name_pt,generic_name,generic_name_pt,brands,image_front_small_url,image_url,serving_size,serving_quantity,nutriscore_grade,nutriments`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "JoulePWA/1.0 (personal-calorie-tracker)",
        Accept: "application/json",
      },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Produto não encontrado na base Open Food Facts." },
        { status: 404 }
      );
    }

    const json = (await res.json()) as OpenFoodFactsResponse;
    if (json.status !== 1 || !json.product) {
      return NextResponse.json(
        { error: "Produto não encontrado. Podes registá-lo manualmente ou pela foto do rótulo." },
        { status: 404 }
      );
    }

    const p = json.product;
    const n = p.nutriments ?? {};

    // Open Food Facts pode devolver energy-kcal_100g ou energy-kj_100g
    let kcal100 = toNum(n["energy-kcal_100g"]);
    if (kcal100 === 0 && n["energy-kj_100g"]) {
      kcal100 = Math.round(toNum(n["energy-kj_100g"]) / 4.184);
    }

    const product: BarcodeProduct = {
      barcode: cleanCode,
      name:
        p.product_name_pt?.trim() ||
        p.product_name?.trim() ||
        p.generic_name_pt?.trim() ||
        p.generic_name?.trim() ||
        `Produto ${cleanCode}`,
      brand: p.brands?.split(",")[0]?.trim() || null,
      image_url: p.image_front_small_url || p.image_url || null,
      serving_size_label: p.serving_size || null,
      serving_grams: parseServingGrams(p.serving_quantity, p.serving_size),
      per_100g: {
        calories: Math.round(kcal100),
        protein_g: Math.round(toNum(n["proteins_100g"]) * 10) / 10,
        carbs_g: Math.round(toNum(n["carbohydrates_100g"]) * 10) / 10,
        fat_g: Math.round(toNum(n["fat_100g"]) * 10) / 10,
        fiber_g: Math.round(toNum(n["fiber_100g"]) * 10) / 10,
      },
      nutriscore: p.nutriscore_grade ? p.nutriscore_grade.toUpperCase() : null,
    };

    return NextResponse.json(product);
  } catch (err) {
    console.error("[barcode] lookup failed:", err);
    return NextResponse.json(
      { error: "Erro ao consultar Open Food Facts. Verifica a ligação à internet." },
      { status: 502 }
    );
  }
}
