import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import type { HealthDailyMetrics, WorkoutItem } from "@/types/nutrition";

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
    const trimmed = raw.trim();
    // YYYY-MM-DD or YYYY/MM/DD (also matches ISO timestamps like 2026-12-08T14:00:00Z)
    const iso = trimmed.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) {
      return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
    }
    // DD/MM/YYYY or DD-MM-YYYY (common on Portuguese iPhones)
    const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    }
    // Natural date strings from Apple Shortcuts (e.g. "Dec 8, 2026 at 10:00" or "8 Dec 2026")
    const cleaned = trimmed.replace(/\s+at\s+.*$/i, "").replace(/\s+às\s+.*$/i, "");
    const parsed = new Date(cleaned);
    if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  return todayIsoDate();
}

/**
 * Parses a single numeric token, tolerating Portuguese decimal commas ("420,5"),
 * spaces ("8 650"), thousands dots ("8.650"), and trailing units ("420 kcal").
 */
function parseSingleNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw !== "string") return null;

  let s = raw.trim();
  if (!s) return null;

  // Keep only digits, comma, dot, and minus sign
  const match = s.match(/-?\d[\d\s.,]*/);
  if (!match) return null;
  s = match[0].replace(/[\s\u00A0]/g, "");

  // Handle localized separators safely without corrupting 3-decimal HealthKit floats (e.g. "52.424" kcal):
  // - Both "," and "." present: whichever appears last is the decimal separator ("1.234,5" or "1,234.5")
  // - Multiple dots ("1.234.567") or multiple commas ("1,234,567"): thousands separators -> strip all
  // - Single comma ("420,5"): decimal comma -> "."
  // - Single dot ("52.424", "0.412", "7.5"): ALWAYS a standard decimal point!
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (s.includes(",")) {
    const commaCount = (s.match(/,/g) || []).length;
    s = commaCount > 1 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if ((s.match(/\./g) || []).length > 1) {
    s = s.replace(/\./g, "");
  }

  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Extracts numbers from scalars, arrays, or newline-separated lists (as iOS Shortcuts
 * often outputs when passing "Find Health Samples" directly without a Calculate action).
 */
function extractNumbers(raw: unknown): number[] {
  if (raw === null || raw === undefined || raw === "") return [];
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? [raw] : [];
  }
  if (Array.isArray(raw)) {
    return raw.flatMap((item) => extractNumbers(item));
  }
  if (typeof raw === "string") {
    const lines = raw.split(/[\r\n;]+/).map((l) => l.trim()).filter(Boolean);
    const out: number[] = [];
    for (const line of lines) {
      const n = parseSingleNumber(line);
      if (n !== null) out.push(n);
    }
    return out;
  }
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    return extractNumbers(obj.qty ?? obj.value ?? obj.avg);
  }
  return [];
}

function sumMetric(raw: unknown): number {
  const nums = extractNumbers(raw);
  return nums.reduce((acc, n) => acc + n, 0);
}

