"use client";

import { useRef, useState } from "react";
import { ModalSheet } from "@/components/ModalSheet";
import { useDeferredValidation } from "@/lib/useDeferredValidation";
import {
  MEAL_LABELS,
  type FoodEntry,
  type MealType,
} from "@/types/nutrition";

interface ManualEntryModalProps {
  open: boolean;
  onClose: () => void;
  loggedDate: string;
  defaultMealType: MealType;
  onSaveEntry: (entry: Omit<FoodEntry, "id" | "created_at">) => Promise<void>;
}

export function ManualEntryModal({
  open,
  onClose,
  loggedDate,
  defaultMealType,
  onSaveEntry,
}: ManualEntryModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  useDeferredValidation(formRef);

  const [name, setName] = useState("");
  const [mealType, setMealType] = useState<MealType>(defaultMealType);
  const [grams, setGrams] = useState("150");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("0");
  const [carbs, setCarbs] = useState("0");
  const [fat, setFat] = useState("0");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) return;

    setSaving(true);
    try {
      await onSaveEntry({
        logged_date: loggedDate,
        meal_type: mealType,
        name: name.trim(),
        brand: null,
        source: "manual",
        barcode: null,
        serving_grams: Math.max(1, Number(grams) || 100),
        calories: Math.max(0, Math.round(Number(calories) || 0)),
        protein_g: Math.max(0, Number(protein) || 0),
        carbs_g: Math.max(0, Number(carbs) || 0),
        fat_g: Math.max(0, Number(fat) || 0),
        fiber_g: 0,
        ai_confidence: null,
        notes: null,
      });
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

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Registo manual"
      subtitle="Adiciona rapidamente qualquer alimento ou refeição"
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="manual-name"
            className="block text-xs font-semibold text-[var(--ink-primary)]"
          >
            Nome do alimento ou prato
          </label>
          <span id="manual-name-hint" className="mt-0.5 block text-xs text-[var(--ink-muted)]">
            Ex: Ovos mexidos com pão de centeio
          </span>
          <input
            id="manual-name"
            type="text"
            required
            minLength={2}
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-describedby="manual-name-hint"
            data-error="manual-name-error"
            className="joule-input mt-1"
          />
          <div id="manual-name-error" className="error-msg">
            <span role="img" aria-label="Erro">
              !
            </span>{" "}
            Escreve pelo menos 2 caracteres para identificar o alimento.
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="manual-calories"
              className="block text-xs font-semibold text-[var(--ink-primary)]"
            >
              Calorias (kcal)
            </label>
            <span id="manual-cal-hint" className="mt-0.5 block text-xs text-[var(--ink-muted)]">
              Entre 0 e 5000 kcal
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
              <span role="img" aria-label="Erro">
                !
              </span>{" "}
              Indica um valor numérico de calorias entre 0 e 5000.
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-grams"
              className="block text-xs font-semibold text-[var(--ink-primary)]"
            >
              Peso da porção (g)
            </label>
            <span id="manual-grams-hint" className="mt-0.5 block text-xs text-[var(--ink-muted)]">
              Peso estimado ou pesado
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
              <span role="img" aria-label="Erro">
                !
              </span>{" "}
              O peso deve ser superior a 0g.
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label
              htmlFor="manual-protein"
              className="block text-xs font-semibold text-[var(--macro-protein)]"
            >
              Proteína (g)
            </label>
            <input
              id="manual-protein"
              type="number"
              inputMode="decimal"
              min={0}
              max={500}
              step={0.5}
              value={protein}
              onChange={(e) => setProtein(e.target.value)}
              className="joule-input mt-1 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="manual-carbs"
              className="block text-xs font-semibold text-[var(--macro-carbs)]"
            >
              Hidratos (g)
            </label>
            <input
              id="manual-carbs"
              type="number"
              inputMode="decimal"
              min={0}
              max={800}
              step={0.5}
              value={carbs}
              onChange={(e) => setCarbs(e.target.value)}
              className="joule-input mt-1 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="manual-fat"
              className="block text-xs font-semibold text-[var(--macro-fat)]"
            >
              Gordura (g)
            </label>
            <input
              id="manual-fat"
              type="number"
              inputMode="decimal"
              min={0}
              max={400}
              step={0.5}
              value={fat}
              onChange={(e) => setFat(e.target.value)}
              className="joule-input mt-1 tabular-nums"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="manual-meal-type"
            className="block text-xs font-semibold text-[var(--ink-primary)]"
          >
            Refeição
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
          className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-white hover:bg-[#1e3328] disabled:opacity-60"
        >
          {saving ? "A guardar..." : "Guardar alimento"}
        </button>
      </form>
    </ModalSheet>
  );
}
