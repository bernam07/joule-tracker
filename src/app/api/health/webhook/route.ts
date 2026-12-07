import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import type { HealthDailyMetrics, WorkoutItem } from "@/types/nutrition";

// Buffer em memória para testes locais quando Supabase ainda não está configurado
const globalForHealth = globalThis as unknown as {
  __jouleLocalHealth?: Record<string, HealthDailyMetrics>;
};

function getLocalStore(): Record<string, HealthDailyMetrics> {
  if (!globalForHealth.__jouleLocalHealth) {
    globalForHealth.__jouleLocalHealth = {};
  }
  return globalForHealth.__jouleLocalHealth;
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeDate(raw: unknown): string {
  if (typeof raw === "string") {
    const match = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  }
  return todayIsoDate();
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Normaliza payloads vindos de:
 * 1) Atalho nativo da Apple (iOS Shortcuts) — JSON plano
 * 2) App Health Auto Export — formato { data: { metrics: [...], workouts: [...] } }
 */
function normalizePayload(body: Record<string, unknown>): HealthDailyMetrics {
  const nowIso = new Date().toISOString();

  // Caso 2: Health Auto Export
  if (body.data && typeof body.data === "object") {
    const dataObj = body.data as {
      metrics?: Array<{ name?: string; data?: Array<{ qty?: number; date?: string; totalSleep?: number; avg?: number }> }>;
      workouts?: Array<{
        name?: string;
        duration?: number;
        activeEnergyBurned?: { qty?: number };
        start?: string;
      }>;
    };

    const metrics = dataObj.metrics ?? [];
    let metricDate = todayIsoDate();
    let activeCalories = 0;
    let basalCalories = 0;
    let steps = 0;
    let sleepMinutes: number | null = null;
    let restingHr: number | null = null;
    let hrvMs: number | null = null;

    for (const m of metrics) {
      const name = (m.name || "").toLowerCase();
      const samples = m.data ?? [];
      if (samples.length === 0) continue;
      if (samples[0]?.date) metricDate = normalizeDate(samples[0].date);

      const sumQty = samples.reduce((acc, s) => acc + num(s.qty), 0);
      const lastQty = num(samples[samples.length - 1]?.qty ?? samples[samples.length - 1]?.avg);

      if (name.includes("active_energy")) activeCalories = Math.round(sumQty);
      else if (name.includes("basal_energy")) basalCalories = Math.round(sumQty);
      else if (name.includes("step_count")) steps = Math.round(sumQty);
      else if (name.includes("sleep")) {
        const hrs = samples.reduce((acc, s) => acc + num(s.totalSleep ?? s.qty), 0);
        sleepMinutes = hrs > 24 ? Math.round(hrs) : Math.round(hrs * 60);
      } else if (name.includes("resting_heart_rate")) {
        restingHr = Math.round(lastQty);
      } else if (name.includes("heart_rate_variability")) {
        hrvMs = Math.round(lastQty * 10) / 10;
      }
    }

    const workouts: WorkoutItem[] = (dataObj.workouts ?? []).map((w) => ({
      name: w.name || "Workout",
      duration_min: Math.round(num(w.duration) / 60),
      calories: Math.round(num(w.activeEnergyBurned?.qty)),
      started_at: w.start,
    }));

    return {
      metric_date: metricDate,
      active_calories: activeCalories,
      basal_calories: basalCalories,
      steps,
      sleep_minutes: sleepMinutes,
      resting_hr: restingHr,
      hrv_ms: hrvMs,
      workouts,
      source: "health_auto_export",
      synced_at: nowIso,
    };
  }

  // Caso 1: JSON plano enviado pelo Atalho da Apple (Shortcuts)
  const workoutsRaw = Array.isArray(body.workouts) ? body.workouts : [];
  const workouts: WorkoutItem[] = workoutsRaw.map((w: Record<string, unknown>) => ({
    name: String(w.name || "Workout"),
    duration_min: Math.round(num(w.duration_min ?? w.duration)),
    calories: Math.round(num(w.calories)),
    started_at: typeof w.started_at === "string" ? w.started_at : undefined,
  }));

  const sleepVal = body.sleep_minutes ?? body.sleep_hours;
  let sleepMinutes: number | null = null;
  if (sleepVal !== undefined && sleepVal !== null && sleepVal !== "") {
    const s = num(sleepVal);
    sleepMinutes = body.sleep_hours !== undefined ? Math.round(s * 60) : Math.round(s);
  }

  return {
    metric_date: normalizeDate(body.date ?? body.metric_date),
    active_calories: Math.round(num(body.active_calories ?? body.active_kcal)),
    basal_calories: Math.round(num(body.basal_calories ?? body.basal_kcal)),
    steps: Math.round(num(body.steps)),
    sleep_minutes: sleepMinutes,
    resting_hr: body.resting_hr ? Math.round(num(body.resting_hr)) : null,
    hrv_ms: body.hrv_ms ? Math.round(num(body.hrv_ms) * 10) / 10 : null,
    workouts,
    source: "apple_health_shortcut",
    synced_at: nowIso,
  };
}

function extractToken(request: NextRequest): string | null {
  const headerToken = request.headers.get("x-webhook-token")?.trim();
  if (headerToken) return headerToken;

  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const token = extractToken(request);
    if (!token) {
      return NextResponse.json(
        { error: "Missing auth token (pass X-Webhook-Token or Authorization: Bearer)." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const normalized = normalizePayload(body);

    const supabaseAdmin = createSupabaseAdminClient();
    if (supabaseAdmin) {
      const { data: profile, error: profileErr } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("webhook_token", token)
        .single();

      if (profileErr || !profile) {
        return NextResponse.json(
          { error: "Invalid webhook token." },
          { status: 401 }
        );
      }

      const { error: upsertErr } = await supabaseAdmin
        .from("health_daily_metrics")
        .upsert(
          {
            user_id: profile.id,
            ...normalized,
          },
          { onConflict: "user_id,metric_date" }
        );

      if (upsertErr) {
        console.error("[health/webhook] upsert error:", upsertErr);
        return NextResponse.json(
          { error: "Failed to save metrics to Supabase." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        storage: "supabase",
        metrics: normalized,
      });
    }

    // Modo local dev (sem Supabase configurado)
    const expectedLocal = process.env.LOCAL_WEBHOOK_TOKEN || "joule-local-dev-token";
    if (token !== expectedLocal) {
      return NextResponse.json(
        { error: "Invalid local token. Check your token in the Helio / Zepp tab." },
        { status: 401 }
      );
    }

    const store = getLocalStore();
    store[normalized.metric_date] = normalized;

    return NextResponse.json({
      ok: true,
      storage: "local-memory",
      metrics: normalized,
    });
  } catch (err) {
    console.error("[health/webhook] error:", err);
    return NextResponse.json(
      { error: "Invalid JSON payload or internal webhook error." },
      { status: 400 }
    );
  }
}

export async function GET(request: NextRequest) {
  if (isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Method not allowed in cloud mode. Use authenticated POST." },
      { status: 405 }
    );
  }

  const dateParam = request.nextUrl.searchParams.get("date");
  const store = getLocalStore();

  if (dateParam) {
    return NextResponse.json({ metrics: store[dateParam] ?? null });
  }
  return NextResponse.json({ days: Object.values(store) });
}
