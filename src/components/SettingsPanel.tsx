"use client";

import { useState } from "react";
import { Cloud, LogIn, LogOut, Share, ShieldCheck } from "lucide-react";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type { UserProfile } from "@/types/nutrition";

interface SettingsPanelProps {
  profile: UserProfile;
  mode: "supabase" | "local";
  userEmail: string | null;
  onSaveProfile: (profile: UserProfile) => Promise<void>;
  onAuthChange: () => Promise<void>;
}

export function SettingsPanel({
  profile,
  mode,
  userEmail,
  onSaveProfile,
  onAuthChange,
}: SettingsPanelProps) {
  const [form, setForm] = useState<UserProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const supabaseReady = isSupabaseConfigured();

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSaveProfile(form);
      setSavedMsg("Metas guardadas.");
    } finally {
      setSaving(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setAuthLoading(true);
    setAuthError(null);
    setAuthMsg(null);

    try {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) setAuthError(error.message);
        else
          setAuthMsg(
            "Conta criada. Confirma o teu email (ou inicia sessão se a confirmação estiver desativada)."
          );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) setAuthError(error.message);
        else {
          setAuthMsg("Sessão iniciada na nuvem Supabase.");
          await onAuthChange();
        }
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    await onAuthChange();
  };

  return (
    <div className="space-y-4">
      {/* Metas diárias */}
      <form
        onSubmit={handleSaveGoals}
        className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      >
        <div>
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            Metas nutricionais
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Define o teu alvo base e como a atividade da Helio Strap ajusta o orçamento do dia.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="goal-kcal"
              className="block text-xs font-semibold text-[var(--ink-primary)]"
            >
              Calorias base (kcal)
            </label>
            <input
              id="goal-kcal"
              type="number"
              min={1000}
              max={6000}
              step={50}
              value={form.daily_calorie_goal}
              onChange={(e) =>
                setForm({
                  ...form,
                  daily_calorie_goal: Number(e.target.value) || 2000,
                })
              }
              className="joule-input mt-1 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="goal-protein"
              className="block text-xs font-semibold text-[var(--macro-protein)]"
            >
              Proteína (g)
            </label>
            <input
              id="goal-protein"
              type="number"
              min={30}
              max={400}
              step={5}
              value={form.protein_goal_g}
              onChange={(e) =>
                setForm({ ...form, protein_goal_g: Number(e.target.value) || 150 })
              }
              className="joule-input mt-1 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="goal-carbs"
              className="block text-xs font-semibold text-[var(--macro-carbs)]"
            >
              Hidratos (g)
            </label>
            <input
              id="goal-carbs"
              type="number"
              min={0}
              max={700}
              step={5}
              value={form.carbs_goal_g}
              onChange={(e) =>
                setForm({ ...form, carbs_goal_g: Number(e.target.value) || 220 })
              }
              className="joule-input mt-1 tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="goal-fat"
              className="block text-xs font-semibold text-[var(--macro-fat)]"
            >
              Gordura (g)
            </label>
            <input
              id="goal-fat"
              type="number"
              min={20}
              max={250}
              step={5}
              value={form.fat_goal_g}
              onChange={(e) =>
                setForm({ ...form, fat_goal_g: Number(e.target.value) || 65 })
              }
              className="joule-input mt-1 tabular-nums"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--bg-canvas)] p-3.5">
          <input
            type="checkbox"
            checked={form.add_active_calories}
            onChange={(e) =>
              setForm({ ...form, add_active_calories: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 accent-[var(--accent-vital)]"
          />
          <span className="text-xs leading-relaxed text-[var(--ink-primary)]">
            <strong>Somar calorias ativas da Helio Strap ao orçamento diário</strong>
            <span className="block text-[var(--ink-muted)]">
              Quando ativo, treinos e caminhadas registados na pulseira aumentam as calorias disponíveis no dia.
            </span>
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1e3328] disabled:opacity-60"
          >
            {saving ? "A guardar..." : "Guardar metas"}
          </button>
          {savedMsg && (
            <span className="text-xs font-semibold text-[var(--accent-vital)]">
              {savedMsg}
            </span>
          )}
        </div>
      </form>

      {/* Conta Supabase / Sincronização na nuvem */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Sincronização Supabase
            </h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              mode === "supabase"
                ? "bg-[var(--accent-vital-soft)] text-[var(--accent-vital)]"
                : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
            }`}
          >
            {mode === "supabase" ? "Nuvem ativa" : "Modo local"}
          </span>
        </div>

        {!supabaseReady ? (
          <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
            Os dados estão a ser guardados no teu dispositivo (modo local). Para sincronizar entre iPhone, Mac e receber webhooks em produção, adiciona as variáveis do Supabase em <code>.env.local</code> e executa <code>supabase/schema.sql</code>.
          </p>
        ) : userEmail ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-canvas)] p-3.5">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
              <span>
                Ligado como <strong>{userEmail}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sair
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuth} className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teu@email.com"
                className="joule-input"
              />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={
                  authMode === "signup" ? "new-password" : "current-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Palavra-passe"
                className="joule-input"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-[var(--error-ink)]">
                {authError}
              </p>
            )}
            {authMsg && (
              <p className="text-xs font-medium text-[var(--accent-vital)]">
                {authMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-vital)] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {authMode === "signin" ? "Entrar" : "Criar conta"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAuthMode(authMode === "signin" ? "signup" : "signin")
                }
                className="text-xs font-semibold text-[var(--ink-muted)] underline underline-offset-2"
              >
                {authMode === "signin"
                  ? "Ainda não tens conta? Registar"
                  : "Já tens conta? Entrar"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Instalar no iPhone como PWA */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center gap-2">
          <Share className="h-4 w-4 text-[var(--ink-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[var(--ink-primary)]">
            Instalar no iPhone como app nativa
          </h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          Abre esta página no <strong>Safari</strong>, toca no ícone <strong>Partilhar</strong> (quadrado com seta para cima) e escolhe{" "}
          <strong className="text-[var(--ink-primary)]">
            Adicionar ao ecrã principal
          </strong>
          . A Joule passa a abrir em ecrã inteiro com acesso rápido à câmara.
        </p>
      </section>
    </div>
  );
}
