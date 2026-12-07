"use client";

import { useMemo, useRef, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  FileUp,
  Flame,
  Footprints,
  Heart,
  Moon,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { formatSleepMinutes } from "@/lib/date";
import { parseZeppCsv } from "@/lib/zepp-csv";
import type { HealthDailyMetrics, UserProfile } from "@/types/nutrition";

interface HelioSyncPanelProps {
  selectedDate: string;
  health: HealthDailyMetrics | null;
  profile: UserProfile;
  mode: "supabase" | "local";
  onSaveHealth: (metrics: HealthDailyMetrics) => Promise<void>;
  onImportBulkHealth: (list: HealthDailyMetrics[]) => Promise<number>;
  onRefresh: () => Promise<void>;
}

export function HelioSyncPanel({
  selectedDate,
  health,
  profile,
  mode,
  onSaveHealth,
  onImportBulkHealth,
  onRefresh,
}: HelioSyncPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [manualActive, setManualActive] = useState(
    String(health?.active_calories ?? 0)
  );
  const [manualSteps, setManualSteps] = useState(String(health?.steps ?? 0));
  const [manualSleepHrs, setManualSleepHrs] = useState(
    health?.sleep_minutes ? (health.sleep_minutes / 60).toFixed(1) : ""
  );
  const [manualRhr, setManualRhr] = useState(
    health?.resting_hr ? String(health.resting_hr) : ""
  );

  const webhookUrl = useMemo(() => {
    if (typeof window === "undefined") return "/api/health/webhook";
    return `${window.location.origin}/api/health/webhook`;
  }, []);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setError("Não foi possível copiar automaticamente.");
    }
  };

  const samplePayload = JSON.stringify(
    {
      date: selectedDate,
      active_calories: 420,
      steps: 8650,
      sleep_hours: 7.4,
      resting_hr: 54,
      hrv_ms: 68,
    },
    null,
    2
  );

  const runWebhookTest = async () => {
    setTesting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/health/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Token": profile.webhook_token,
        },
        body: samplePayload,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "O teste do webhook falhou.");
        return;
      }
      if (data.metrics) {
        await onSaveHealth(data.metrics as HealthDailyMetrics);
      }
      await onRefresh();
      setFeedback(
        "Sincronização de teste recebida (+420 kcal ativas, 8 650 passos, 7h24 sono)."
      );
    } catch {
      setError("Erro de rede ao testar o endpoint de sincronização.");
    } finally {
      setTesting(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setFeedback(null);

    try {
      const text = await file.text();
      const parsed = parseZeppCsv(text);
      if (parsed.length === 0) {
        setError(
          "Não foram encontradas linhas válidas neste CSV. Usa um ficheiro ACTIVITY_*.csv ou SLEEP_*.csv exportado pela app Zepp."
        );
        return;
      }
      const count = await onImportBulkHealth(parsed);
      await onRefresh();
      setFeedback(
        `Importados ${count} dia(s) de histórico a partir do CSV da Zepp.`
      );
    } catch {
      setError("Não foi possível ler o ficheiro CSV.");
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const sleepMins = manualSleepHrs.trim()
      ? Math.round(Number(manualSleepHrs.replace(",", ".")) * 60)
      : null;

    await onSaveHealth({
      metric_date: selectedDate,
      active_calories: Math.max(0, Math.round(Number(manualActive) || 0)),
      basal_calories: health?.basal_calories ?? 0,
      steps: Math.max(0, Math.round(Number(manualSteps) || 0)),
      sleep_minutes: sleepMins && sleepMins > 0 ? sleepMins : null,
      resting_hr: manualRhr.trim() ? Math.round(Number(manualRhr)) : null,
      hrv_ms: health?.hrv_ms ?? null,
      workouts: health?.workouts ?? [],
      source: "manual",
      synced_at: new Date().toISOString(),
    });
    setFeedback("Métricas do dia atualizadas.");
  };

  return (
    <div className="space-y-4">
      {/* Resumo atual da pulseira */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Amazfit Helio Strap · {selectedDate}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {health
                ? `Última atualização via ${
                    health.source === "apple_health_shortcut"
                      ? "Atalho Apple Health"
                      : health.source === "health_auto_export"
                        ? "Health Auto Export"
                        : health.source === "zepp_csv"
                          ? "CSV Zepp"
                          : "registo manual"
                  }`
                : "Sem dados sincronizados para este dia"}
            </p>
          </div>
          <button
            type="button"
            disabled={testing}
            onClick={() => void runWebhookTest()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-vital-soft)] px-3 py-2 text-xs font-bold text-[var(--accent-vital)] hover:bg-emerald-200/70 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Simular sync
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Flame className="h-3.5 w-3.5 text-[var(--accent-burn)]" aria-hidden="true" />
              Calorias ativas
            </span>
            <p className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">
              {health?.active_calories ?? 0}
              <span className="ml-1 text-xs font-medium text-[var(--ink-muted)]">
                kcal
              </span>
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Footprints className="h-3.5 w-3.5 text-[var(--accent-vital)]" aria-hidden="true" />
              Passos
            </span>
            <p className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">
              {(health?.steps ?? 0).toLocaleString("pt-PT")}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Moon className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
              Sono
            </span>
            <p className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">
              {formatSleepMinutes(health?.sleep_minutes)}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Heart className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
              FC / HRV
            </span>
            <p className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">
              {health?.resting_hr ? `${health.resting_hr}` : "—"}
              {health?.hrv_ms ? (
                <span className="ml-1 text-xs font-medium text-[var(--ink-muted)]">
                  · {health.hrv_ms}ms
                </span>
              ) : null}
            </p>
          </div>
        </div>

        {feedback && (
          <div className="mt-3 rounded-xl bg-[var(--accent-vital-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--accent-vital)]">
            {feedback}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-[var(--error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--error-ink)]"
          >
            {error}
          </div>
        )}
      </section>

      {/* Guia de ligação iPhone: Zepp -> Apple Health -> Atalhos iOS */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            Sincronização automática no iPhone
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
          Como a Zepp não tem API pública, a ponte mais fiável e gratuita no iPhone é{" "}
          <strong className="text-[var(--ink-primary)]">
            Amazfit Helio Strap → App Zepp → Apple Health → Atalhos iOS
          </strong>{" "}
          (ou a app <em>Health Auto Export</em>).
          {mode === "local" && (
            <>
              {" "}
              Em modo local podes testar já aqui; para receber do iPhone em qualquer lugar, publica no Vercel com o Supabase ligado.
            </>
          )}
        </p>

        {/* Credenciais do endpoint */}
        <div className="mt-4 space-y-2.5">
          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                URL de destino (POST)
              </span>
              <button
                type="button"
                onClick={() => void copyText("url", webhookUrl)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] border border-[var(--border-hairline)]"
              >
                {copiedField === "url" ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-vital)]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copiar
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 break-all text-xs font-medium text-[var(--ink-primary)]">
              {webhookUrl}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Cabeçalho X-Webhook-Token
              </span>
              <button
                type="button"
                onClick={() => void copyText("token", profile.webhook_token)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] border border-[var(--border-hairline)]"
              >
                {copiedField === "token" ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-vital)]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copiar
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 break-all text-xs font-medium text-[var(--ink-primary)]">
              {profile.webhook_token}
            </p>
          </div>
        </div>

        {/* Passos claros e reais */}
        <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--ink-primary)]">
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold text-white">
              1
            </span>
            <span>
              Na app <strong>Zepp</strong>: abre <em>Perfil → Adicionar contas → Apple Saúde</em> e ativa a escrita de Energia Ativa, Passos, Sono e Frequência Cardíaca.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold text-white">
              2
            </span>
            <span>
              Na app <strong>Atalhos (Shortcuts)</strong> do iPhone: cria um atalho com ações <em>Encontrar amostras de Saúde</em> (Energia Ativa, Passos, Sono de hoje) e envia-as via <em>Obter conteúdo de URL</em> (método <strong>POST</strong>, corpo JSON) para o URL acima com o cabeçalho <code>X-Webhook-Token</code>.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold text-white">
              3
            </span>
            <span>
              No separador <strong>Automação</strong> dos Atalhos, agenda esse atalho para correr automaticamente (ex: às 13h, 19h e 22h, com &ldquo;Executar imediatamente&rdquo;). Também aceita payloads diretos da app <em>Health Auto Export</em>.
            </span>
          </li>
        </ol>

        <details className="mt-3 rounded-2xl bg-[var(--bg-canvas)] p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
            Ver exemplo do JSON aceite pelo endpoint
          </summary>
          <pre className="mt-2 overflow-x-auto text-[11px] leading-relaxed text-[var(--ink-muted)]">
            {samplePayload}
          </pre>
        </details>
      </section>

      {/* Alternativas: Importação CSV Zepp + edição manual */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              Importar CSV exportado da Zepp
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Perfil → Definições → Privacidade → Exportar Dados (ACTIVITY_*.csv)
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={handleCsvUpload}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            Carregar CSV
          </button>
        </div>

        <form
          onSubmit={handleManualSave}
          className="space-y-3 border-t border-[var(--border-hairline)] pt-4"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
            <Activity className="h-3.5 w-3.5 text-[var(--accent-burn)]" aria-hidden="true" />
            Ajustar manualmente métricas de {selectedDate}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label
                htmlFor="helio-active-kcal"
                className="block text-xs text-[var(--ink-muted)]"
              >
                Ativas (kcal)
              </label>
              <input
                id="helio-active-kcal"
                type="number"
                min={0}
                max={6000}
                value={manualActive}
                onChange={(e) => setManualActive(e.target.value)}
                className="joule-input mt-1 tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="helio-steps"
                className="block text-xs text-[var(--ink-muted)]"
              >
                Passos
              </label>
              <input
                id="helio-steps"
                type="number"
                min={0}
                max={100000}
                value={manualSteps}
                onChange={(e) => setManualSteps(e.target.value)}
                className="joule-input mt-1 tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="helio-sleep"
                className="block text-xs text-[var(--ink-muted)]"
              >
                Sono (horas)
              </label>
              <input
                id="helio-sleep"
                type="number"
                min={0}
                max={20}
                step={0.1}
                value={manualSleepHrs}
                onChange={(e) => setManualSleepHrs(e.target.value)}
                placeholder="7.5"
                className="joule-input mt-1 tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="helio-rhr"
                className="block text-xs text-[var(--ink-muted)]"
              >
                FC rep. (bpm)
              </label>
              <input
                id="helio-rhr"
                type="number"
                min={30}
                max={140}
                value={manualRhr}
                onChange={(e) => setManualRhr(e.target.value)}
                placeholder="55"
                className="joule-input mt-1 tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1e3328]"
          >
            Guardar métricas do dia
          </button>
        </form>
      </section>
    </div>
  );
}
