"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { ModalSheet } from "@/components/ModalSheet";
import { MEAL_LABELS, type FoodEntry, type MealType } from "@/types/nutrition";

interface EditFoodModalProps {
  entry: FoodEntry | null;
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: Pick<
      FoodEntry,
      "serving_grams" | "calories" | "protein_g" | "carbs_g" | "fat_g" | "meal_type" | "name"
    >
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function EditFoodModal({
  entry,
  onClose,
  onUpdate,
  onDelete,
}: EditFoodModalProps) {
  const [name, setName] = useState("");
  const [grams, setGrams] = useState(100);
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setName(entry.name);
    setGrams(Number(entry.serving_grams) || 100);
    setMealType(entry.meal_type);
  }, [entry]);

  if (!entry) {
    return (
      <ModalSheet open={false} onClose={onClose} title="Edit item">
        <div />
      </ModalSheet>
    );
  }

  const baseGrams = Math.max(1, Number(entry.serving_grams) || 100);
  const factor = Math.max(0.01, grams / baseGrams);

  const nextCalories = Math.round(entry.calories * factor);
  const nextProtein = Math.round(Number(entry.protein_g || 0) * factor * 10) / 10;
  const nextCarbs = Math.round(Number(entry.carbs_g || 0) * factor * 10) / 10;
  const nextFat = Math.round(Number(entry.fat_g || 0) * factor * 10) / 10;

  const presets = Array.from(
    new Set([Math.round(baseGrams * 0.5), Math.round(baseGrams), 50, 100, 150, 200])
  )
    .filter((v) => v >= 5 && v <= 2000)
    .sort((a, b) => a - b)
    .slice(0, 5);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdate(entry.id, {
        name: name.trim() || entry.name,
        meal_type: mealType,
        serving_grams: Math.max(1, Math.round(grams)),
        calories: nextCalories,
        protein_g: nextProtein,
        carbs_g: nextCarbs,
        fat_g: nextFat,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(entry.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalSheet
      open={Boolean(entry)}
      onClose={onClose}
      title="Edit logged item"
      subtitle="Adjust portion weight or move to another meal"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label
            htmlFor="edit-food-name"
            className="block text-xs font-semibold text-[var(--ink-primary)]"
          >
            Name
          </label>
          <input
            id="edit-food-name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="joule-input mt-1"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setGrams(p)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                  grams === p
                    ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {p}g
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-food-grams"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Portion (g / ml)
              </label>
              <input
                id="edit-food-grams"
                type="number"
                inputMode="numeric"
                min={1}
                max={5000}
                step={5}
                value={grams}
                onChange={(e) => setGrams(Math.max(1, Number(e.target.value) || 0))}
                className="joule-input mt-1 tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="edit-food-meal"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Meal
              </label>
              <select
                id="edit-food-meal"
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
        </div>

        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-[var(--bg-canvas)] p-3 text-center text-xs tabular-nums">
          <div>
            <span className="block text-[var(--ink-muted)]">Calories</span>
            <strong className="font-display text-sm font-bold text-[var(--ink-primary)]">
              {nextCalories}
            </strong>
          </div>
          <div>
            <span className="block text-[var(--ink-muted)]">Protein</span>
            <strong className="font-display text-sm font-bold text-[var(--macro-protein)]">
              {nextProtein}g
            </strong>
          </div>
          <div>
            <span className="block text-[var(--ink-muted)]">Carbs</span>
            <strong className="font-display text-sm font-bold text-[var(--macro-carbs)]">
              {nextCarbs}g
            </strong>
          </div>
          <div>
            <span className="block text-[var(--ink-muted)]">Fat</span>
            <strong className="font-display text-sm font-bold text-[var(--macro-fat)]">
              {nextFat}g
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={deleting || saving}
            onClick={() => void handleDelete()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--error-border)] bg-[var(--error-bg)] px-3.5 py-3 text-xs font-bold text-[var(--error-ink)] hover:bg-red-500/25 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {deleting ? "Removing..." : "Remove"}
          </button>

          <button
            type="submit"
            disabled={saving || deleting}
            className="flex-1 rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
