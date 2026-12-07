"use client";

import { useEffect, useState } from "react";
import { Cloud, LogIn, LogOut, Share, ShieldCheck } from "lucide-react";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type { UserProfile } from "@/types/nutrition";

interface SettingsPanelProps {
  profile: UserProfile;
  mode: "supabase" | "local";
  userEmail: string | null;
  onSaveProfile: (profile: UserProfile) => Promise<void>;
  onAuthChange: () => Promise<void>;
}

interface MacroSplit {
  protein: number;
  carbs: number;
  fat: number;
}

const MACRO_PRESETS: Array<{ label: string; split: MacroSplit }> = [
  { label: "Balanced 30/40/30", split: { protein: 30, carbs: 40, fat: 30 } },
  { label: "High Protein 35/40/25", split: { protein: 35, carbs: 40, fat: 25 } },
  { label: "Lean Cut 40/35/25", split: { protein: 40, carbs: 35, fat: 25 } },
  { label: "Low Carb 35/20/45", split: { protein: 35, carbs: 20, fat: 45 } },
];

function deriveSplitFromProfile(p: UserProfile): MacroSplit {
  const pKcal = Math.max(0, p.protein_goal_g) * 4;
  const cKcal = Math.max(0, p.carbs_goal_g) * 4;
  const fKcal = Math.max(0, p.fat_goal_g) * 9;
  const total = pKcal + cKcal + fKcal;

  if (total <= 0) {
    return { protein: 30, carbs: 40, fat: 30 };
  }

  const protein = Math.round((pKcal / total) * 100);
  const carbs = Math.round((cKcal / total) * 100);
  const fat = Math.max(0, 100 - protein - carbs);
  return { protein, carbs, fat };
}

function gramsFromSplit(calories: number, split: MacroSplit) {
  const kcal = Math.max(800, calories || 2000);
  return {
    protein_goal_g: Math.max(20, Math.round((kcal * (split.protein / 100)) / 4)),
    carbs_goal_g: Math.max(0, Math.round((kcal * (split.carbs / 100)) / 4)),
    fat_goal_g: Math.max(10, Math.round((kcal * (split.fat / 100)) / 9)),
  };
}

