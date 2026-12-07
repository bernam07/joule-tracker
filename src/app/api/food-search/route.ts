import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/supabase/server";
import { searchWholeFoods, type FoodSearchItem } from "@/lib/whole-foods";

interface OffSearchProduct {
  code?: string;
  product_name_en?: string;
  product_name?: string;
  product_name_pt?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

function toNum(v: number | string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseServing(q: number | string | undefined, label?: string): number {
  const n = Number(q);
  if (Number.isFinite(n) && n > 0 && n <= 2000) return Math.round(n);
  if (label) {
    const m = label.match(/(\d+(?:[.,]\d+)?)\s*(?:g|ml)\b/i);
    if (m) {
      const parsed = Number(m[1].replace(",", "."));
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 2000) {
        return Math.round(parsed);
      }
    }
  }
  return 100;
}

export async function GET(request: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  const localMatches = searchWholeFoods(q);

  if (q.length < 2) {
    return NextResponse.json({ results: localMatches });
  }

  try {
    const url = new URL("https://world.openfoodfacts.org/cgi/search.pl");
    url.searchParams.set("search_terms", q);
    url.searchParams.set("search_simple", "1");
    url.searchParams.set("action", "process");
    url.searchParams.set("json", "1");
    url.searchParams.set("page_size", "10");
    url.searchParams.set(
      "fields",
      "code,product_name,product_name_en,product_name_pt,brands,serving_size,serving_quantity,nutriments"
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "JoulePWA/1.0 (personal-calorie-tracker)",
        Accept: "application/json",
      },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!res.ok) {
      return NextResponse.json({ results: localMatches });
    }

    const json = (await res.json()) as { products?: OffSearchProduct[] };
    const offResults: FoodSearchItem[] = [];

    for (const p of json.products ?? []) {
      const name =
        p.product_name_en?.trim() ||
        p.product_name?.trim() ||
        p.product_name_pt?.trim();
      if (!name) continue;

      const n = p.nutriments ?? {};
      let kcal = toNum(n["energy-kcal_100g"]);
      if (kcal === 0 && n["energy-kj_100g"]) {
        kcal = Math.round(toNum(n["energy-kj_100g"]) / 4.184);
      }
      if (kcal === 0 && toNum(n["proteins_100g"]) === 0 && toNum(n["carbohydrates_100g"]) === 0) {
        continue;
      }

      offResults.push({
        id: `off-${p.code || name}`,
        name,
        brand: p.brands?.split(",")[0]?.trim() || null,
        source: "open_food_facts",
        default_grams: parseServing(p.serving_quantity, p.serving_size),
        serving_label: p.serving_size || null,
        per_100g: {
          calories: Math.round(kcal),
          protein_g: Math.round(toNum(n["proteins_100g"]) * 10) / 10,
          carbs_g: Math.round(toNum(n["carbohydrates_100g"]) * 10) / 10,
          fat_g: Math.round(toNum(n["fat_100g"]) * 10) / 10,
          fiber_g: Math.round(toNum(n["fiber_100g"]) * 10) / 10,
        },
      });
    }

    return NextResponse.json({
      results: [...localMatches, ...offResults].slice(0, 14),
    });
  } catch {
    // Still return instant whole-food matches if Open Food Facts is slow/unreachable
    return NextResponse.json({ results: localMatches });
  }
}
