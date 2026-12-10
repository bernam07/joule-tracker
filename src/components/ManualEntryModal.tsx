"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Clock,
  Loader2,
  PenLine,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ModalSheet } from "@/components/ModalSheet";
import { loadUserFoodLibrary, type UserFoodLibrary } from "@/lib/storage";
import { useDeferredValidation } from "@/lib/useDeferredValidation";
import type { FoodSearchItem } from "@/lib/whole-foods";
import {
  MEAL_LABELS,
  type DetectedFoodItem,
  type FoodEntry,
  type MealType,
  type PhotoAnalysisResult,
} from "@/types/nutrition";

interface ManualEntryModalProps {
  open: boolean;
  onClose: () => void;
  loggedDate: string;
  defaultMealType: MealType;
  onSaveEntries: (entries: Omit<FoodEntry, "id" | "created_at">[]) => Promise<void>;
}

type AddMode = "search" | "ai_text" | "manual";

interface EditableAiItem extends DetectedFoodItem {
  base_grams: number;
  base_calories: number;
  base_protein: number;
  base_carbs: number;
  base_fat: number;
  base_fiber: number;
}

export function ManualEntryModal({
  open,
  onClose,
  loggedDate,
  defaultMealType,
  onSaveEntries,
}: ManualEntryModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  useDeferredValidation(formRef);

  const [mode, setMode] = useState<AddMode>("search");
  const [mealType, setMealType] = useState<MealType>(defaultMealType);

  // --- Search tab state ---
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<FoodSearchItem[]>([]);
  const [library, setLibrary] = useState<UserFoodLibrary>({
    savedManual: [],
    recentSuggestions: [],
  });
  const [selectedFood, setSelectedFood] = useState<FoodSearchItem | null>(null);
  const [selectedGrams, setSelectedGrams] = useState(100);

  // --- AI Text tab state ---
  const [aiPrompt, setAiPrompt] = useState("");
  const [estimating, setEstimating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiItems, setAiItems] = useState<EditableAiItem[]>([]);

  // --- Manual tab state ---
  const [name, setName] = useState("");
  const [grams, setGrams] = useState("150");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("0");
  const [carbs, setCarbs] = useState("0");
  const [fat, setFat] = useState("0");

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMealType(defaultMealType);
    if (open) {
      void loadUserFoodLibrary().then(setLibrary).catch(() => {});
    }
  }, [defaultMealType, open]);

  // Debounced search against /api/food-search
  useEffect(() => {
    if (!open || mode !== "search") return;

    const controller = new AbortController();
    const delay = query.trim().length < 2 ? 0 : 280;

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/food-search?q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { results: FoodSearchItem[] };
          setResults(data.results ?? []);
        }
      } catch {
        // aborted or network error
      } finally {
        setSearching(false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, mode]);

  const handleClose = () => {
    setSelectedFood(null);
    setAiError(null);
    onClose();
  };

  const handleSaveSelectedFood = async () => {
    if (!selectedFood) return;
    setSaving(true);
    try {
      const ratio = Math.max(0.01, selectedGrams / 100);
      await onSaveEntries([
        {
          logged_date: loggedDate,
          meal_type: mealType,
          name: selectedFood.name,
          brand: selectedFood.brand,
          source: "manual",
          barcode: null,
          serving_grams: selectedGrams,
          calories: Math.round(selectedFood.per_100g.calories * ratio),
          protein_g: Math.round(selectedFood.per_100g.protein_g * ratio * 10) / 10,
          carbs_g: Math.round(selectedFood.per_100g.carbs_g * ratio * 10) / 10,
          fat_g: Math.round(selectedFood.per_100g.fat_g * ratio * 10) / 10,
          fiber_g: Math.round(selectedFood.per_100g.fiber_g * ratio * 10) / 10,
          ai_confidence: null,
          notes: selectedFood.serving_label,
        },
      ]);
      setSelectedFood(null);
      setQuery("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const runAiTextEstimate = async (customText?: string) => {
    const text = (customText ?? aiPrompt).trim();
    if (text.length < 2) return;
    setEstimating(true);
    setAiError(null);
    setAiSummary(null);
    setAiItems([]);

    try {
      const res = await fetch("/api/estimate-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || "Could not estimate meal.");
        return;
      }
      const result = data as PhotoAnalysisResult;
      setAiSummary(result.meal_summary);
      setAiItems(
        result.items.map((item) => ({
          ...item,
          base_grams: item.estimated_grams,
          base_calories: item.calories,
          base_protein: item.protein_g,
          base_carbs: item.carbs_g,
          base_fat: item.fat_g,
          base_fiber: item.fiber_g,
        }))
      );
    } catch {
      setAiError("Network error while estimating meal.");
    } finally {
      setEstimating(false);
    }
  };

  const updateAiGrams = (idx: number, newGrams: number) => {
    if (!Number.isFinite(newGrams) || newGrams <= 0) return;
    setAiItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const factor = newGrams / Math.max(1, item.base_grams);
        return {
          ...item,
          estimated_grams: Math.round(newGrams),
          calories: Math.round(item.base_calories * factor),
          protein_g: Math.round(item.base_protein * factor * 10) / 10,
          carbs_g: Math.round(item.base_carbs * factor * 10) / 10,
          fat_g: Math.round(item.base_fat * factor * 10) / 10,
          fiber_g: Math.round(item.base_fiber * factor * 10) / 10,
        };
      })
    );
  };

  const handleSaveAiItems = async () => {
    if (aiItems.length === 0) return;
    setSaving(true);
    try {
      await onSaveEntries(
        aiItems.map((item) => ({
          logged_date: loggedDate,
          meal_type: mealType,
          name: item.name,
          brand: null,
          source: "photo_ai",
          barcode: null,
          serving_grams: item.estimated_grams,
          calories: item.calories,
          protein_g: item.protein_g,
          carbs_g: item.carbs_g,
          fat_g: item.fat_g,
          fiber_g: item.fiber_g,
          ai_confidence: item.confidence,
          notes: item.notes ?? null,
        }))
      );
      setAiPrompt("");
      setAiItems([]);
      setAiSummary(null);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const parseDecimal = (val: string) => {
    const n = Number(val.trim().replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
  };

  const handleManualSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) return;

    setSaving(true);
    try {
      await onSaveEntries([
        {
          logged_date: loggedDate,
          meal_type: mealType,
          name: name.trim(),
          brand: null,
          source: "manual",
          barcode: null,
          serving_grams: Math.max(1, Math.round(parseDecimal(grams)) || 100),
          calories: Math.max(0, Math.round(parseDecimal(calories))),
          protein_g: parseDecimal(protein),
          carbs_g: parseDecimal(carbs),
          fat_g: parseDecimal(fat),
          fiber_g: 0,
          ai_confidence: null,
          notes: null,
        },
      ]);
      setName("");
      setCalories("");
      setProtein("0");
      setCarbs("0");
      setFat("0");
      formRef.current?.reset();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const selectedRatio = Math.max(0.01, selectedGrams / 100);
  const aiTotalKcal = aiItems.reduce((s, i) => s + i.calories, 0);

  const normalizedQuery = query
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const matchesQuery = (item: FoodSearchItem) => {
    if (!normalizedQuery) return true;
    const hay = `${item.name} ${item.brand || ""}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    return normalizedQuery.split(/\s+/).every((t) => hay.includes(t));
  };

  const filteredSaved = library.savedManual.filter(matchesQuery);
  const filteredRecent = library.recentSuggestions.filter(matchesQuery);
  const personalNames = new Set(
    [...filteredSaved, ...filteredRecent].map((i) => i.name.trim().toLowerCase())
  );
  const filteredCatalog = results.filter(
    (item) => !personalNames.has(item.name.trim().toLowerCase())
  );

  const renderFoodRow = (
    item: FoodSearchItem,
    badge?: "saved" | "recent"
  ) => (
    <button
      key={item.id}
      type="button"
      onClick={() => {
        setSelectedFood(item);
        setSelectedGrams(item.default_grams || 100);
      }}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-left hover:bg-[var(--bg-subtle)]"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
            {item.name}
          </p>
          {badge === "saved" && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--accent-vital-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-vital)]">
              <Bookmark className="h-2.5 w-2.5" aria-hidden="true" />
              Saved
            </span>
          )}
          {badge === "recent" && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
              Recent
            </span>
          )}
        </div>
        <p className="truncate text-xs text-[var(--ink-muted)] tabular-nums">
          {badge ? `${item.default_grams}g default` : item.brand || "Food"} · P{" "}
          {item.per_100g.protein_g}g · C {item.per_100g.carbs_g}g · F{" "}
          {item.per_100g.fat_g}g
        </p>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <span className="font-display block text-sm font-bold text-[var(--ink-primary)]">
          {badge
            ? Math.round((item.per_100g.calories * item.default_grams) / 100)
            : item.per_100g.calories}
        </span>
        <span className="block text-[10px] text-[var(--ink-muted)]">
          {badge ? `kcal/${item.default_grams}g` : "kcal/100g"}
        </span>
      </div>
    </button>
  );

  return (
    <ModalSheet
      open={open}
      onClose={handleClose}
      title="Add food"
      subtitle="Search by name, describe a meal with AI, or enter manually"
    >
      <div className="space-y-4">
        {/* Mode switcher */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
          {[
            { id: "search" as const, label: "Search", icon: Search },
            { id: "ai_text" as const, label: "AI Text", icon: Sparkles },
            { id: "manual" as const, label: "Manual", icon: PenLine },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setSelectedFood(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: SEARCH BY NAME */}
        {mode === "search" && (
          <div className="space-y-3">
            {selectedFood ? (
              <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedFood(null)}
                      className="mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Back to search
                    </button>
                    <p className="text-sm font-bold text-[var(--ink-primary)]">
                      {selectedFood.name}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {selectedFood.brand || "Food"} · {selectedFood.per_100g.calories} kcal / 100g
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {Array.from(
                    new Set([selectedFood.default_grams, 50, 100, 150, 200])
                  )
                    .sort((a, b) => a - b)
                    .map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSelectedGrams(preset)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                          selectedGrams === preset
                            ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                            : "bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {preset}g
                      </button>
                    ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="search-grams"
                      className="block text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      Amount (g / ml)
                    </label>
                    <input
                      id="search-grams"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={3000}
                      step={5}
                      value={selectedGrams}
                      onChange={(e) =>
                        setSelectedGrams(Math.max(1, Number(e.target.value) || 0))
                      }
                      className="joule-input mt-1 tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="search-meal-type"
                      className="block text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      Meal
                    </label>
                    <select
                      id="search-meal-type"
                      value={mealType}
                      onChange={(e) => setMealType(e.target.value as MealType)}
                      className="joule-input mt-1"
                    >
                      {(Object.keys(MEAL_LABELS) as MealType[]).map((key) => (
                        <option key={key} value={key}>
                          {MEAL_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 rounded-xl bg-[var(--bg-surface)] p-3 text-center text-xs tabular-nums">
                  <div>
                    <span className="block text-[var(--ink-muted)]">Calories</span>
                    <strong className="text-sm font-extrabold text-[var(--ink-primary)]">
                      {Math.round(selectedFood.per_100g.calories * selectedRatio)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[var(--ink-muted)]">Protein</span>
                    <strong className="text-sm font-bold text-[var(--macro-protein)]">
                      {Math.round(selectedFood.per_100g.protein_g * selectedRatio * 10) / 10}g
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[var(--ink-muted)]">Carbs</span>
                    <strong className="text-sm font-bold text-[var(--macro-carbs)]">
                      {Math.round(selectedFood.per_100g.carbs_g * selectedRatio * 10) / 10}g
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[var(--ink-muted)]">Fat</span>
                    <strong className="text-sm font-bold text-[var(--macro-fat)]">
                      {Math.round(selectedFood.per_100g.fat_g * selectedRatio * 10) / 10}g
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveSelectedFood()}
                  className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : `Add item (${Math.round(selectedFood.per_100g.calories * selectedRatio)} kcal)`}
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    autoFocus
                    enterKeyHint="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search chicken, oats, skyr, banana..."
                    aria-label="Search food by name"
                    className="joule-input pl-10"
                  />
                  {searching && (
                    <Loader2
                      className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--ink-muted)]"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="max-h-80 space-y-3 overflow-y-auto pr-0.5">
                  {filteredSaved.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-xs font-semibold text-[var(--accent-vital)]">
                        My saved foods
                      </p>
                      {filteredSaved.slice(0, normalizedQuery ? 8 : 5).map((item) =>
                        renderFoodRow(item, "saved")
                      )}
                    </div>
                  )}

                  {filteredRecent.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-xs font-semibold text-[var(--ink-muted)]">
                        Recent suggestions
                      </p>
                      {filteredRecent.slice(0, normalizedQuery ? 6 : 5).map((item) =>
                        renderFoodRow(item, "recent")
                      )}
                    </div>
                  )}

                  {filteredCatalog.length > 0 && (
                    <div className="space-y-1.5">
                      {(filteredSaved.length > 0 || filteredRecent.length > 0) && (
                        <p className="px-1 text-xs font-semibold text-[var(--ink-muted)]">
                          {normalizedQuery ? "Database results" : "Common foods"}
                        </p>
                      )}
                      {filteredCatalog.map((item) => renderFoodRow(item))}
                    </div>
                  )}

                  {!searching &&
                    filteredSaved.length === 0 &&
                    filteredRecent.length === 0 &&
                    filteredCatalog.length === 0 &&
                    query.trim().length >= 2 && (
                      <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-center">
                        <p className="text-xs text-[var(--ink-muted)]">
                          No exact database match for &ldquo;{query.trim()}&rdquo;.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setAiPrompt(query.trim());
                            setMode("ai_text");
                            void runAiTextEstimate(query.trim());
                          }}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-vital)] px-3.5 py-2 text-xs font-bold text-[var(--accent-vital-ink)] hover:brightness-110"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          Estimate &ldquo;{query.trim()}&rdquo; with AI
                        </button>
                      </div>
                    )}
                </div>

                {query.trim().length >= 3 &&
                  (filteredSaved.length > 0 ||
                    filteredRecent.length > 0 ||
                    filteredCatalog.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAiPrompt(query.trim());
                      setMode("ai_text");
                      void runAiTextEstimate(query.trim());
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--accent-vital)] hover:bg-[var(--bg-hover)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Or estimate full meal &ldquo;{query.trim()}&rdquo; with AI
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: AI NATURAL LANGUAGE MEAL ESTIMATOR */}
        {mode === "ai_text" && (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="ai-meal-description"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Describe what you ate
              </label>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Include quantities if you know them (English or Portuguese).
              </p>
              <textarea
                id="ai-meal-description"
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. 2 scrambled eggs, 1 slice of sourdough toast with butter and 1 banana"
                className="joule-input mt-1.5 resize-none"
              />
            </div>

            <button
              type="button"
              disabled={estimating || aiPrompt.trim().length < 2}
              onClick={() => void runAiTextEstimate()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-vital)] px-4 py-3 text-sm font-bold text-[var(--accent-vital-ink)] hover:brightness-110 disabled:opacity-60"
            >
              {estimating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Estimating macros...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Estimate calories with AI
                </>
              )}
            </button>

            {aiError && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--error-border)] bg-[var(--error-bg)] px-3.5 py-2.5 text-xs text-[var(--error-ink)]"
              >
                {aiError}
              </div>
            )}

            {aiItems.length > 0 && (
              <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[var(--ink-primary)]">
                    {aiSummary}
                  </p>
                  <span className="rounded-full bg-[var(--accent-vital-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent-vital)] tabular-nums">
                    {aiTotalKcal} kcal
                  </span>
                </div>

                <div className="space-y-2">
                  {aiItems.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--ink-primary)]">
                          {item.name}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setAiItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remove ${item.name}`}
                          className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-red-500/15 hover:text-[var(--error-ink)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                        <label className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                          Portion:
                          <input
                            type="number"
                            min={5}
                            max={2500}
                            step={5}
                            value={item.estimated_grams}
                            onChange={(e) =>
                              updateAiGrams(idx, Number(e.target.value))
                            }
                            className="w-20 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-base font-semibold text-[var(--ink-primary)]"
                          />
                          g
                        </label>
                        <div className="flex items-center gap-2 text-[var(--ink-muted)]">
                          <strong className="text-[var(--ink-primary)]">
                            {item.calories} kcal
                          </strong>
                          <span>P {item.protein_g}g</span>
                          <span>C {item.carbs_g}g</span>
                          <span>F {item.fat_g}g</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label
                    htmlFor="ai-text-meal-type"
                    className="block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Save to
                  </label>
                  <select
                    id="ai-text-meal-type"
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealType)}
                    className="joule-input mt-1"
                  >
                    {(Object.keys(MEAL_LABELS) as MealType[]).map((key) => (
                      <option key={key} value={key}>
                        {MEAL_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveAiItems()}
                  className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-60"
                >
                  {saving ? "Saving..." : `Save meal (${aiTotalKcal} kcal)`}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FULL MANUAL ENTRY */}
        {mode === "manual" && (
          <form ref={formRef} onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="manual-name"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Food or meal name
              </label>
              <span
                id="manual-name-hint"
                className="mt-0.5 block text-xs text-[var(--ink-muted)]"
              >
                e.g. Scrambled eggs with sourdough toast
              </span>
              <input
                id="manual-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-describedby="manual-name-hint"
                data-error="manual-name-error"
                className="joule-input mt-1"
              />
              <div id="manual-name-error" className="error-msg">
                <span role="img" aria-label="Error">
                  !
                </span>{" "}
                Enter at least 2 characters to name this food.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="manual-calories"
                  className="block text-xs font-semibold text-[var(--ink-primary)]"
                >
                  Calories (kcal)
                </label>
                <span
                  id="manual-cal-hint"
                  className="mt-0.5 block text-xs text-[var(--ink-muted)]"
                >
                  Between 0 and 5000 kcal
                </span>
                <input
                  id="manual-calories"
                  type="number"
                  inputMode="numeric"
                  required
                  min={0}
                  max={5000}
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  aria-describedby="manual-cal-hint"
                  data-error="manual-cal-error"
                  className="joule-input mt-1 tabular-nums"
                />
                <div id="manual-cal-error" className="error-msg">
                  <span role="img" aria-label="Error">
                    !
                  </span>{" "}
                  Enter a calorie value between 0 and 5000.
                </div>
              </div>

              <div>
                <label
                  htmlFor="manual-grams"
                  className="block text-xs font-semibold text-[var(--ink-primary)]"
                >
                  Serving weight (g)
                </label>
                <span
                  id="manual-grams-hint"
                  className="mt-0.5 block text-xs text-[var(--ink-muted)]"
                >
                  Estimated or weighed
                </span>
                <input
                  id="manual-grams"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={5000}
                  value={grams}
                  onChange={(e) => setGrams(e.target.value)}
                  aria-describedby="manual-grams-hint"
                  data-error="manual-grams-error"
                  className="joule-input mt-1 tabular-nums"
                />
                <div id="manual-grams-error" className="error-msg">
                  <span role="img" aria-label="Error">
                    !
                  </span>{" "}
                  Weight must be greater than 0g.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="manual-protein"
                  className="block text-xs font-semibold text-[var(--macro-protein)]"
                >
                  Protein (g)
                </label>
                <input
                  id="manual-protein"
                  type="text"
                  inputMode="decimal"
                  pattern="^\d*([.,]\d*)?$"
                  value={protein}
                  onChange={(e) =>
                    setProtein(e.target.value.replace(/[^0-9.,]/g, ""))
                  }
                  placeholder="0"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-carbs"
                  className="block text-xs font-semibold text-[var(--macro-carbs)]"
                >
                  Carbs (g)
                </label>
                <input
                  id="manual-carbs"
                  type="text"
                  inputMode="decimal"
                  pattern="^\d*([.,]\d*)?$"
                  value={carbs}
                  onChange={(e) =>
                    setCarbs(e.target.value.replace(/[^0-9.,]/g, ""))
                  }
                  placeholder="0"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-fat"
                  className="block text-xs font-semibold text-[var(--macro-fat)]"
                >
                  Fat (g)
                </label>
                <input
                  id="manual-fat"
                  type="text"
                  inputMode="decimal"
                  pattern="^\d*([.,]\d*)?$"
                  value={fat}
                  onChange={(e) =>
                    setFat(e.target.value.replace(/[^0-9.,]/g, ""))
                  }
                  placeholder="0"
                  className="joule-input mt-1 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="manual-meal-type"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Meal
              </label>
              <select
                id="manual-meal-type"
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
                className="joule-input mt-1"
              >
                {(Object.keys(MEAL_LABELS) as MealType[]).map((key) => (
                  <option key={key} value={key}>
                    {MEAL_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save item"}
            </button>
          </form>
        )}
      </div>
    </ModalSheet>
  );
}