function parseSleepToMinutes(raw: unknown, preferHours: boolean): number {
  const tokens: unknown[] = [];

  const collect = (val: unknown) => {
    if (val === null || val === undefined || val === "") return;
    if (Array.isArray(val)) {
      val.forEach(collect);
      return;
    }
    if (typeof val === "object") {
      const obj = val as Record<string, unknown>;
      collect(obj.duration ?? obj.totalSleep ?? obj.qty ?? obj.value);
      return;
    }
    if (typeof val === "string") {
      val
        .split(/[\r\n;]+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((line) => tokens.push(line));
      return;
    }
    tokens.push(val);
  };

  collect(raw);
  if (tokens.length === 0) return 0;

  let explicitMinutes = 0;
  let plainNumericSum = 0;
  let hasColonDuration = false;

  for (const token of tokens) {
    if (typeof token === "number") {
      if (Number.isFinite(token) && token > 0) plainNumericSum += token;
      continue;
    }
    if (typeof token !== "string") continue;

    // HH:MM:SS (e.g. "1:16:59" from Apple Shortcuts Duration for stages >= 1 hour)
    const hms = token.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
    if (hms) {
      hasColonDuration = true;
      explicitMinutes += Number(hms[1]) * 60 + Number(hms[2]) + Number(hms[3]) / 60;
      continue;
    }

    // Two-part colon format ("25:00" or "5:56"):
    // Apple Shortcuts formats Health Sample Duration < 1 hour as MM:SS (e.g. "9:59" = 9m 59s),
    // whereas a single standalone string sent via sleep_hours (e.g. "5:56") is H:MM.
    const twoPart = token.match(/^(\d{1,2}):(\d{2})$/);
    if (twoPart) {
      hasColonDuration = true;
      const a = Number(twoPart[1]);
      const b = Number(twoPart[2]);
      if (preferHours && tokens.length === 1 && a <= 24) {
        explicitMinutes += a * 60 + b;
      } else {
        explicitMinutes += a + b / 60;
      }
      continue;
    }

    // Textual units: "1 hr, 15 min", "5h 56m", "42 min", "1800 sec", "2 horas 10 minutos"
    const lower = token.toLowerCase();
    const hrMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:hours?|hrs?|horas?|h)\b/);
    const minMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:minutes?|mins?|minutos?|m)\b/);
    const secMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:seconds?|secs?|segundos?|s)\b/);

    if (hrMatch || minMatch || secMatch) {
      const hrs = hrMatch ? Number(hrMatch[1].replace(",", ".")) : 0;
      const mins = minMatch ? Number(minMatch[1].replace(",", ".")) : 0;
      const secs = secMatch ? Number(secMatch[1].replace(",", ".")) : 0;
      explicitMinutes += hrs * 60 + mins + secs / 60;
      continue;
    }

    const n = parseSingleNumber(token);
    if (n !== null && n > 0) {
      plainNumericSum += n;
    }
  }

  let numericMinutes = 0;
  if (plainNumericSum > 0) {
    if (hasColonDuration || plainNumericSum > 1440) {
      // Inside a colon-formatted Shortcuts Duration list, bare numbers like "59" are sub-minute seconds!
      numericMinutes = plainNumericSum / 60;
    } else if (preferHours && plainNumericSum <= 24) {
      numericMinutes = plainNumericSum * 60; // hours -> minutes
    } else {
      numericMinutes = plainNumericSum; // minutes
    }
  }

  return explicitMinutes + numericMinutes;
}

function latestMetric(raw: unknown): number | null {
  const nums = extractNumbers(raw).filter((n) => n > 0);
  if (nums.length === 0) return null;
  return nums[nums.length - 1];
}

