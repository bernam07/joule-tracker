"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Dumbbell,
  FileUp,
  Flame,
  Footprints,
  Heart,
  Moon,
  Plus,
  RefreshCw,
  Smartphone,
  Timer,
  Trash2,
} from "lucide-react";
import {
  formatLocalDateIso,
  formatReadableDate,
  formatSleepMinutes,
  shiftIsoDate,
} from "@/lib/date";
import { loadHealthRange } from "@/lib/storage";
import { parseZeppCsv } from "@/lib/zepp-csv";
import type { HealthDailyMetrics, UserProfile, WorkoutItem } from "@/types/nutrition";

interface HelioSyncPanelProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  health: HealthDailyMetrics | null;
  profile: UserProfile;
  mode: "supabase" | "local";
  onSaveHealth: (metrics: HealthDailyMetrics) => Promise<void>;
  onImportBulkHealth: (list: HealthDailyMetrics[]) => Promise<number>;
  onRefresh: () => Promise<void>;
}

const STEP_BENCHMARK = 8000;
const SLEEP_BENCHMARK_MIN = 480; // 8h

const WORKOUT_PRESETS = [
  "Strength Training",
  "Fast Walking",
  "Running",
  "Cycling",
  "HIIT",
  "Padel",
];

export function HelioSyncPanel({
  selectedDate,
  onSelectDate,
  health,
  profile,
  mode,
  onSaveHealth,
  onImportBulkHealth,
  onRefresh,
}: HelioSyncPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [repairingToken, setRepairingToken] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentDaysMap, setRecentDaysMap] = useState<Record<string, boolean>>({});
  const [last7Dates, setLast7Dates] = useState<string[]>([]);

  useEffect(() => {
    const today = formatLocalDateIso();
    const dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      dates.push(shiftIsoDate(today, -i));
    }
    setLast7Dates(dates);

    void loadHealthRange(dates[0], today)
      .then((rows) => {
        const map: Record<string, boolean> = {};
        for (const r of rows) {
          if (r.active_calories > 0 || r.steps > 0 || (r.sleep_minutes ?? 0) > 0) {
            map[r.metric_date] = true;
          }
        }
        setRecentDaysMap(map);
      })
      .catch(() => {});
  }, [health, selectedDate]);

  const isPlaceholderToken =
    mode === "supabase" && profile.webhook_token === "joule-local-dev-token";

  const [manualActive, setManualActive] = useState(
    String(health?.active_calories ?? 0)
  );
  const [manualSteps, setManualSteps] = useState(String(health?.steps ?? 0));
  const [manualSleepHrs, setManualSleepHrs] = useState(
    health?.sleep_minutes ? (health.sleep_minutes / 60).toFixed(1) : ""
  );
  const [manualRhr, setManualRhr] = useState(
    health?.resting_hr ? String(health.resting_hr) : ""
  );

  // Quick workout composer state
  const [addingWorkout, setAddingWorkout] = useState(false);
  const [wkName, setWkName] = useState("Strength Training");
  const [wkDuration, setWkDuration] = useState("45");
  const [wkCalories, setWkCalories] = useState("");
  const [wkDistance, setWkDistance] = useState("");
  const [savingWorkout, setSavingWorkout] = useState(false);

  useEffect(() => {
    setManualActive(String(health?.active_calories ?? 0));
    setManualSteps(String(health?.steps ?? 0));
    setManualSleepHrs(
      health?.sleep_minutes ? (health.sleep_minutes / 60).toFixed(1) : ""
    );
    setManualRhr(health?.resting_hr ? String(health.resting_hr) : "");
  }, [health]);

  const webhookUrl = useMemo(() => {
    if (typeof window === "undefined") return "/api/health/webhook";
    return `${window.location.origin}/api/health/webhook`;
  }, []);

  const quickShortcutUrl = useMemo(() => {
    return `${webhookUrl}?token=${encodeURIComponent(profile.webhook_token)}`;
  }, [webhookUrl, profile.webhook_token]);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const repairPersonalToken = async () => {
    setRepairingToken(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/profile", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not generate personal sync token.");
        return;
      }
      await onRefresh();
      setFeedback("Personal sync token ready. Copy the Shortcut URL below.");
    } catch {
      setError("Network error while generating your sync token.");
    } finally {
      setRepairingToken(false);
    }
  };

  const handleRefreshNow = async () => {
    setRefreshing(true);
    setError(null);
    setFeedback(null);
    try {
      await onRefresh();
      setFeedback("Updated from Apple Health sync.");
    } catch {
      setError("Could not refresh metrics right now.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setFeedback(null);

    try {
      const text = await file.text();
      const parsed = parseZeppCsv(text);
      if (parsed.length === 0) {
        setError(
          "No valid rows found. Upload an ACTIVITY_*.csv or SLEEP_*.csv exported from Zepp."
        );
        return;
      }
      const count = await onImportBulkHealth(parsed);
      await onRefresh();
      setFeedback(`Imported ${count} day(s) of Zepp history.`);
    } catch {
      setError("Could not read the CSV file.");
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const sleepMins = manualSleepHrs.trim()
      ? Math.round(Number(manualSleepHrs.replace(",", ".")) * 60)
      : null;

    await onSaveHealth({
      metric_date: selectedDate,
      active_calories: Math.max(0, Math.round(Number(manualActive) || 0)),
      basal_calories: health?.basal_calories ?? 0,
      steps: Math.max(0, Math.round(Number(manualSteps) || 0)),
      sleep_minutes: sleepMins && sleepMins > 0 ? sleepMins : null,
      resting_hr: manualRhr.trim() ? Math.round(Number(manualRhr)) : null,
      hrv_ms: health?.hrv_ms ?? null,
      workouts: health?.workouts ?? [],
      source: "manual",
      synced_at: new Date().toISOString(),
    });
    setFeedback("Metrics saved.");
  };

  const stepsPct = Math.min(
    100,
    Math.round(((health?.steps ?? 0) / STEP_BENCHMARK) * 100)
  );
  const sleepPct = Math.min(
    100,
    Math.round(((health?.sleep_minutes ?? 0) / SLEEP_BENCHMARK_MIN) * 100)
  );

  const syncedTimeLabel = useMemo(() => {
    if (!health?.synced_at) return null;
    try {
      return new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(health.synced_at));
    } catch {
      return null;
    }
  }, [health?.synced_at]);

  const allWorkouts = health?.workouts ?? [];
  const autoExerciseEntry = allWorkouts.find((w) => w.auto_exercise);
  const workouts = allWorkouts.filter((w) => !w.auto_exercise);
  const totalWorkoutMin = workouts.reduce((s, w) => s + (w.duration_min || 0), 0);
  const totalWorkoutKcal = workouts.reduce((s, w) => s + (w.calories || 0), 0);

  const persistWorkouts = async (nextRealWorkouts: WorkoutItem[]) => {
    const merged: WorkoutItem[] = [
      ...nextRealWorkouts,
      ...(autoExerciseEntry ? [autoExerciseEntry] : []),
    ];
    await onSaveHealth({
      metric_date: selectedDate,
      active_calories: health?.active_calories ?? 0,
      basal_calories: health?.basal_calories ?? 0,
      steps: health?.steps ?? 0,
      sleep_minutes: health?.sleep_minutes ?? null,
      resting_hr: health?.resting_hr ?? null,
      hrv_ms: health?.hrv_ms ?? null,
      workouts: merged,
      source: health?.source ?? "manual",
      synced_at: health?.synced_at ?? new Date().toISOString(),
    });
  };

  const handleAddWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = wkName.trim();
    const durationMin = Math.max(1, Math.round(Number(wkDuration) || 0));
    if (!cleanName || durationMin <= 0) return;

    const calories = Math.max(0, Math.round(Number(wkCalories) || 0));
    const parsedDist = wkDistance.trim()
      ? Number(wkDistance.trim().replace(",", "."))
      : null;
    const distanceKm =
      parsedDist !== null && Number.isFinite(parsedDist) && parsedDist > 0
        ? Math.round(parsedDist * 100) / 100
        : null;

    const nowTime = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    setSavingWorkout(true);
    setError(null);
    try {
      await persistWorkouts([
        ...workouts,
        {
          name: cleanName,
          duration_min: durationMin,
          calories,
          distance_km: distanceKm,
          started_at: nowTime,
        },
      ]);
      setWkCalories("");
      setWkDistance("");
      setAddingWorkout(false);
      setFeedback(`Added workout: ${cleanName}.`);
    } finally {
      setSavingWorkout(false);
    }
  };

  const handleRemoveWorkout = async (indexToRemove: number) => {
    await persistWorkouts(workouts.filter((_, idx) => idx !== indexToRemove));
  };

  const formatWorkoutTime = (raw?: string | null): string | null => {
    if (!raw) return null;
    const hm = raw.match(/(\d{1,2}:\d{2})/);
    if (hm) return hm[1];
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(parsed);
    }
    return null;
  };

  const isStrengthWorkout = (name: string) =>
    /strength|weight|gym|lift|resist|força|muscul/i.test(name);

  return (
    <div className="space-y-4">
      {/* Last 7 days sync status strip */}
      {last7Dates.length > 0 && (
        <section
          aria-label="Last 7 days sync status"
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3"
        >
          <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
            <span className="font-semibold text-[var(--ink-primary)]">
              Last 7 days
            </span>
            <span>
              {Object.keys(recentDaysMap).length}/7 synced
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {last7Dates.map((iso) => {
              const [, m, d] = iso.split("-").map(Number);
              const dt = new Date(Number(iso.slice(0, 4)), (m || 1) - 1, d || 1);
              const weekday = new Intl.DateTimeFormat("en-US", {
                weekday: "narrow",
              }).format(dt);
              const isSelected = iso === selectedDate;
              const isSynced = Boolean(recentDaysMap[iso]);

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onSelectDate(iso)}
                  className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-xs tabular-nums transition-colors ${
                    isSelected
                      ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)] ring-1 ring-[var(--accent-vital)]/60"
                      : "text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]/60"
                  }`}
                >
                  <span className="text-[10px] font-medium">{weekday}</span>
                  <span className="font-display text-xs font-bold">{d}</span>
                  <span
                    aria-label={isSynced ? "Synced" : "Not synced"}
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSynced ? "bg-[var(--status-ok)]" : "bg-[var(--border-hairline)]"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary Strap Telemetry Sheet */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Helio Strap
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {formatReadableDate(selectedDate)}
              {health
                ? syncedTimeLabel
                  ? ` — synced at ${syncedTimeLabel}`
                  : " — synced"
                : " — waiting for sync"}
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefreshNow()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <Flame className="h-3.5 w-3.5 text-[var(--accent-vital)]" aria-hidden="true" />
              Active burn
            </span>
            <p className="mt-1.5 font-display text-2xl font-bold text-[var(--ink-primary)]">
              {health?.active_calories ?? 0}
              <span className="ml-1 font-sans text-xs font-normal text-[var(--ink-muted)]">
                kcal
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              Resting HR
            </span>
            <p className="mt-1.5 font-display text-2xl font-bold text-[var(--ink-primary)]">
              {health?.resting_hr ? `${health.resting_hr}` : "—"}
              {health?.resting_hr ? (
                <span className="ml-1 font-sans text-xs font-normal text-[var(--ink-muted)]">
                  bpm
                </span>
              ) : null}
              {health?.hrv_ms ? (
                <span className="ml-1.5 font-sans text-xs font-normal text-[var(--ink-muted)]">
                  ({health.hrv_ms} ms)
                </span>
              ) : null}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 tabular-nums">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                <Footprints className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Steps
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                {stepsPct}%
              </span>
            </div>
            <p className="mt-1.5 font-display text-2xl font-bold text-[var(--ink-primary)]">
              {(health?.steps ?? 0).toLocaleString("en-US")}
            </p>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
                style={{ width: `${stepsPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 tabular-nums">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                <Moon className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                Sleep
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                {sleepPct > 0 ? `${sleepPct}%` : ""}
              </span>
            </div>
            <p className="mt-1.5 font-display text-2xl font-bold text-[var(--ink-primary)]">
              {formatSleepMinutes(health?.sleep_minutes)}
            </p>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-sky-400 transition-[width] duration-300"
                style={{ width: `${sleepPct}%` }}
              />
            </div>
          </div>
        </div>

        {feedback && (
          <div className="mt-3 rounded-xl bg-[var(--status-ok-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-ok)]">
            {feedback}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-[var(--error-border)] bg-[var(--error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--error-ink)]"
          >
            {error}
          </div>
        )}
      </section>

      {/* Workouts logged on this day + quick Add workout */}
      <section
        aria-label="Workouts"
        className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              Workouts
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
              {workouts.length > 0
                ? `${workouts.length} ${workouts.length === 1 ? "session" : "sessions"}${
                    totalWorkoutMin > 0 ? ` — ${totalWorkoutMin} min` : ""
                  }${totalWorkoutKcal > 0 ? ` — ${totalWorkoutKcal} kcal` : ""}`
                : autoExerciseEntry
                  ? `${autoExerciseEntry.duration_min} min Apple Exercise Time synced`
                  : "No sessions logged yet"}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAddingWorkout((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {addingWorkout ? "Close" : "Add workout"}
          </button>
        </div>

        {autoExerciseEntry && workouts.length > 0 && (
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)]/60 bg-[var(--bg-subtle)]/40 px-5 py-2 text-xs text-[var(--ink-muted)] tabular-nums">
            <span>Apple Exercise Time</span>
            <strong className="font-display text-[var(--ink-primary)]">
              {autoExerciseEntry.duration_min} min
            </strong>
          </div>
        )}

        {addingWorkout && (
          <form
            onSubmit={handleAddWorkout}
            className="space-y-3 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 px-5 py-4"
          >
            <div className="flex flex-wrap gap-1.5">
              {WORKOUT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setWkName(preset)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    wkName === preset
                      ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                      : "bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="wk-name"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Workout name
              </label>
              <input
                id="wk-name"
                type="text"
                required
                value={wkName}
                onChange={(e) => setWkName(e.target.value)}
                placeholder="e.g. Strength Training"
                className="joule-input mt-1"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="wk-duration"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  Minutes
                </label>
                <input
                  id="wk-duration"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={600}
                  value={wkDuration}
                  onChange={(e) => setWkDuration(e.target.value)}
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="wk-calories"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  kcal (opt.)
                </label>
                <input
                  id="wk-calories"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={4000}
                  value={wkCalories}
                  onChange={(e) => setWkCalories(e.target.value)}
                  placeholder="205"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="wk-distance"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  km (opt.)
                </label>
                <input
                  id="wk-distance"
                  type="text"
                  inputMode="decimal"
                  pattern="^\d*([.,]\d*)?$"
                  value={wkDistance}
                  onChange={(e) =>
                    setWkDistance(e.target.value.replace(/[^0-9.,]/g, ""))
                  }
                  placeholder="1,24"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingWorkout}
              className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-60"
            >
              {savingWorkout ? "Saving..." : "Save workout"}
            </button>
          </form>
        )}

        {workouts.length > 0 && (
          <ul className="divide-y divide-[var(--border-hairline)]/70">
            {workouts.map((w, idx) => {
              const startLabel = formatWorkoutTime(w.started_at);
              const strength = isStrengthWorkout(w.name);
              return (
                <li
                  key={`${w.name}-${idx}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        strength
                          ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                          : "bg-sky-500/15 text-sky-400"
                      }`}
                    >
                      {strength ? (
                        <Dumbbell className="h-4 w-4" />
                      ) : (
                        <Footprints className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {w.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
                        {w.duration_min > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Timer className="h-3 w-3" aria-hidden="true" />
                            {w.duration_min} min
                          </span>
                        )}
                        {w.distance_km && w.distance_km > 0 ? (
                          <span>{w.distance_km.toFixed(2)} km</span>
                        ) : null}
                        {startLabel && <span>{startLabel}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    {w.calories > 0 && (
                      <div className="text-right">
                        <span className="font-display text-base font-bold text-[var(--accent-vital)]">
                          {w.calories}
                        </span>
                        <span className="ml-1 text-xs text-[var(--ink-muted)]">
                          kcal
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRemoveWorkout(idx)}
                      aria-label={`Remove ${w.name}`}
                      className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-red-500/15 hover:text-[var(--error-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Progressive Disclosure: auto-collapsed once data is already syncing! */}
      <details
        open={!health || isPlaceholderToken}
        className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 text-sm font-bold text-[var(--ink-primary)]">
          <span className="inline-flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
            iPhone Shortcut setup
          </span>
          <span className="text-xs font-medium text-[var(--ink-muted)] group-open:hidden">
            Show URL &amp; steps
          </span>
        </summary>

        <div className="space-y-4 border-t border-[var(--border-hairline)] px-5 pb-5 pt-4">
          <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
            Bridge your strap automatically via{" "}
            <strong className="text-[var(--ink-primary)]">
              Zepp → Apple Health → iOS Shortcuts
            </strong>
            . Set an iOS Automation for <em>When Zepp is closed</em> to sync hands-free.
          </p>

          {isPlaceholderToken && (
            <div className="rounded-xl border border-amber-500/35 bg-[var(--accent-vital-soft)] p-3.5 text-xs">
              <p className="font-bold text-[var(--accent-vital)]">
                Initialize your personal sync link
              </p>
              <button
                type="button"
                disabled={repairingToken}
                onClick={() => void repairPersonalToken()}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-vital)] px-3 py-1.5 text-xs font-bold text-[var(--accent-vital-ink)]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${repairingToken ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {repairingToken ? "Generating..." : "Generate sync link"}
              </button>
            </div>
          )}

          <div className="rounded-xl bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-primary)]">
                Apple Shortcut destination URL
              </span>
              <button
                type="button"
                onClick={() => void copyText("quick", quickShortcutUrl)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                {copiedField === "quick" ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--status-ok)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy URL
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 break-all text-[11px] text-[var(--ink-muted)]">
              {quickShortcutUrl}
            </p>
          </div>

          <ol className="space-y-2 text-xs leading-relaxed text-[var(--ink-muted)]">
            <li>
              <strong className="text-[var(--ink-primary)]">1. Zepp → Apple Health:</strong>{" "}
              Enable Apple Health under <em>Zepp → Profile → Third-Party Account Linking</em>.
            </li>
            <li>
              <strong className="text-[var(--ink-primary)]">2. Apple Shortcuts:</strong>{" "}
              Find today&apos;s Active Energy, Steps, Resting Heart Rate, Sleep (<em>Duration</em>), and optionally <strong>Exercise Minutes</strong>, then <strong>POST</strong> JSON (<code>active_calories</code>, <code>steps</code>, <code>resting_hr</code>, <code>sleep_minutes</code>, <code>exercise_minutes</code>) to the URL above.
            </li>
            <li>
              <strong className="text-[var(--ink-primary)]">3. Hands-free trigger:</strong>{" "}
              Add an iOS Automation for <em>When Zepp is closed → Run Immediately</em>.
            </li>
            <li>
              <strong className="text-[var(--ink-primary)]">4. Catch up missed days (Backfill):</strong>{" "}
              Wrap your Shortcut actions in <em>Repeat 7 times</em>, use <em>Adjust Date</em> (subtract <code>Repeat Index - 1</code> days from Current Date), filter each Health query to that date, and include <code>date</code> in the JSON body. The endpoint automatically saves each day without overwriting workouts.
            </li>
          </ol>
        </div>
      </details>

      {/* Manual edit & Zepp CSV archive import — also tucked cleanly until needed */}
      <details className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 text-sm font-bold text-[var(--ink-primary)]">
          <span>Manual override &amp; Zepp CSV import</span>
          <span className="text-xs font-medium text-[var(--ink-muted)] group-open:hidden">
            Edit
          </span>
        </summary>

        <div className="space-y-4 border-t border-[var(--border-hairline)] px-5 pb-5 pt-4">
          <form onSubmit={handleManualSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="helio-active-kcal"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  Active (kcal)
                </label>
                <input
                  id="helio-active-kcal"
                  type="number"
                  min={0}
                  max={6000}
                  value={manualActive}
                  onChange={(e) => setManualActive(e.target.value)}
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="helio-steps"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  Steps
                </label>
                <input
                  id="helio-steps"
                  type="number"
                  min={0}
                  max={100000}
                  value={manualSteps}
                  onChange={(e) => setManualSteps(e.target.value)}
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="helio-sleep"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  Sleep (hrs)
                </label>
                <input
                  id="helio-sleep"
                  type="text"
                  inputMode="decimal"
                  pattern="^\d*([.,]\d*)?$"
                  value={manualSleepHrs}
                  onChange={(e) =>
                    setManualSleepHrs(e.target.value.replace(/[^0-9.,]/g, ""))
                  }
                  placeholder="7.5"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="helio-rhr"
                  className="block text-xs text-[var(--ink-muted)]"
                >
                  RHR (bpm)
                </label>
                <input
                  id="helio-rhr"
                  type="number"
                  min={30}
                  max={140}
                  value={manualRhr}
                  onChange={(e) => setManualRhr(e.target.value)}
                  placeholder="55"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-[var(--bg-canvas)] hover:bg-white"
            >
              Save metrics
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
            <div>
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                Import Zepp CSV archive
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Supports ACTIVITY_*.csv &amp; SLEEP_*.csv
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleCsvUpload}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              Upload CSV
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
