"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Sparkles, Trash2 } from "lucide-react";
import { ModalSheet } from "@/components/ModalSheet";
import { compressImageToBase64 } from "@/lib/image-compress";
import {
  MEAL_LABELS,
  type DetectedFoodItem,
  type FoodEntry,
  type MealType,
  type PhotoAnalysisResult,
} from "@/types/nutrition";

interface PhotoAnalyzerModalProps {
  open: boolean;
  onClose: () => void;
  loggedDate: string;
  defaultMealType: MealType;
  onSaveEntries: (entries: Omit<FoodEntry, "id" | "created_at">[]) => Promise<void>;
}

interface EditableItem extends DetectedFoodItem {
  base_grams: number;
  base_calories: number;
  base_protein: number;
  base_carbs: number;
  base_fat: number;
  base_fiber: number;
}

export function PhotoAnalyzerModal({
  open,
  onClose,
  loggedDate,
  defaultMealType,
  onSaveEntries,
}: PhotoAnalyzerModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [contextNote, setContextNote] = useState("");
  const [mealType, setMealType] = useState<MealType>(defaultMealType);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [modelMeta, setModelMeta] = useState<string | null>(null);
  const [items, setItems] = useState<EditableItem[]>([]);

  const resetAll = () => {
    setPreviewUrl(null);
    setImageBase64(null);
    setContextNote("");
    setSummary(null);
    setModelMeta(null);
    setItems([]);
    setError(null);
    setAnalyzing(false);
    setSaving(false);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setSummary(null);
    setItems([]);

    try {
      const compressed = await compressImageToBase64(file);
      setPreviewUrl(compressed.previewUrl);
      setImageBase64(compressed.base64);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível preparar a fotografia."
      );
    }
  };

  const runAnalysis = async () => {
    if (!imageBase64) return;
    setAnalyzing(true);
    setError(null);

    try {
      const res = await fetch("/api/analyze-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64,
          mimeType: "image/jpeg",
          contextNote: contextNote.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha ao analisar a fotografia.");
        return;
      }

      const result = data as PhotoAnalysisResult;
      setSummary(result.meal_summary);
      setModelMeta(
        result.model_used
          ? `${result.provider_used === "openrouter" ? "OpenRouter" : "Gemini"} · ${result.model_used}`
          : null
      );
      setItems(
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
      setError("Sem ligação ao servidor para analisar a fotografia.");
    } finally {
      setAnalyzing(false);
    }
  };

  const updateItemGrams = (index: number, newGrams: number) => {
    if (!Number.isFinite(newGrams) || newGrams <= 0) return;
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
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

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    if (items.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveEntries(
        items.map((item) => ({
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
      handleClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao guardar a refeição."
      );
    } finally {
      setSaving(false);
    }
  };

  const totalKcal = items.reduce((s, i) => s + i.calories, 0);

  return (
    <ModalSheet
      open={open}
      onClose={handleClose}
      title="Analisar refeição por foto"
      subtitle="Identificação automática de alimentos, porções e macros com IA"
    >
      <div className="space-y-4">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {!previewUrl ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 text-center">
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              Fotografa o prato de cima com boa luz
            </p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              A foto é comprimida no teu iPhone antes de ser analisada.
            </p>
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                autoFocus
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1e3328]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Abrir câmara
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Escolher foto
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-black/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Pré-visualização da refeição"
                className="max-h-56 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setPreviewUrl(null);
                  setImageBase64(null);
                  setItems([]);
                  setSummary(null);
                }}
                className="absolute right-2.5 top-2.5 rounded-full bg-[var(--ink-primary)]/85 px-3 py-1 text-xs font-semibold text-white"
              >
                Trocar foto
              </button>
            </div>

            {items.length === 0 && (
              <>
                <div>
                  <label
                    htmlFor="photo-context-note"
                    className="block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Nota opcional para maior precisão
                  </label>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    Indica molhos, azeite ou ingredientes escondidos (ex: cozinhado com 1 colher de azeite).
                  </p>
                  <input
                    id="photo-context-note"
                    type="text"
                    value={contextNote}
                    onChange={(e) => setContextNote(e.target.value)}
                    placeholder="Ex: frango grelhado com arroz basmati, sem molho"
                    className="joule-input mt-1.5"
                  />
                </div>

                <button
                  type="button"
                  disabled={analyzing}
                  onClick={runAnalysis}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-vital)] px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      A estimar porções e calorias...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Estimar calorias com IA
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-[var(--error-bg)] px-3.5 py-2.5 text-sm text-[var(--error-ink)]"
          >
            {error}
          </div>
        )}

        {items.length > 0 && (
          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[var(--ink-primary)]">
                  {summary}
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Ajusta as gramas se quiseres afinar o total antes de guardar.
                  {modelMeta ? ` (${modelMeta})` : ""}
                </p>
              </div>
              <span className="rounded-full bg-[var(--accent-vital-soft)] px-3 py-1 text-sm font-extrabold text-[var(--accent-vital)] tabular-nums">
                {totalKcal} kcal
              </span>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.name}
                      </p>
                      {item.notes && (
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          {item.notes}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Remover ${item.name}`}
                      className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-red-50 hover:text-[var(--error-ink)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <label className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-muted)]">
                      Porção:
                      <input
                        type="number"
                        min={5}
                        max={2500}
                        step={5}
                        value={item.estimated_grams}
                        onChange={(e) =>
                          updateItemGrams(idx, Number(e.target.value))
                        }
                        className="w-20 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-semibold text-[var(--ink-primary)]"
                      />
                      g
                    </label>
                    <div className="flex items-center gap-2.5 text-[var(--ink-muted)]">
                      <span className="font-bold text-[var(--ink-primary)]">
                        {item.calories} kcal
                      </span>
                      <span>P {item.protein_g}g</span>
                      <span>H {item.carbs_g}g</span>
                      <span>G {item.fat_g}g</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label
                htmlFor="photo-meal-type"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Guardar em
              </label>
              <select
                id="photo-meal-type"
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
              onClick={handleSave}
              className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-white hover:bg-[#1e3328] disabled:opacity-60"
            >
              {saving
                ? "A guardar..."
                : `Guardar refeição (${totalKcal} kcal)`}
            </button>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
