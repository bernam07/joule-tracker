"use client";

import { useRef, useState } from "react";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useDeferredValidation } from "@/lib/useDeferredValidation";

interface AuthGateProps {
  onAuthenticated: () => Promise<void>;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const formRef = useRef<HTMLFormElement>(null);
  useDeferredValidation(formRef);

  const signupDisabled = process.env.NEXT_PUBLIC_DISABLE_SIGNUP === "true";

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) return;

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Supabase authentication is not configured.");
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          await onAuthenticated();
        } else {
          setNotice(
            "Account created. Check your inbox to confirm your email, then sign in."
          );
          setMode("signin");
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        await onAuthenticated();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your email address first, then tap Forgot password.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setResetting(true);
    setError(null);
    setNotice(null);

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo:
            typeof window !== "undefined" ? window.location.origin : undefined,
        }
      );
      if (resetError) {
        setError(resetError.message);
      } else {
        setNotice("Password reset link sent to your email.");
      }
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-safe pb-safe">
      <main className="mt-8 sm:mt-16">
        <div className="mb-6 flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-lg font-extrabold text-[var(--accent-vital)]"
          >
            J
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[var(--ink-primary)]">
              {mode === "signin" ? "Sign in to Joule" : "Create your Joule account"}
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              Private nutrition &amp; Helio Strap workspace
            </p>
          </div>
        </div>

        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[var(--ink-primary)]"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                data-error="auth-email-error"
                className="joule-input mt-1.5"
              />
              <div id="auth-email-error" className="error-msg">
                <span role="img" aria-label="Error">
                  !
                </span>{" "}
                Enter a valid email address.
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  className="block text-xs font-semibold text-[var(--ink-primary)]"
                >
                  Password
                </label>
                {mode === "signin" && (
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => void handleForgotPassword()}
                    className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                  >
                    {resetting ? "Sending..." : "Forgot password?"}
                  </button>
                )}
              </div>

              <div className="relative mt-1.5">
                <input
                  id={mode === "signup" ? "new-password" : "current-password"}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  enterKeyHint="done"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  data-error="auth-password-error"
                  className="joule-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div id="auth-password-error" className="error-msg">
                <span role="img" aria-label="Error">
                  !
                </span>{" "}
                Password must be at least 6 characters.
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--error-border)] bg-[var(--error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--error-ink)]"
              >
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-xl bg-[var(--accent-vital-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--accent-vital)]">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-3 text-sm font-bold text-[var(--bg-canvas)] hover:bg-white disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {mode === "signin" ? "Signing in..." : "Creating account..."}
                </>
              ) : mode === "signin" ? (
                "Sign in"
              ) : (
                "Create account"
              )}
            </button>
          </form>
        </section>

        <div className="mt-4 flex flex-col items-center gap-3 text-center">
          {!signupDisabled && (
            <button
              type="button"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError(null);
                setNotice(null);
              }}
              className="text-xs font-semibold text-[var(--ink-muted)] underline underline-offset-2 hover:text-[var(--ink-primary)]"
            >
              {mode === "signin"
                ? "First time here? Create account"
                : "Already have an account? Sign in"}
            </button>
          )}

          <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Protected by Supabase Auth &amp; Row Level Security
          </p>
        </div>
      </main>
    </div>
  );
}