function splitLines(raw: unknown): string[] {
  if (raw === null || raw === undefined || raw === "") return [];
  if (Array.isArray(raw)) {
    return raw.flatMap((v) => splitLines(v));
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? [String(raw)] : [];
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\r\n;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * Zips parallel iOS Shortcuts fields (workout_names, workout_durations, workout_calories,
 * workout_distances, workout_starts) OR parses a standard workouts JSON array.
 * Lets users add Workouts in Apple Shortcuts with ONE "Find Health Samples" block and zero loops!
 */
function parseWorkoutsFromBody(body: Record<string, unknown>): WorkoutItem[] {
  if (Array.isArray(body.workouts) && body.workouts.length > 0) {
    const parsedList: WorkoutItem[] = [];
    for (const entry of body.workouts) {
      if (!entry || typeof entry !== "object") continue;
      const w = entry as Record<string, unknown>;
      const rawDur = w.duration_min ?? w.duration;
      const durationMin = Math.round(parseSleepToMinutes(rawDur, false));
      const calories = Math.round(sumMetric(w.calories ?? w.energy));
      const distRaw = parseSingleNumber(w.distance_km ?? w.distance);
      const distanceKm =
        distRaw !== null && distRaw > 0
          ? Math.round((distRaw > 100 ? distRaw / 1000 : distRaw) * 100) / 100
          : null;
      parsedList.push({
        name: String(w.name || "Workout").trim() || "Workout",
        duration_min: Math.max(0, durationMin),
        calories: Math.max(0, calories),
        distance_km: distanceKm,
        started_at:
          typeof w.started_at === "string" && w.started_at.trim()
            ? w.started_at.trim()
            : null,
      });
    }
    return parsedList;
  }

  const names = splitLines(body.workout_names ?? body.workout_name);
  const durations = splitLines(body.workout_durations ?? body.workout_duration);
  const caloriesList = splitLines(body.workout_calories ?? body.workout_energy);
  const distances = splitLines(body.workout_distances ?? body.workout_distance);
  const starts = splitLines(body.workout_starts ?? body.workout_start);

  const count = Math.max(names.length, durations.length, caloriesList.length);
  if (count === 0) return [];

  const out: WorkoutItem[] = [];
  for (let i = 0; i < count; i++) {
    const rawName = names[i]?.trim();
    const rawDur = durations[i];
    const rawCal = caloriesList[i];
    const rawDist = distances[i];
    const rawStart = starts[i]?.trim();

    const durationMin = rawDur ? Math.round(parseSleepToMinutes(rawDur, false)) : 0;
    const calories = rawCal ? Math.round(parseSingleNumber(rawCal) ?? 0) : 0;
    const distNum = rawDist ? parseSingleNumber(rawDist) : null;
    // If distance > 100, assume meters -> convert to km
    const distanceKm =
      distNum !== null && distNum > 0
        ? Math.round((distNum > 100 ? distNum / 1000 : distNum) * 100) / 100
        : null;

    if (!rawName && durationMin === 0 && calories === 0) continue;

    out.push({
      name: rawName || "Workout",
      duration_min: Math.max(0, durationMin),
      calories: Math.max(0, calories),
      distance_km: distanceKm,
      started_at: rawStart || null,
    });
  }

  return out;
}

/**
 * Normalizes payloads from:
 * 1) Apple iOS Shortcuts (flat JSON or Form body, resilient to PT commas, units & sample lists)
 * 2) Health Auto Export app ({ data: { metrics: [...], workouts: [...] } })
 */
function normalizePayload(body: Record<string, unknown>): HealthDailyMetrics {
  const nowIso = new Date().toISOString();

  // Case 2: Health Auto Export
  if (body.data && typeof body.data === "object") {
    const dataObj = body.data as {
      metrics?: Array<{
        name?: string;
        data?: Array<{ qty?: number; date?: string; totalSleep?: number; avg?: number }>;
      }>;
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

      const sumQty = samples.reduce((acc, s) => acc + sumMetric(s.qty), 0);
      const lastQty = latestMetric(
        samples[samples.length - 1]?.qty ?? samples[samples.length - 1]?.avg
      );

      if (name.includes("active_energy")) activeCalories = Math.round(sumQty);
      else if (name.includes("basal_energy")) basalCalories = Math.round(sumQty);
      else if (name.includes("step_count")) steps = Math.round(sumQty);
      else if (name.includes("sleep")) {
        const val = samples.reduce(
          (acc, s) => acc + sumMetric(s.totalSleep ?? s.qty),
          0
        );
        if (val > 0) {
          sleepMinutes = val > 24 ? Math.round(val) : Math.round(val * 60);
        }
      } else if (name.includes("resting_heart_rate") && lastQty) {
        const rounded = Math.round(lastQty);
        if (rounded >= 25 && rounded <= 220) restingHr = rounded;
      } else if (name.includes("heart_rate_variability") && lastQty && lastQty > 0) {
        hrvMs = Math.round(lastQty * 10) / 10;
      }
    }

    const workouts: WorkoutItem[] = (dataObj.workouts ?? []).map((w) => ({
      name: w.name || "Workout",
      duration_min: Math.round(sumMetric(w.duration) / 60),
      calories: Math.round(sumMetric(w.activeEnergyBurned?.qty)),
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

  // Case 1: Flat payload from Apple Shortcuts
  const workouts = parseWorkoutsFromBody(body);

  // Optional Apple Exercise Minutes (Find Health Samples -> Apple Exercise Time / Exercise Minutes)
  const rawExercise =
    body.exercise_minutes ?? body.exercise_time ?? body.apple_exercise_time;
  if (rawExercise !== undefined && rawExercise !== null && rawExercise !== "") {
    const exMin = Math.round(parseSleepToMinutes(rawExercise, false));
    if (exMin > 0) {
      workouts.push({
        name: "Exercise Time",
        duration_min: exMin,
        calories: 0,
        auto_exercise: true,
      });
    }
  }

  let sleepMinutes: number | null = null;
  const rawSleepSec = body.sleep_seconds;
  const rawSleepMin = body.sleep_minutes;
  const rawSleepHrs = body.sleep_hours ?? body.sleep;

  if (rawSleepSec !== undefined && rawSleepSec !== null && rawSleepSec !== "") {
    const secs = sumMetric(rawSleepSec);
    if (secs > 0) sleepMinutes = Math.round(secs / 60);
  } else if (rawSleepMin !== undefined && rawSleepMin !== null && rawSleepMin !== "") {
    const mins = Math.round(parseSleepToMinutes(rawSleepMin, false));
    if (mins > 0) sleepMinutes = mins;
  } else if (rawSleepHrs !== undefined && rawSleepHrs !== null && rawSleepHrs !== "") {
    const mins = Math.round(parseSleepToMinutes(rawSleepHrs, true));
    if (mins > 0) sleepMinutes = mins;
  }

  // Clamp resting_hr to DB CHECK constraint (25..220) or null
  const rhrRaw = latestMetric(body.resting_hr ?? body.rhr ?? body.heart_rate);
  const restingHr =
    rhrRaw !== null && Math.round(rhrRaw) >= 25 && Math.round(rhrRaw) <= 220
      ? Math.round(rhrRaw)
      : null;

  const hrvRaw = latestMetric(body.hrv_ms ?? body.hrv);
  const hrvMs =
    hrvRaw !== null && hrvRaw > 0 ? Math.round(hrvRaw * 10) / 10 : null;

  return {
    metric_date: normalizeDate(body.date ?? body.metric_date),
    active_calories: Math.round(
      sumMetric(body.active_calories ?? body.active_kcal ?? body.active_energy)
    ),
    basal_calories: Math.round(
      sumMetric(body.basal_calories ?? body.basal_kcal ?? body.basal_energy)
    ),
    steps: Math.round(sumMetric(body.steps ?? body.step_count)),
    sleep_minutes: sleepMinutes,
    resting_hr: restingHr,
    hrv_ms: hrvMs,
    workouts,
    source: "apple_health_shortcut",
    synced_at: nowIso,
  };
}

function extractToken(request: NextRequest, body?: Record<string, unknown>): string | null {
  const headerToken = request.headers.get("x-webhook-token")?.trim();
  if (headerToken) return headerToken;

  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }

  const queryToken = request.nextUrl.searchParams.get("token")?.trim();
  if (queryToken) return queryToken;

  if (body && typeof body.token === "string" && body.token.trim()) {
    return body.token.trim();
  }

  return null;
}

async function parseRequestBody(request: NextRequest): Promise<Record<string, unknown>> {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    const out: Record<string, unknown> = {};
    for (const [k, v] of params.entries()) out[k] = v;
    return out;
  }

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const out: Record<string, unknown> = {};
    for (const [k, v] of formData.entries()) {
      out[k] = typeof v === "string" ? v : await v.text();
    }
    return out;
  }

  const rawText = (await request.text()).trim();
  if (!rawText) return {};

  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    // Fallback if iOS Shortcuts sent form-encoded body without content-type header
    if (rawText.includes("=")) {
      const params = new URLSearchParams(rawText);
      const out: Record<string, unknown> = {};
      for (const [k, v] of params.entries()) out[k] = v;
      if (Object.keys(out).length > 0) return out;
    }
    throw new Error("Invalid JSON body");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseRequestBody(request);
    const token = extractToken(request, body);

    if (!token) {
      return NextResponse.json(
        {
          error:
            "Missing auth token. Pass X-Webhook-Token header, Authorization: Bearer, or ?token=... in the URL.",
        },
        { status: 401 }
      );
    }

    // Support both single-day payload AND multi-day batch payload ({ days: [...] })
    const rawDays: Record<string, unknown>[] = Array.isArray(body.days)
      ? (body.days.filter((d): d is Record<string, unknown> => Boolean(d && typeof d === "object")))
      : [body];

    const normalizedDays = rawDays.map((dayBody) => normalizePayload(dayBody));

    const supabaseAdmin = createSupabaseAdminClient();
    if (supabaseAdmin) {
      const { data: profile, error: profileErr } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("webhook_token", token)
        .maybeSingle();

      if (profileErr) {
        console.error("[health/webhook] profile lookup error:", profileErr);
        return NextResponse.json(
          {
            error: `Supabase permission/query error: ${profileErr.message}`,
          },
          { status: 500 }
        );
      }

      if (!profile) {
        return NextResponse.json(
          {
            error:
              "Invalid webhook token. Open Joule -> Strap tab, refresh the page, and copy your personal token.",
          },
          { status: 401 }
        );
      }

      const dates = normalizedDays.map((d) => d.metric_date);
      const { data: existingRows } = await supabaseAdmin
        .from("health_daily_metrics")
        .select("metric_date, workouts")
        .eq("user_id", profile.id)
        .in("metric_date", dates);

      const existingMap = new Map<string, WorkoutItem[]>();
      for (const row of existingRows ?? []) {
        existingMap.set(
          String(row.metric_date),
          Array.isArray(row.workouts) ? (row.workouts as WorkoutItem[]) : []
        );
      }

      const finalDays: HealthDailyMetrics[] = normalizedDays.map((day) => {
        const existingWorkouts = existingMap.get(day.metric_date) ?? [];
        const incomingReal = day.workouts.filter((w) => !w.auto_exercise);
        const incomingAuto = day.workouts.filter((w) => w.auto_exercise);
        const existingReal = existingWorkouts.filter((w) => !w.auto_exercise);
        const existingAuto = existingWorkouts.filter((w) => w.auto_exercise);

        return {
          ...day,
          workouts: [
            ...(incomingReal.length > 0 ? incomingReal : existingReal),
            ...(incomingAuto.length > 0 ? incomingAuto : existingAuto),
          ],
        };
      });

      const { error: upsertErr } = await supabaseAdmin
        .from("health_daily_metrics")
        .upsert(
          finalDays.map((d) => ({
            user_id: profile.id,
            ...d,
          })),
          { onConflict: "user_id,metric_date" }
        );

      if (upsertErr) {
        console.error("[health/webhook] upsert error:", upsertErr);
        return NextResponse.json(
          {
            error: "Failed to save metrics to Supabase.",
            details: upsertErr.message,
          },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        storage: "supabase",
        synced_days: finalDays.length,
        metrics: finalDays[finalDays.length - 1],
        days: finalDays.length > 1 ? finalDays : undefined,
      });
    }

    if (isSupabaseServerConfigured()) {
      return NextResponse.json(
        {
          error:
            "Server missing SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) in environment variables.",
        },
        { status: 503 }
      );
    }

    const expectedLocal = process.env.LOCAL_WEBHOOK_TOKEN || "joule-local-dev-token";
    if (token !== expectedLocal) {
      return NextResponse.json(
        { error: "Invalid local token. Check your token in the Strap tab." },
        { status: 401 }
      );
    }

    const store = getLocalStore();
    for (const day of normalizedDays) {
      store[day.metric_date] = day;
    }

    return NextResponse.json({
      ok: true,
      storage: "local-memory",
      synced_days: normalizedDays.length,
      metrics: normalizedDays[normalizedDays.length - 1],
    });
  } catch (err) {
    console.error("[health/webhook] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Webhook payload error: ${err.message}`
            : "Invalid JSON payload or internal webhook error.",
      },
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
