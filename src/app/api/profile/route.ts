import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createSupabaseServerClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

/**
 * Ensures the signed-in user has a row in public.profiles with a real cryptographic
 * webhook_token (generated in Node so it never depends on Postgres pgcrypto search_path).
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
      { error: "SUPABASE_SERVICE_ROLE_KEY is not configured on the server" },
      { status: 503 }
    );
  }

  // 1. Check if profile already exists
  const { data: existing, error: selectErr } = await admin
    .from("profiles")
    .select(
      "daily_calorie_goal, protein_goal_g, carbs_goal_g, fat_goal_g, add_active_calories, webhook_token"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (selectErr) {
    console.error("[api/profile] select error:", selectErr);
    return NextResponse.json(
      { error: `Database error reading profiles: ${selectErr.message}` },
      { status: 500 }
    );
  }

  if (existing && existing.webhook_token && existing.webhook_token !== "joule-local-dev-token") {
    return NextResponse.json({ profile: existing, mode: "supabase" });
  }

  // 2. Create (or repair) profile row with a cryptographic token generated in Node
  const freshToken = randomBytes(24).toString("hex");
  const { data: created, error: upsertErr } = await admin
    .from("profiles")
    .upsert(
      {
        id: user.id,
        webhook_token: freshToken,
      },
      { onConflict: "id" }
    )
    .select(
      "daily_calorie_goal, protein_goal_g, carbs_goal_g, fat_goal_g, add_active_calories, webhook_token"
    )
    .single();

  if (upsertErr || !created) {
    console.error("[api/profile] upsert error:", upsertErr);
    return NextResponse.json(
      {
        error: `Could not create profile: ${upsertErr?.message || "unknown error"}`,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: created, mode: "supabase" });
}
