"use client";

import { ChevronRight, Dumbbell, Flame, Footprints, Heart, Moon } from "lucide-react";
import { formatSleepMinutes } from "@/lib/date";
import type {
  FoodEntry,
  HealthDailyMetrics,
  UserProfile,
} from "@/types/nutrition";

interface EnergyLedgerProps {
  entries: FoodEntry[];
  health: HealthDailyMetrics | null;
  profile: UserProfile;
  onOpenHelioTab: () => void;
}

const TOTAL_TICKS = 28;

export function EnergyLedger({
  entries,
  health,
  profile,
  onOpenHelioTab,
}: EnergyLedgerProps) {
  const consumedKcal = entries.reduce((sum, e) => sum + e.calories, 0);
  const consumedProtein =
    Math.round(entries.reduce((sum, e) => sum + Number(e.protein_g || 0), 0) * 10) /
    10;
  const consumedCarbs =
    Math.round(entries.reduce((sum, e) => sum + Number(e.carbs_g || 0), 0) * 10) /
    10;
  const consumedFat =
    Math.round(entries.reduce((sum, e) => sum + Number(e.fat_g || 0), 0) * 10) /
    10;

  const activeKcal = health?.active_calories ?? 0;
  const bonusKcal = profile.add_active_calories ? activeKcal : 0;
  const effectiveBudget = Math.max(1, profile.daily_calorie_goal + bonusKcal);

  const remaining = effectiveBudget - consumedKcal;
  const isOver = remaining < 0;

  const filledTicks = Math.min(
    TOTAL_TICKS,
    Math.round((consumedKcal / effectiveBudget) * TOTAL_TICKS)
  );
  const baseTicks = Math.min(
    TOTAL_TICKS,
    Math.round((profile.daily_calorie_goal / effectiveBudget) * TOTAL_TICKS)
  );

  const macros = [
    {
      label: "Protein",
      value: consumedProtein,
      goal: profile.protein_goal_g,
      color: "var(--macro-protein)",
    },
    {
      label: "Carbs",
      value: consumedCarbs,
      goal: profile.carbs_goal_g,
      color: "var(--macro-carbs)",
    },
    {
      label: "Fat",
      value: consumedFat,
      goal: profile.fat_goal_g,
      color: "var(--macro-fat)",
    },
  ];

  return (
    <section
      aria-label="Daily energy instrument"
      className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <div className="p-5">
        {/* Primary readout: Remaining calories first (decision-oriented) */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              {isOver ? "Over daily budget" : "Remaining today"}
            </p>
            <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
              <span
                className={`font-display text-[2.5rem] font-bold leading-none tracking-tight ${
                  isOver ? "text-[var(--status-over)]" : "text-[var(--ink-primary)]"
                }`}
              >
                {Math.abs(remaining).toLocaleString("en-US")}
              </span>
              <span className="text-sm font-medium text-[var(--ink-muted)]">
                kcal
              </span>
            </div>
          </div>

          <div className="text-right tabular-nums">
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Eaten / Budget
            </p>
            <p className="mt-1 font-display text-base font-semibold text-[var(--ink-primary)]">
              {consumedKcal.toLocaleString("en-US")}{" "}
              <span className="text-[var(--ink-muted)]">
                / {effectiveBudget.toLocaleString("en-US")}
              </span>
            </p>
          </div>
        </div>

        {/* Signature 28-tick Segmented Thermal Gauge */}
        <div className="mt-4">
          <div
            role="progressbar"
            aria-label="Daily calorie gauge"
            aria-valuenow={consumedKcal}
            aria-valuemin={0}
            aria-valuemax={effectiveBudget}
            className="grid grid-cols-28 gap-1"
            style={{ gridTemplateColumns: `repeat(${TOTAL_TICKS}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: TOTAL_TICKS }).map((_, idx) => {
              const isFilled = idx < filledTicks;
              const isBonusZone = bonusKcal > 0 && idx >= baseTicks;

              let bg = "var(--bg-subtle)";
              if (isFilled) {
                bg = isOver
                  ? "var(--status-over)"
                  : isBonusZone
                    ? "var(--accent-vital)"
                    : "#38BDF8";
              } else if (isBonusZone) {
                bg = "rgba(245, 158, 11, 0.25)";
              }

              return (
                <span
                  key={idx}
                  className="h-4 rounded-[3px] transition-colors duration-200"
                  style={{ backgroundColor: bg }}
                />
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
            <span>
              {profile.daily_calorie_goal.toLocaleString("en-US")} base
            </span>
            {activeKcal > 0 ? (
              <span className="font-medium text-[var(--accent-vital)]">
                +{activeKcal.toLocaleString("en-US")} active from strap
                {!profile.add_active_calories ? " (paused)" : ""}
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenHelioTab}
                className="font-medium text-[var(--accent-vital)] hover:underline"
              >
                Sync Helio Strap
              </button>
            )}
          </div>
        </div>

        {/* 3 Macro Columns with explicit Left / Over feedback */}
        <div className="mt-5 grid grid-cols-3 gap-3.5 border-t border-[var(--border-hairline)] pt-4">
          {macros.map((m) => {
            const diff = Math.round(m.goal - m.value);
            const over = diff < 0;
            const pct = m.goal > 0 ? Math.min(100, (m.value / m.goal) * 100) : 0;

            return (
              <div key={m.label} className="min-w-0">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    {m.label}
                  </span>
                  <span className="font-display text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
                    {Math.round(m.value)}
                    <span className="font-normal text-[var(--ink-muted)]">
                      /{m.goal}g
                    </span>
                  </span>
                </div>

                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: over ? "var(--status-over)" : m.color,
                    }}
                  />
                </div>

                <p
                  className={`mt-1 text-[11px] font-medium tabular-nums ${
                    over ? "text-[var(--status-over)]" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {over ? `${Math.abs(diff)}g over` : `${diff}g left`}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Flush Helio Strap telemetry band */}
      {health && (
        <button
          type="button"
          onClick={onOpenHelioTab}
          className="flex w-full items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-5 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
              <Footprints className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
              <strong className="font-display font-semibold">
                {health.steps.toLocaleString("en-US")}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
              <Flame className="h-3.5 w-3.5 text-[var(--accent-vital)]" aria-hidden="true" />
              <strong className="font-display font-semibold">
                {health.active_calories}
              </strong>
              <span className="text-[var(--ink-muted)]">kcal</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
              <Moon className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <strong className="font-display font-semibold">
                {formatSleepMinutes(health.sleep_minutes)}
              </strong>
            </span>
            {health.resting_hr ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
                <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                <strong className="font-display font-semibold">
                  {health.resting_hr}
                </strong>
                <span className="text-[var(--ink-muted)]">bpm</span>
              </span>
            ) : null}
            {health.workouts &&
            health.workouts.filter((w) => !w.auto_exercise).length > 0 ? (
              <span className="inline-flex items-center gap-1 text-[var(--accent-vital)]">
                <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                <strong className="font-display font-semibold">
                  {health.workouts.filter((w) => !w.auto_exercise).length}
                </strong>
              </span>
            ) : null}
          </div>

          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
        </button>
      )}
    </section>
  );
}
