import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createSupabaseServerClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

/**
 * Ensures the signed-in user has a row in public.profiles (with a real webhook_token),
 * healing accounts created before schema.sql was executed.
 */
export async function POST() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ profile: null, mode: "local" });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is not configured" },
      { status: 503 }
    );
  }

  // Ensure profile row exists without overwriting existing settings or token
  await admin
    .from("profiles")
    .upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true });

  const { data, error } = await admin
    .from("profiles")
    .select(
      "daily_calorie_goal, protein_goal_g, carbs_goal_g, fat_goal_g, add_active_calories, webhook_token"
    )
    .eq("id", user.id)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Could not load or create profile" },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: data, mode: "supabase" });
}
