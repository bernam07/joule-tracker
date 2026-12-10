"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Barcode,
  Camera,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Utensils,
} from "lucide-react";
import { EnergyLedger } from "@/components/EnergyLedger";
import { AuthGate } from "@/components/AuthGate";
import { JouleLogo } from "@/components/JouleLogo";
import { PhotoAnalyzerModal } from "@/components/PhotoAnalyzerModal";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { ManualEntryModal } from "@/components/ManualEntryModal";
import { EditFoodModal } from "@/components/EditFoodModal";
import { HelioSyncPanel } from "@/components/HelioSyncPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import {
  formatLocalDateIso,
  formatReadableDate,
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
  updateFoodEntry,
} from "@/lib/storage";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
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
  const [targetMealType, setTargetMealType] = useState<MealType | null>(null);

  const supabaseEnabled = isSupabaseConfigured();

  const [authChecked, setAuthChecked] = useState(!supabaseEnabled);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [mode, setMode] = useState<"supabase" | "local">(
    supabaseEnabled ? "supabase" : "local"
  );
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [health, setHealth] = useState<HealthDailyMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  const [photoOpen, setPhotoOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);

  useEffect(() => {
    const localToday = formatLocalDateIso();
    setTodayIso(localToday);
    setSelectedDate(localToday);
    setDefaultMealType(inferCurrentMealType());
  }, []);

  const syncAuthSession = useCallback(async () => {
    if (!supabaseEnabled) {
      setAuthChecked(true);
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setAuthChecked(true);
      return;
    }
    const { data } = await supabase.auth.getUser();
    const email = data.user?.email ?? null;
    setUserEmail(email);
    if (!email) {
      setEntries([]);
      setHealth(null);
      setProfile(DEFAULT_PROFILE);
    }
    setAuthChecked(true);
  }, [supabaseEnabled]);

  useEffect(() => {
    void syncAuthSession();
    if (!supabaseEnabled) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email ?? null;
      setUserEmail(email);
      if (!email) {
        setEntries([]);
        setHealth(null);
        setProfile(DEFAULT_PROFILE);
      }
      setAuthChecked(true);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabaseEnabled, syncAuthSession]);

  const refreshAll = useCallback(async () => {
    if (!selectedDate) return;
    if (supabaseEnabled && !userEmail) return;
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
    } finally {
      setLoading(false);
    }
  }, [selectedDate, supabaseEnabled, userEmail]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshAll();
      }
    };
    const handleFocus = () => {
      void refreshAll();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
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

  const handleUpdateEntry = async (
    id: string,
    patch: Pick<
      FoodEntry,
      "serving_grams" | "calories" | "protein_g" | "carbs_g" | "fat_g" | "meal_type" | "name"
    >
  ) => {
    const updated = await updateFoodEntry(id, patch);
    if (updated) {
      setEntries((prev) => prev.map((e) => (e.id === id ? updated : e)));
    }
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
  const activeMealForModals = targetMealType ?? defaultMealType;

  if (!authChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)]">
        <div className="flex flex-col items-center gap-3">
          <JouleLogo size={48} />
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Checking session...
          </p>
        </div>
      </div>
    );
  }

  if (supabaseEnabled && !userEmail) {
    return (
      <AuthGate
        onAuthenticated={async () => {
          await syncAuthSession();
        }}
      />
    );
  }

  return (
    <div
      className={`mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-safe ${
        activeTab === "today" ? "pb-28" : "pb-10"
      }`}
    >
      {/* Top header */}
      <header className="flex items-center justify-between gap-2 pb-3 pt-1">
        <div className="flex items-center gap-2.5">
          <JouleLogo size={36} className="shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-[var(--ink-primary)]">
            Joule
          </span>
        </div>

        {/* Date stepper */}
        <div className="flex items-center gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            disabled={!selectedDate}
            onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
            aria-label="Previous day"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (todayIso) setSelectedDate(todayIso);
            }}
            className="px-2.5 text-xs font-semibold text-[var(--ink-primary)]"
          >
            {formatReadableDate(selectedDate, todayIso)}
          </button>
          <button
            type="button"
            disabled={isToday}
            onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
            aria-label="Next day"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Primary navigation — single-line labels that never wrap */}
      <nav
        aria-label="Sections"
        className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1"
      >
        {[
          { id: "today" as const, label: "Today", icon: Utensils },
          { id: "helio" as const, label: "Strap", icon: Activity },
          { id: "settings" as const, label: "Goals", icon: SlidersHorizontal },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === "today" || tab.id === "helio") {
                  void refreshAll();
                }
              }}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Main content */}
      <main className="flex-1 space-y-4">
        {activeTab === "today" && (
          <>
            <EnergyLedger
              entries={entries}
              health={health}
              profile={profile}
              onOpenHelioTab={() => setActiveTab("helio")}
            />

            {/* Unified Architectural Meal Ledger */}
            <section
              aria-label="Daily meals"
              className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]"
            >
              {loading && entries.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
                  Loading diary...
                </div>
              ) : (
                mealOrder.map((mealKey) => {
                  const group = entries.filter((e) => e.meal_type === mealKey);
                  const mealKcal = group.reduce((s, e) => s + e.calories, 0);
                  const isEmpty = group.length === 0;

                  return (
                    <div key={mealKey} className="px-4 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                            {MEAL_LABELS[mealKey]}
                          </h2>
                          {isEmpty ? (
                            <span className="text-xs text-[var(--ink-muted)]">
                              Empty
                            </span>
                          ) : (
                            <span className="font-display text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                              {mealKcal} kcal
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setTargetMealType(mealKey);
                            setManualOpen(true);
                          }}
                          aria-label={`Add food to ${MEAL_LABELS[mealKey]}`}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add
                        </button>
                      </div>

                      {!isEmpty && (
                        <ul className="mt-2 divide-y divide-[var(--border-hairline)]/60">
                          {group.map((entry) => (
                            <li key={entry.id}>
                              <button
                                type="button"
                                onClick={() => setEditingEntry(entry)}
                                className="flex w-full items-start justify-between gap-3 rounded-xl py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]/50 active:bg-[var(--bg-subtle)]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                                      {entry.name}
                                    </p>
                                    {entry.source === "photo_ai" && (
                                      <span
                                        title="AI estimate"
                                        className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--accent-vital-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-vital)]"
                                      >
                                        <Sparkles
                                          className="h-2.5 w-2.5"
                                          aria-hidden="true"
                                        />
                                        AI
                                      </span>
                                    )}
                                    {entry.source === "barcode" && (
                                      <span
                                        title="Scanned barcode"
                                        className="inline-flex shrink-0 items-center rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]"
                                      >
                                        EAN
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-0.5 flex items-center gap-3 text-xs text-[var(--ink-muted)] tabular-nums">
                                    <span>{entry.serving_grams}g</span>
                                    <span className="text-[var(--macro-protein)]/90">
                                      {entry.protein_g}g P
                                    </span>
                                    <span className="text-[var(--macro-carbs)]/90">
                                      {entry.carbs_g}g C
                                    </span>
                                    <span className="text-[var(--macro-fat)]/90">
                                      {entry.fat_g}g F
                                    </span>
                                  </div>
                                </div>

                                <span className="font-display shrink-0 pt-0.5 text-sm font-semibold text-[var(--ink-primary)] tabular-nums">
                                  {entry.calories}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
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
            onSelectDate={(iso) => setSelectedDate(iso)}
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
            onAuthChange={async () => {
              await syncAuthSession();
              await refreshAll();
            }}
          />
        )}
      </main>

      {/* Bottom Quick-Capture Dock — shown exclusively on Today view */}
      {activeTab === "today" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-safe">
          <div className="mx-auto grid max-w-lg grid-cols-3 gap-2 px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setTargetMealType(null);
                setPhotoOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-vital)] px-3 py-3 text-sm font-bold text-[var(--accent-vital-ink)] hover:brightness-110 active:scale-[0.99]"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Snap meal
            </button>

            <button
              type="button"
              onClick={() => {
                setTargetMealType(null);
                setBarcodeOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] active:scale-[0.99]"
            >
              <Barcode className="h-4 w-4" aria-hidden="true" />
              Barcode
            </button>

            <button
              type="button"
              onClick={() => {
                setTargetMealType(null);
                setManualOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] active:scale-[0.99]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </button>
          </div>
        </div>
      )}

      {/* Native <dialog> modals */}
      <PhotoAnalyzerModal
        open={photoOpen}
        onClose={() => {
          setPhotoOpen(false);
          setTargetMealType(null);
        }}
        loggedDate={selectedDate}
        defaultMealType={activeMealForModals}
        onSaveEntries={handleSaveEntries}
      />

      <BarcodeScannerModal
        open={barcodeOpen}
        onClose={() => {
          setBarcodeOpen(false);
          setTargetMealType(null);
        }}
        loggedDate={selectedDate}
        defaultMealType={activeMealForModals}
        onSaveEntry={handleSaveSingleEntry}
      />

      <ManualEntryModal
        open={manualOpen}
        onClose={() => {
          setManualOpen(false);
          setTargetMealType(null);
        }}
        loggedDate={selectedDate}
        defaultMealType={activeMealForModals}
        onSaveEntries={handleSaveEntries}
      />

      <EditFoodModal
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
        onUpdate={handleUpdateEntry}
        onDelete={handleDeleteEntry}
      />
    </div>
  );
}
