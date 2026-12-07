import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  FoodEntry,
  HealthDailyMetrics,
  UserProfile,
} from "@/types/nutrition";

const KEYS = {
  entries: "joule_food_entries_v1",
  health: "joule_health_daily_v1",
  profile: "joule_profile_v1",
};

export const DEFAULT_PROFILE: UserProfile = {
  daily_calorie_goal: 2100,
  protein_goal_g: 150,
  carbs_goal_g: 220,
  fat_goal_g: 65,
  add_active_calories: true,
  webhook_token: "joule-local-dev-token",
};

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export async function getActiveUserId(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function loadProfile(): Promise<{
  profile: UserProfile;
  mode: "supabase" | "local";
}> {
  if (isSupabaseConfigured()) {
    const userId = await getActiveUserId();
    if (!userId) {
      return { profile: DEFAULT_PROFILE, mode: "supabase" };
    }
    const supabase = createSupabaseBrowserClient()!;
    const { data } = await supabase
      .from("profiles")
      .select(
        "daily_calorie_goal, protein_goal_g, carbs_goal_g, fat_goal_g, add_active_calories, webhook_token"
      )
      .eq("id", userId)
      .single();

    if (data) {
      return { profile: data as UserProfile, mode: "supabase" };
    }

    // Self-heal missing profile row (e.g. account created before schema.sql ran)
    try {
      const res = await fetch("/api/profile", { method: "POST" });
      if (res.ok) {
        const json = (await res.json()) as { profile: UserProfile | null };
        if (json.profile) {
          return { profile: json.profile, mode: "supabase" };
        }
      }
    } catch {
      // ignore offline fallback
    }

    return { profile: DEFAULT_PROFILE, mode: "supabase" };
  }
  return {
    profile: readLocal<UserProfile>(KEYS.profile, DEFAULT_PROFILE),
    mode: "local",
  };
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  const userId = await getActiveUserId();
  if (userId) {
    const supabase = createSupabaseBrowserClient()!;
    await supabase
      .from("profiles")
      .update({
        daily_calorie_goal: profile.daily_calorie_goal,
        protein_goal_g: profile.protein_goal_g,
        carbs_goal_g: profile.carbs_goal_g,
        fat_goal_g: profile.fat_goal_g,
        add_active_calories: profile.add_active_calories,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);
    return;
  }
  writeLocal(KEYS.profile, profile);
}

export async function loadFoodEntries(dateIso: string): Promise<FoodEntry[]> {
  if (isSupabaseConfigured()) {
    const userId = await getActiveUserId();
    if (!userId) return [];
    const supabase = createSupabaseBrowserClient()!;
    const { data } = await supabase
      .from("food_entries")
      .select("*")
      .eq("user_id", userId)
      .eq("logged_date", dateIso)
      .order("created_at", { ascending: true });

    return (data ?? []) as FoodEntry[];
  }

  const all = readLocal<FoodEntry[]>(KEYS.entries, []);
  return all.filter((e) => e.logged_date === dateIso);
}

export async function addFoodEntries(
  entries: Omit<FoodEntry, "id" | "created_at">[]
): Promise<FoodEntry[]> {
  const userId = await getActiveUserId();
  if (userId) {
    const supabase = createSupabaseBrowserClient()!;
    const payload = entries.map((e) => ({ ...e, user_id: userId }));
    const { data, error } = await supabase
      .from("food_entries")
      .insert(payload)
      .select("*");

    if (error) throw new Error(error.message);
    return (data ?? []) as FoodEntry[];
  }

  const now = new Date().toISOString();
  const created: FoodEntry[] = entries.map((e) => ({
    ...e,
    id: crypto.randomUUID(),
    created_at: now,
  }));

  const all = readLocal<FoodEntry[]>(KEYS.entries, []);
  writeLocal(KEYS.entries, [...all, ...created]);
  return created;
}

export async function updateFoodEntry(
  id: string,
  patch: Pick<
    FoodEntry,
    "serving_grams" | "calories" | "protein_g" | "carbs_g" | "fat_g" | "meal_type" | "name"
  >
): Promise<FoodEntry | null> {
  const userId = await getActiveUserId();
  if (userId) {
    const supabase = createSupabaseBrowserClient()!;
    const { data, error } = await supabase
      .from("food_entries")
      .update(patch)
      .eq("id", id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return (data as FoodEntry) ?? null;
  }

  const all = readLocal<FoodEntry[]>(KEYS.entries, []);
  let updated: FoodEntry | null = null;
  const next = all.map((e) => {
    if (e.id !== id) return e;
    updated = { ...e, ...patch };
    return updated;
  });
  writeLocal(KEYS.entries, next);
  return updated;
}

export async function deleteFoodEntry(id: string): Promise<void> {
  const userId = await getActiveUserId();
  if (userId) {
    const supabase = createSupabaseBrowserClient()!;
    await supabase
      .from("food_entries")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    return;
  }

  const all = readLocal<FoodEntry[]>(KEYS.entries, []);
  writeLocal(
    KEYS.entries,
    all.filter((e) => e.id !== id)
  );
}

export async function loadHealthMetrics(
  dateIso: string
): Promise<HealthDailyMetrics | null> {
  if (isSupabaseConfigured()) {
    const userId = await getActiveUserId();
    if (!userId) return null;
    const supabase = createSupabaseBrowserClient()!;
    const { data } = await supabase
      .from("health_daily_metrics")
      .select("*")
      .eq("user_id", userId)
      .eq("metric_date", dateIso)
      .maybeSingle();

    return (data as HealthDailyMetrics | null) ?? null;
  }

  // Em modo local, verifica também se o endpoint /api/health/webhook recebeu algo recente
  const map = readLocal<Record<string, HealthDailyMetrics>>(KEYS.health, {});
  let localVal = map[dateIso] ?? null;

  try {
    const res = await fetch(`/api/health/webhook?date=${encodeURIComponent(dateIso)}`);
    if (res.ok) {
      const json = (await res.json()) as { metrics: HealthDailyMetrics | null };
      if (json.metrics) {
        if (!localVal || json.metrics.synced_at > localVal.synced_at) {
          localVal = json.metrics;
          map[dateIso] = json.metrics;
          writeLocal(KEYS.health, map);
        }
      }
    }
  } catch {
    // offline fallback
  }

  return localVal;
}

export async function saveHealthMetrics(
  metrics: HealthDailyMetrics
): Promise<void> {
  const userId = await getActiveUserId();
  if (userId) {
    const supabase = createSupabaseBrowserClient()!;
    await supabase
      .from("health_daily_metrics")
      .upsert({ ...metrics, user_id: userId }, { onConflict: "user_id,metric_date" });
    return;
  }

  const map = readLocal<Record<string, HealthDailyMetrics>>(KEYS.health, {});
  map[metrics.metric_date] = metrics;
  writeLocal(KEYS.health, map);
}

export async function saveBulkHealthMetrics(
  list: HealthDailyMetrics[]
): Promise<number> {
  if (list.length === 0) return 0;

  const userId = await getActiveUserId();
  if (userId) {
    const supabase = createSupabaseBrowserClient()!;
    const rows = list.map((m) => ({ ...m, user_id: userId }));
    const { error } = await supabase
      .from("health_daily_metrics")
      .upsert(rows, { onConflict: "user_id,metric_date" });
    if (error) throw new Error(error.message);
    return rows.length;
  }

  const map = readLocal<Record<string, HealthDailyMetrics>>(KEYS.health, {});
  for (const m of list) {
    map[m.metric_date] = m;
  }
  writeLocal(KEYS.health, map);
  return list.length;
}
