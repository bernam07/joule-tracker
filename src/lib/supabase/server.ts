import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

function getSupabasePublicKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}

export function isSupabaseServerConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabasePublicKey());
}

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabasePublicKey();
  if (!url || !key) return null;

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Ignore cookie writes when invoked in read-only Server Component contexts
        }
      },
    },
  });
}

/**
 * Verifies a Supabase authenticated user on the server for protected API routes.
 * Returns a 401/403 NextResponse if unauthorized, or null when access is allowed.
 */
export async function requireApiAuth(): Promise<NextResponse | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json(
      { error: "Authentication required. Please sign in to Joule." },
      { status: 401 }
    );
  }

  // Optional strict email allowlist (comma-separated) for single-user / family lock-down
  const allowlistRaw = process.env.ALLOWED_USER_EMAILS?.trim();
  if (allowlistRaw) {
    const allowed = allowlistRaw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const email = (user.email || "").toLowerCase();
    if (allowed.length > 0 && !allowed.includes(email)) {
      return NextResponse.json(
        { error: "Access restricted to authorized accounts." },
        { status: 403 }
      );
    }
  }

  return null;
}
