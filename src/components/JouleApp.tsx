"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Barcode,
  Camera,
  ChevronLeft,
  ChevronRight,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import { EnergyLedger } from "@/components/EnergyLedger";
import { PhotoAnalyzerModal } from "@/components/PhotoAnalyzerModal";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { ManualEntryModal } from "@/components/ManualEntryModal";
import { HelioSyncPanel } from "@/components/HelioSyncPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import {
  formatLocalDateIso,
  formatReadablePtDate,
  shiftIsoDate,
} from "@/lib/date";
import {
  addFoodEntries,
  DEFAULT_PROFILE,
  deleteFoodEntry,
  loadFoodEntries,
  loadHealthMetrics,
  loadProfile,
  saveBulkHealthMetrics,
  saveHealthMetrics,
  saveProfile,
} from "@/lib/storage";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  MEAL_LABELS,
  type FoodEntry,
  type HealthDailyMetrics,
  type MealType,
  type UserProfile,
} from "@/types/nutrition";

type ActiveTab = "today" | "helio" | "settings";

function inferCurrentMealType(): MealType {
  const hour = new Date().getHours();
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour >= 19) return "dinner";
  return "snack";
}

export function JouleApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("today");
  const [todayIso, setTodayIso] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [defaultMealType, setDefaultMealType] = useState<MealType>("lunch");

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [mode, setMode] = useState<"supabase" | "local">("local");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [health, setHealth] = useState<HealthDailyMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  const [photoOpen, setPhotoOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    const localToday = formatLocalDateIso();
    setTodayIso(localToday);
    setSelectedDate(localToday);
    setDefaultMealType(inferCurrentMealType());
  }, []);

  const refreshAll = useCallback(async () => {
    if (!selectedDate) return;
    setLoading(true);
    try {
      const [profileRes, dayEntries, dayHealth] = await Promise.all([
        loadProfile(),
        loadFoodEntries(selectedDate),
        loadHealthMetrics(selectedDate),
      ]);
      setProfile(profileRes.profile);
      setMode(profileRes.mode);
      setEntries(dayEntries);
      setHealth(dayHealth);

      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        setUserEmail(data.user?.email ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSaveEntries = async (
    newEntries: Omit<FoodEntry, "id" | "created_at">[]
  ) => {
    const inserted = await addFoodEntries(newEntries);
    setEntries((prev) => [...prev, ...inserted]);
  };

  const handleSaveSingleEntry = async (
    entry: Omit<FoodEntry, "id" | "created_at">
  ) => {
    await handleSaveEntries([entry]);
  };

  const handleDeleteEntry = async (id: string) => {
    await deleteFoodEntry(id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleSaveHealth = async (metrics: HealthDailyMetrics) => {
    await saveHealthMetrics(metrics);
    if (metrics.metric_date === selectedDate) {
      setHealth(metrics);
    }
  };

  const handleImportBulkHealth = async (list: HealthDailyMetrics[]) => {
    const count = await saveBulkHealthMetrics(list);
    const matching = list.find((m) => m.metric_date === selectedDate);
    if (matching) setHealth(matching);
    return count;
  };

  const handleSaveProfile = async (next: UserProfile) => {
    await saveProfile(next);
    setProfile(next);
  };

  const mealOrder: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
  const isToday = !selectedDate || !todayIso || selectedDate === todayIso;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-safe pb-28">
      {/* Cabeçalho compacto */}
      <header className="flex items-center justify-between gap-2 pb-3 pt-1">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--ink-primary)] text-sm font-extrabold text-white"
          >
            J
          </div>
          <div>
            <span className="block text-base font-extrabold leading-none tracking-tight text-[var(--ink-primary)]">
              Joule
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-[var(--ink-muted)]">
              {mode === "supabase" ? "Nuvem Supabase" : "Local · iPhone PWA"}
            </span>
          </div>
        </div>

        {/* Navegação de data */}
        <div className="flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            disabled={!selectedDate}
            onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
            aria-label="Dia anterior"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (todayIso) setSelectedDate(todayIso);
            }}
            className="px-2 text-xs font-bold text-[var(--ink-primary)]"
          >
            {formatReadablePtDate(selectedDate, todayIso)}
          </button>
          <button
            type="button"
            disabled={isToday}
            onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
            aria-label="Dia seguinte"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Separadores principais */}
      <nav
        aria-label="Secções principais"
        className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1"
      >
        {[
          { id: "today" as const, label: "Diário", icon: Utensils },
          { id: "helio" as const, label: "Helio / Zepp", icon: Activity },
          { id: "settings" as const, label: "Definições", icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                active
                  ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Conteúdo */}
      <main className="flex-1 space-y-4">
        {activeTab === "today" && (
          <>
            <EnergyLedger
              entries={entries}
              health={health}
              profile={profile}
              onOpenHelioTab={() => setActiveTab("helio")}
            />

            {/* Lista de refeições */}
            <section aria-label="Refeições registadas" className="space-y-3">
              {loading ? (
                <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--ink-muted)]">
                  A carregar o teu dia...
                </div>
              ) : entries.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-8 text-center">
                  <p className="text-sm font-bold text-[var(--ink-primary)]">
                    Ainda sem refeições registadas
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                    Tira uma foto ao prato para estimar macros com IA, faz scan ao código de barras de um produto ou adiciona manualmente em baixo.
                  </p>
                </div>
              ) : (
                mealOrder.map((mealKey) => {
                  const group = entries.filter((e) => e.meal_type === mealKey);
                  if (group.length === 0) return null;
                  const mealKcal = group.reduce((s, e) => s + e.calories, 0);

                  return (
                    <div
                      key={mealKey}
                      className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                    >
                      <div className="flex items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                        <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                          {MEAL_LABELS[mealKey]}
                        </h2>
                        <span className="text-xs font-extrabold text-[var(--ink-primary)] tabular-nums">
                          {mealKcal} kcal
                        </span>
                      </div>

                      <ul className="divide-y divide-[var(--border-hairline)]">
                        {group.map((entry) => (
                          <li
                            key={entry.id}
                            className="flex items-start justify-between gap-3 py-3 first:pt-2.5 last:pb-0.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                                  {entry.name}
                                </p>
                                {entry.source === "photo_ai" && (
                                  <span
                                    title="Detetado por Foto IA"
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--accent-vital-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-vital)]"
                                  >
                                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                                    Foto
                                  </span>
                                )}
                                {entry.source === "barcode" && (
                                  <span
                                    title="Código de barras"
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink-muted)]"
                                  >
                                    <Barcode className="h-2.5 w-2.5" aria-hidden="true" />
                                    EAN
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
                                {entry.serving_grams}g · P {entry.protein_g}g · H{" "}
                                {entry.carbs_g}g · G {entry.fat_g}g
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 tabular-nums">
                              <span className="text-sm font-bold text-[var(--ink-primary)]">
                                {entry.calories}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteEntry(entry.id)}
                                aria-label={`Apagar ${entry.name}`}
                                className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-red-50 hover:text-[var(--error-ink)]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              )}
            </section>
          </>
        )}

        {activeTab === "helio" && (
          <HelioSyncPanel
            selectedDate={selectedDate}
            health={health}
            profile={profile}
            mode={mode}
            onSaveHealth={handleSaveHealth}
            onImportBulkHealth={handleImportBulkHealth}
            onRefresh={refreshAll}
          />
        )}

        {activeTab === "settings" && (
          <SettingsPanel
            profile={profile}
            mode={mode}
            userEmail={userEmail}
            onSaveProfile={handleSaveProfile}
            onAuthChange={refreshAll}
          />
        )}
      </main>

      {/* Dock inferior fixo na zona do polegar (Quick-Capture) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm pb-safe">
        <div className="mx-auto grid max-w-lg grid-cols-[1.3fr_1fr_auto] gap-2 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setPhotoOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-white hover:bg-[#1e3328] active:scale-[0.99]"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Foto IA
          </button>

          <button
            type="button"
            onClick={() => setBarcodeOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-3 text-sm font-bold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] active:scale-[0.99]"
          >
            <Barcode className="h-4 w-4" aria-hidden="true" />
            Barras
          </button>

          <button
            type="button"
            onClick={() => setManualOpen(true)}
            aria-label="Adicionar alimento manualmente"
            className="inline-flex items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-3 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] active:scale-[0.99]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Modais nativos <dialog> */}
      <PhotoAnalyzerModal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        loggedDate={selectedDate}
        defaultMealType={defaultMealType}
        onSaveEntries={handleSaveEntries}
      />

      <BarcodeScannerModal
        open={barcodeOpen}
        onClose={() => setBarcodeOpen(false)}
        loggedDate={selectedDate}
        defaultMealType={defaultMealType}
        onSaveEntry={handleSaveSingleEntry}
      />

      <ManualEntryModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        loggedDate={selectedDate}
        defaultMealType={defaultMealType}
        onSaveEntry={handleSaveSingleEntry}
      />
    </div>
  );
}