export function SettingsPanel({
  profile,
  mode,
  userEmail,
  onSaveProfile,
  onAuthChange,
}: SettingsPanelProps) {
  const [form, setForm] = useState<UserProfile>(profile);
  const [macroMode, setMacroMode] = useState<"percent" | "grams">("percent");
  const [split, setSplit] = useState<MacroSplit>(() =>
    deriveSplitFromProfile(profile)
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const supabaseReady = isSupabaseConfigured();

  useEffect(() => {
    setForm(profile);
    setSplit(deriveSplitFromProfile(profile));
  }, [profile]);

  const totalPct = split.protein + split.carbs + split.fat;
  const pctDiff = totalPct - 100;
  const splitValid = totalPct === 100;

  const applySplit = (nextSplit: MacroSplit, nextCalories = form.daily_calorie_goal) => {
    setSplit(nextSplit);
    setSavedMsg(null);
    const computed = gramsFromSplit(nextCalories, nextSplit);
    setForm((prev) => ({
      ...prev,
      daily_calorie_goal: nextCalories,
      ...computed,
    }));
  };

  const handleCaloriesChange = (nextCalories: number) => {
    const safeKcal = Math.max(0, nextCalories);
    setSavedMsg(null);
    if (macroMode === "percent" && splitValid && safeKcal >= 800) {
      const computed = gramsFromSplit(safeKcal, split);
      setForm((prev) => ({
        ...prev,
        daily_calorie_goal: safeKcal,
        ...computed,
      }));
    } else {
      setForm((prev) => ({ ...prev, daily_calorie_goal: safeKcal }));
    }
  };

  const normalizeSplitTo100 = () => {
    if (totalPct <= 0) {
      applySplit({ protein: 30, carbs: 40, fat: 30 });
      return;
    }
    const protein = Math.round((split.protein / totalPct) * 100);
    const carbs = Math.round((split.carbs / totalPct) * 100);
    const fat = Math.max(0, 100 - protein - carbs);
    applySplit({ protein, carbs, fat });
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (macroMode === "percent" && !splitValid) return;

    setSaving(true);
    setSavedMsg(null);
    try {
      const payload =
        macroMode === "percent"
          ? {
              ...form,
              ...gramsFromSplit(form.daily_calorie_goal, split),
            }
          : form;
      await onSaveProfile(payload);
      setSavedMsg("Targets saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setAuthLoading(true);
    setAuthError(null);
    setAuthMsg(null);

    try {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) setAuthError(error.message);
        else
          setAuthMsg(
            "Account created. Confirm your email or sign in immediately if email confirmation is disabled."
          );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) setAuthError(error.message);
        else {
          setAuthMsg("Signed in to Supabase cloud sync.");
          await onAuthChange();
        }
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    await onAuthChange();
  };

  const previewGrams =
    macroMode === "percent"
      ? gramsFromSplit(form.daily_calorie_goal, split)
      : {
          protein_goal_g: form.protein_goal_g,
          carbs_goal_g: form.carbs_goal_g,
          fat_goal_g: form.fat_goal_g,
        };

  return (
    <div className="space-y-4">
      {/* Daily targets */}
      <form
        onSubmit={handleSaveGoals}
        className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Nutrition targets
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Set your daily calorie intake and macro distribution.
            </p>
          </div>

          {/* Toggle % vs Grams */}
          <div className="inline-flex shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                setSplit(deriveSplitFromProfile(form));
                setMacroMode("percent");
              }}
              className={`rounded-lg px-2.5 py-1 ${
                macroMode === "percent"
                  ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)]"
              }`}
            >
              % Split
            </button>
            <button
              type="button"
              onClick={() => setMacroMode("grams")}
              className={`rounded-lg px-2.5 py-1 ${
                macroMode === "grams"
                  ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)]"
              }`}
            >
              Grams
            </button>
          </div>
        </div>

        {/* Base daily calories with quick ±100 steppers */}
        <div>
          <label
            htmlFor="goal-kcal"
            className="block text-xs font-semibold text-[var(--ink-primary)]"
          >
            Total daily calorie intake (kcal)
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleCaloriesChange(Math.max(800, form.daily_calorie_goal - 100))
              }
              aria-label="Decrease by 100 kcal"
              className="font-display rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              -100
            </button>
            <input
              id="goal-kcal"
              type="number"
              inputMode="numeric"
              min={800}
              max={8000}
              step={50}
              value={form.daily_calorie_goal}
              onChange={(e) => handleCaloriesChange(Number(e.target.value) || 0)}
              className="joule-input font-display text-center font-bold tabular-nums"
            />
            <button
              type="button"
              onClick={() =>
                handleCaloriesChange(Math.min(8000, form.daily_calorie_goal + 100))
              }
              aria-label="Increase by 100 kcal"
              className="font-display rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              +100
            </button>
          </div>
        </div>

        {macroMode === "percent" ? (
          <div className="space-y-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
            {/* Presets */}
            <div className="flex flex-wrap gap-1.5">
              {MACRO_PRESETS.map((preset) => {
                const isSelected =
                  split.protein === preset.split.protein &&
                  split.carbs === preset.split.carbs &&
                  split.fat === preset.split.fat;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applySplit(preset.split)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      isSelected
                        ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                        : "bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Visual stacked proportion bar */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                style={{
                  width: `${totalPct > 0 ? (split.protein / totalPct) * 100 : 0}%`,
                  backgroundColor: "var(--macro-protein)",
                }}
                className="h-full transition-[width] duration-200"
              />
              <div
                style={{
                  width: `${totalPct > 0 ? (split.carbs / totalPct) * 100 : 0}%`,
                  backgroundColor: "var(--macro-carbs)",
                }}
                className="h-full transition-[width] duration-200"
              />
              <div
                style={{
                  width: `${totalPct > 0 ? (split.fat / totalPct) * 100 : 0}%`,
                  backgroundColor: "var(--macro-fat)",
                }}
                className="h-full transition-[width] duration-200"
              />
            </div>

            {/* Sliders for Protein, Carbs, Fat */}
            {(
              [
                {
                  key: "protein" as const,
                  label: "Protein",
                  color: "var(--macro-protein)",
                  kcalPerG: 4,
                  grams: previewGrams.protein_goal_g,
                  min: 10,
                  max: 65,
                },
                {
                  key: "carbs" as const,
                  label: "Carbs",
                  color: "var(--macro-carbs)",
                  kcalPerG: 4,
                  grams: previewGrams.carbs_goal_g,
                  min: 0,
                  max: 75,
                },
                {
                  key: "fat" as const,
                  label: "Fat",
                  color: "var(--macro-fat)",
                  kcalPerG: 9,
                  grams: previewGrams.fat_goal_g,
                  min: 10,
                  max: 65,
                },
              ] as const
            ).map((item) => {
              const pct = split[item.key];
              const macroKcal = Math.round(
                (form.daily_calorie_goal * pct) / 100
              );
              return (
                <div key={item.key} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor={`macro-pct-${item.key}`}
                      className="font-bold"
                      style={{ color: item.color }}
                    >
                      {item.label}
                    </label>
                    <span className="text-[var(--ink-muted)]">
                      <strong className="text-[var(--ink-primary)]">
                        {pct}%
                      </strong>{" "}
                      · {item.grams}g ({macroKcal} kcal)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id={`macro-pct-${item.key}`}
                      type="range"
                      min={item.min}
                      max={item.max}
                      step={1}
                      value={pct}
                      onChange={(e) =>
                        applySplit({
                          ...split,
                          [item.key]: Number(e.target.value),
                        })
                      }
                      style={{ accentColor: item.color }}
                      className="h-2 flex-1 cursor-pointer"
                    />
                  </div>
                </div>
              );
            })}

            {/* Total 100% check */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs tabular-nums">
              <span
                className={`font-bold ${
                  splitValid
                    ? "text-[var(--accent-vital)]"
                    : "text-[var(--accent-burn)]"
                }`}
              >
                Total: {totalPct}%
                {!splitValid
                  ? ` (${pctDiff > 0 ? `+${pctDiff}% over` : `${Math.abs(pctDiff)}% left`})`
                  : " · Ready"}
              </span>
              {!splitValid && (
                <button
                  type="button"
                  onClick={normalizeSplitTo100}
                  className="rounded-lg bg-[var(--accent-burn-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-burn)] hover:bg-orange-500/25"
                >
                  Balance to 100%
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="goal-protein"
                className="block text-xs font-semibold text-[var(--macro-protein)]"
              >
                Protein (g)
              </label>
              <input
                id="goal-protein"
                type="number"
                inputMode="numeric"
                min={20}
                max={500}
                step={5}
                value={form.protein_goal_g}
                onChange={(e) =>
                  setForm({
                    ...form,
                    protein_goal_g: Number(e.target.value) || 0,
                  })
                }
                className="joule-input mt-1 tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="goal-carbs"
                className="block text-xs font-semibold text-[var(--macro-carbs)]"
              >
                Carbs (g)
              </label>
              <input
                id="goal-carbs"
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                step={5}
                value={form.carbs_goal_g}
                onChange={(e) =>
                  setForm({
                    ...form,
                    carbs_goal_g: Number(e.target.value) || 0,
                  })
                }
                className="joule-input mt-1 tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="goal-fat"
                className="block text-xs font-semibold text-[var(--macro-fat)]"
              >
                Fat (g)
              </label>
              <input
                id="goal-fat"
                type="number"
                inputMode="numeric"
                min={10}
                max={300}
                step={5}
                value={form.fat_goal_g}
                onChange={(e) =>
                  setForm({ ...form, fat_goal_g: Number(e.target.value) || 0 })
                }
                className="joule-input mt-1 tabular-nums"
              />
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--bg-canvas)] p-3.5">
          <input
            type="checkbox"
            checked={form.add_active_calories}
            onChange={(e) =>
              setForm({ ...form, add_active_calories: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 accent-[var(--accent-vital)]"
          />
          <span className="text-xs leading-relaxed text-[var(--ink-primary)]">
            <strong>Add Helio Strap active calories to daily budget</strong>
            <span className="block text-[var(--ink-muted)]">
              Macro targets are calculated from your base calorie intake; workouts and movement from your strap expand your daily budget.
            </span>
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving || (macroMode === "percent" && !splitValid)}
            className="rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-sm font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save targets"}
          </button>
          {savedMsg && (
            <span className="text-xs font-semibold text-[var(--accent-vital)]">
              {savedMsg}
            </span>
          )}
        </div>
      </form>

      {/* Supabase cloud sync */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Supabase cloud sync
            </h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              mode === "supabase"
                ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
            }`}
          >
            {mode === "supabase" ? "Cloud active" : "Local mode"}
          </span>
        </div>

        {!supabaseReady ? (
          <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
            Data is stored locally on this device. To sync across devices and receive live iPhone webhooks, configure Supabase environment variables and run <code>supabase/schema.sql</code>.
          </p>
        ) : userEmail ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-canvas)] p-3.5">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
              <span>
                Signed in as <strong>{userEmail}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuth} className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="joule-input"
              />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={
                  authMode === "signup" ? "new-password" : "current-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="joule-input"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-[var(--error-ink)]">
                {authError}
              </p>
            )}
            {authMsg && (
              <p className="text-xs font-medium text-[var(--accent-vital)]">
                {authMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-vital)] px-4 py-2 text-xs font-bold text-[var(--accent-vital-ink)] hover:brightness-110 disabled:opacity-60"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {authMode === "signin" ? "Sign in" : "Create account"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAuthMode(authMode === "signin" ? "signup" : "signin")
                }
                className="text-xs font-semibold text-[var(--ink-muted)] underline underline-offset-2 hover:text-[var(--ink-primary)]"
              >
                {authMode === "signin"
                  ? "No account yet? Sign up"
                  : "Already have an account? Sign in"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Install on iPhone Home Screen */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center gap-2">
          <Share className="h-4 w-4 text-[var(--ink-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[var(--ink-primary)]">
            Install on iPhone Home Screen
          </h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          Open this URL in <strong>Safari</strong>, tap the <strong>Share</strong> icon, and choose{" "}
          <strong className="text-[var(--ink-primary)]">Add to Home Screen</strong>. Joule will launch full-screen with fast camera access.
        </p>
      </section>
    </div>
  );
}
