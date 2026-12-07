"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Barcode, Camera, Loader2, Search, StopCircle } from "lucide-react";
import { ModalSheet } from "@/components/ModalSheet";
import {
  MEAL_LABELS,
  type BarcodeProduct,
  type FoodEntry,
  type MealType,
} from "@/types/nutrition";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  loggedDate: string;
  defaultMealType: MealType;
  onSaveEntry: (entry: Omit<FoodEntry, "id" | "created_at">) => Promise<void>;
}

export function BarcodeScannerModal({
  open,
  onClose,
  loggedDate,
  defaultMealType,
  onSaveEntry,
}: BarcodeScannerModalProps) {
  const scannerId = useId().replace(/:/g, "");
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );

  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [product, setProduct] = useState<BarcodeProduct | null>(null);
  const [grams, setGrams] = useState(100);
  const [mealType, setMealType] = useState<MealType>(defaultMealType);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // já parado
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
    }
    return () => {
      void stopCamera();
    };
  }, [open]);

  const handleClose = () => {
    void stopCamera();
    setProduct(null);
    setError(null);
    setManualCode("");
    onClose();
  };

  const lookupBarcode = async (code: string) => {
    const clean = code.replace(/\D/g, "");
    if (clean.length < 8) {
      setError("Introduz um código de barras válido (8 a 14 dígitos).");
      return;
    }

    setLoading(true);
    setError(null);
    setProduct(null);

    try {
      const res = await fetch(`/api/barcode/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Produto não encontrado.");
        return;
      }
      const found = data as BarcodeProduct;
      setProduct(found);
      setGrams(found.serving_grams || 100);
      setManualCode(clean);
    } catch {
      setError("Não foi possível consultar o código de barras agora.");
    } finally {
      setLoading(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    setProduct(null);
    setScanning(true);

    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        "html5-qrcode"
      );

      // Aguarda o container estar montado no DOM
      await new Promise((r) => setTimeout(r, 60));

      const qr = new Html5Qrcode(`barcode-reader-${scannerId}`, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
        verbose: false,
      });

      scannerRef.current = qr;

      await qr.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 260, height: 120 },
          aspectRatio: 1.5,
        },
        (decodedText) => {
          void stopCamera();
          void lookupBarcode(decodedText);
        },
        () => {
          // frame sem código detetado — ignorar
        }
      );
    } catch (err) {
      setScanning(false);
      setError(
        err instanceof Error && err.message.includes("NotAllowedError")
          ? "Permissão da câmara recusada. Permite o acesso à câmara nas definições do Safari."
          : "Não foi possível abrir a câmara. Em HTTPS/iPhone verifica a permissão ou escreve o código abaixo."
      );
    }
  };

  const ratio = Math.max(0.01, grams / 100);
  const computedKcal = product ? Math.round(product.per_100g.calories * ratio) : 0;
  const computedProtein = product
    ? Math.round(product.per_100g.protein_g * ratio * 10) / 10
    : 0;
  const computedCarbs = product
    ? Math.round(product.per_100g.carbs_g * ratio * 10) / 10
    : 0;
  const computedFat = product
    ? Math.round(product.per_100g.fat_g * ratio * 10) / 10
    : 0;
  const computedFiber = product
    ? Math.round(product.per_100g.fiber_g * ratio * 10) / 10
    : 0;

  const handleSave = async () => {
    if (!product) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveEntry({
        logged_date: loggedDate,
        meal_type: mealType,
        name: product.name,
        brand: product.brand,
        source: "barcode",
        barcode: product.barcode,
        serving_grams: grams,
        calories: computedKcal,
        protein_g: computedProtein,
        carbs_g: computedCarbs,
        fat_g: computedFat,
        fiber_g: computedFiber,
        ai_confidence: null,
        notes: product.serving_size_label
          ? `Porção embalagem: ${product.serving_size_label}`
          : null,
      });
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao guardar o alimento.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={handleClose}
      title="Ler código de barras"
      subtitle="Consulta direta à base nutricional Open Food Facts"
    >
      <div className="space-y-4">
        {/* Câmara scanner */}
        <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          {scanning ? (
            <div className="relative">
              <div
                id={`barcode-reader-${scannerId}`}
                className="min-h-56 w-full bg-black"
              />
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[var(--ink-primary)]/90 px-4 py-2 text-xs font-semibold text-white"
              >
                <StopCircle className="h-4 w-4" aria-hidden="true" />
                Parar câmara
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-5 text-center">
              <Barcode className="h-8 w-8 text-[var(--ink-muted)]" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[var(--ink-primary)]">
                Aponta a câmara para o código EAN na embalagem
              </p>
              <button
                type="button"
                autoFocus
                onClick={() => void startCamera()}
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1e3328]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Ativar leitor de câmara
              </button>
            </div>
          )}
        </div>

        {/* Pesquisa manual por código */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookupBarcode(manualCode);
          }}
          className="space-y-1.5"
        >
          <label
            htmlFor="manual-barcode"
            className="block text-xs font-semibold text-[var(--ink-primary)]"
          >
            Ou escreve o código de barras manualmente
          </label>
          <div className="flex gap-2">
            <input
              id="manual-barcode"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{8,14}"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ex: 5601012001013"
              className="joule-input flex-1 tabular-nums"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-vital)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              Procurar
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-[var(--ink-muted)]">
            <span>Testar rapidamente:</span>
            <button
              type="button"
              onClick={() => void lookupBarcode("3017620422003")}
              className="rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--ink-primary)] hover:bg-[#E2E7DE]"
            >
              Nutella (EAN)
            </button>
            <button
              type="button"
              onClick={() => void lookupBarcode("5601009920013")}
              className="rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--ink-primary)] hover:bg-[#E2E7DE]"
            >
              Produto PT
            </button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-[var(--error-bg)] px-3.5 py-2.5 text-sm text-[var(--error-ink)]"
          >
            {error}
          </div>
        )}

        {/* Produto encontrado */}
        {product && (
          <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <div className="flex items-start gap-3">
              {product.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-14 w-14 shrink-0 rounded-xl border border-[var(--border-hairline)] bg-white object-contain p-1"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[var(--ink-primary)]">
                  {product.name}
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  {product.brand || "Sem marca"} · {product.per_100g.calories} kcal / 100g
                  {product.nutriscore ? ` · Nutri-Score ${product.nutriscore}` : ""}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="barcode-grams"
                  className="block text-xs font-semibold text-[var(--ink-primary)]"
                >
                  Quantidade consumida (g/ml)
                </label>
                <input
                  id="barcode-grams"
                  type="number"
                  min={1}
                  max={3000}
                  step={5}
                  value={grams}
                  onChange={(e) => setGrams(Math.max(1, Number(e.target.value) || 0))}
                  className="joule-input mt-1 tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="barcode-meal-type"
                  className="block text-xs font-semibold text-[var(--ink-primary)]"
                >
                  Refeição
                </label>
                <select
                  id="barcode-meal-type"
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
                <span className="block text-[var(--ink-muted)]">Calorias</span>
                <strong className="text-sm font-extrabold text-[var(--ink-primary)]">
                  {computedKcal}
                </strong>
              </div>
              <div>
                <span className="block text-[var(--ink-muted)]">Proteína</span>
                <strong className="text-sm font-bold text-[var(--macro-protein)]">
                  {computedProtein}g
                </strong>
              </div>
              <div>
                <span className="block text-[var(--ink-muted)]">Hidratos</span>
                <strong className="text-sm font-bold text-[var(--macro-carbs)]">
                  {computedCarbs}g
                </strong>
              </div>
              <div>
                <span className="block text-[var(--ink-muted)]">Gordura</span>
                <strong className="text-sm font-bold text-[var(--macro-fat)]">
                  {computedFat}g
                </strong>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="w-full rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-white hover:bg-[#1e3328] disabled:opacity-60"
            >
              {saving ? "A guardar..." : `Adicionar (${computedKcal} kcal)`}
            </button>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
