export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type EntrySource = "photo_ai" | "barcode" | "manual";

export type HealthSource =
  | "apple_health_shortcut"
  | "health_auto_export"
  | "zepp_csv"
  | "manual";

export interface FoodEntry {
  id: string;
  logged_date: string; // YYYY-MM-DD
  meal_type: MealType;
  name: string;
  brand?: string | null;
  source: EntrySource;
  barcode?: string | null;
  serving_grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  ai_confidence?: "high" | "medium" | "low" | null;
  notes?: string | null;
  created_at: string;
}

export interface WorkoutItem {
  name: string;
  duration_min: number;
  calories: number;
  distance_km?: number | null;
  started_at?: string | null;
  auto_exercise?: boolean;
}

export interface HealthDailyMetrics {
  metric_date: string; // YYYY-MM-DD
  active_calories: number;
  basal_calories: number;
  steps: number;
  sleep_minutes?: number | null;
  resting_hr?: number | null;
  hrv_ms?: number | null;
  workouts: WorkoutItem[];
  source: HealthSource;
  synced_at: string;
}

export interface UserProfile {
  daily_calorie_goal: number;
  protein_goal_g: number;
  carbs_goal_g: number;
  fat_goal_g: number;
  add_active_calories: boolean;
  webhook_token: string;
}

export interface DetectedFoodItem {
  name: string;
  estimated_grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  confidence: "high" | "medium" | "low";
  notes?: string;
}

export interface PhotoAnalysisResult {
  meal_summary: string;
  items: DetectedFoodItem[];
  total_calories: number;
  provider_used?: "openrouter" | "gemini";
  model_used?: string;
}

export interface BarcodeProduct {
  barcode: string;
  name: string;
  brand: string | null;
  image_url: string | null;
  serving_size_label: string | null;
  serving_grams: number;
  per_100g: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  nutriscore: string | null;
}

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks & Extras",
};
