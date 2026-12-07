"use client";

import { Activity, Flame, Footprints, Heart, Moon } from "lucide-react";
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
  const effectiveBudget =
    profile.daily_calorie_goal + (profile.add_active_calories ? activeKcal : 0);

  const remaining = effectiveBudget - consumedKcal;
  const isOver = remaining < 0;

  const baseSharePct =
    effectiveBudget > 0
      ? Math.min(100, (profile.daily_calorie_goal / effectiveBudget) * 100)
      : 100;
  const consumedPct =
    effectiveBudget > 0
      ? Math.min(100, (consumedKcal / effectiveBudget) * 100)
      : 0;

  const macros = [
    {
      label: "Proteína",
      value: consumedProtein,
      goal: profile.protein_goal_g,
      color: "var(--macro-protein)",
    },
    {
      label: "Hidratos",
      value: consumedCarbs,
      goal: profile.carbs_goal_g,
      color: "var(--macro-carbs)",
    },
    {
      label: "Gordura",
      value: consumedFat,
      goal: profile.fat_goal_g,
      color: "var(--macro-fat)",
    },
  ];

  return (
    <section
      aria-label="Balanço energético do dia"
      className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
    >
      {/* Topo do balanço: Ingerido vs Restante */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--ink-muted)]">
            Consumido hoje
          </p>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-4xl font-extrabold tracking-tight text-[var(--ink-primary)]">
              {consumedKcal.toLocaleString("pt-PT")}
            </span>
            <span className="text-sm font-semibold text-[var(--ink-muted)]">
              / {effectiveBudget.toLocaleString("pt-PT")} kcal
            </span>
          </div>
        </div>

        <div className="text-right tabular-nums">
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
              isOver
                ? "bg-[var(--accent-burn-soft)] text-[var(--accent-burn)]"
                : "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
            }`}
          >
            {isOver
              ? `+${Math.abs(remaining).toLocaleString("pt-PT")} kcal acima`
              : `Restam ${remaining.toLocaleString("pt-PT")} kcal`}
          </span>
        </div>
      </div>

      {/* Barra de Equilíbrio Energético (Centro visual da app) */}
      <div className="mt-4">
        <div
          className="relative h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
          role="progressbar"
          aria-label="Progresso calórico diário"
          aria-valuenow={consumedKcal}
          aria-valuemin={0}
          aria-valuemax={effectiveBudget}
        >
          {/* Zona extra desbloqueada pelas calorias ativas da Helio Strap */}
          {profile.add_active_calories && activeKcal > 0 && (
            <div
              className="absolute inset-y-0 right-0 bg-[#FED7AA]/75"
              style={{ width: `${Math.max(0, 100 - baseSharePct)}%` }}
              title={`+${activeKcal} kcal ativas da Helio Strap`}
            />
          )}

          {/* Progresso ingerido */}
          <div
            className="relative h-full rounded-full transition-[width] duration-300"
            style={{
              width: `${consumedPct}%`,
              backgroundColor: isOver
                ? "var(--accent-burn)"
                : "var(--accent-vital)",
            }}
          />

          {/* Marcador da meta base quando há bónus Helio */}
          {profile.add_active_calories && activeKcal > 0 && (
            <div
              className="absolute inset-y-0 w-0.5 bg-[var(--ink-primary)]/40"
              style={{ left: `${baseSharePct}%` }}
              aria-hidden="true"
            />
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
          <span>
            Meta base {profile.daily_calorie_goal.toLocaleString("pt-PT")} kcal
          </span>
          {activeKcal > 0 ? (
            <span className="font-semibold text-[var(--accent-burn)]">
              +{activeKcal.toLocaleString("pt-PT")} kcal ativas Helio Strap
              {!profile.add_active_calories ? " (não somadas)" : ""}
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenHelioTab}
              className="font-semibold text-[var(--accent-vital)] underline decoration-emerald-700/40 underline-offset-2 hover:text-emerald-900"
            >
              Ligar Helio Strap (Apple Health)
            </button>
          )}
        </div>
      </div>

      {/* Faixa dos 3 macronutrientes */}
      <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--border-hairline)] pt-4">
        {macros.map((m) => {
          const pct = m.goal > 0 ? Math.min(100, (m.value / m.goal) * 100) : 0;
          return (
            <div key={m.label} className="min-w-0">
              <div className="flex items-baseline justify-between gap-1 text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">
                  {m.label}
                </span>
                <span className="text-[var(--ink-muted)] tabular-nums">
                  {Math.round(m.value)}/{m.goal}g
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${pct}%`, backgroundColor: m.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Pulso Amazfit Helio Strap (dados sincronizados) */}
      {health && (
        <div className="mt-4 rounded-2xl bg-[var(--bg-subtle)] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
              <Activity className="h-3.5 w-3.5 text-[var(--accent-burn)]" aria-hidden="true" />
              Amazfit Helio Strap
            </span>
            <button
              type="button"
              onClick={onOpenHelioTab}
              className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              Detalhes
            </button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2 text-xs tabular-nums">
            <div className="flex flex-col">
              <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                <Footprints className="h-3 w-3" aria-hidden="true" />
                Passos
              </span>
              <span className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {health.steps.toLocaleString("pt-PT")}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                <Flame className="h-3 w-3" aria-hidden="true" />
                Ativas
              </span>
              <span className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {health.active_calories} kcal
              </span>
            </div>
            <div className="flex flex-col">
              <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                <Moon className="h-3 w-3" aria-hidden="true" />
                Sono
              </span>
              <span className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {formatSleepMinutes(health.sleep_minutes)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                <Heart className="h-3 w-3" aria-hidden="true" />
                FC Rep.
              </span>
              <span className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {health.resting_hr ? `${health.resting_hr} bpm` : "—"}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
