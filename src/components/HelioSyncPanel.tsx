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
  const [repairingToken, setRepairingToken] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isPlaceholderToken =
    mode === "supabase" && profile.webhook_token === "joule-local-dev-token";

  const repairPersonalToken = async () => {
    setRepairingToken(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/profile", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not generate personal webhook token.");
        return;
      }
      await onRefresh();
      setFeedback("Personal cloud webhook token generated! Copy the new Quick Shortcut URL below.");
    } catch {
      setError("Network error while generating your personal token.");
    } finally {
      setRepairingToken(false);
    }
  };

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

  const quickShortcutUrl = useMemo(() => {
    return `${webhookUrl}?token=${encodeURIComponent(profile.webhook_token)}`;
  }, [webhookUrl, profile.webhook_token]);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setError("Could not copy to clipboard.");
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
        setError(data.error || "Webhook test failed.");
        return;
      }
      if (data.metrics) {
        await onSaveHealth(data.metrics as HealthDailyMetrics);
      }
      await onRefresh();
      setFeedback(
        "Test sync received (+420 active kcal, 8,650 steps, 7h 24m sleep)."
      );
    } catch {
      setError("Network error while testing the sync endpoint.");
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
          "No valid rows found in this CSV. Upload an ACTIVITY_*.csv or SLEEP_*.csv exported from the Zepp app."
        );
        return;
      }
      const count = await onImportBulkHealth(parsed);
      await onRefresh();
      setFeedback(`Imported ${count} day(s) of history from Zepp CSV.`);
    } catch {
      setError("Could not read the CSV file.");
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
    setFeedback("Daily metrics updated.");
  };

  return (
    <div className="space-y-4">
      {/* Current strap summary */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Amazfit Helio Strap · {selectedDate}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {health
                ? `Last updated via ${
                    health.source === "apple_health_shortcut"
                      ? "Apple Health Shortcut"
                      : health.source === "health_auto_export"
                        ? "Health Auto Export"
                        : health.source === "zepp_csv"
                          ? "Zepp CSV"
                          : "manual entry"
                  }`
                : "No synced data for this date yet"}
            </p>
          </div>
          <button
            type="button"
            disabled={testing}
            onClick={() => void runWebhookTest()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-vital-soft)] px-3 py-2 text-xs font-bold text-[var(--accent-vital)] hover:bg-emerald-500/25 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Test sync
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Flame className="h-3.5 w-3.5 text-[var(--accent-burn)]" aria-hidden="true" />
              Active kcal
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
              Steps
            </span>
            <p className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">
              {(health?.steps ?? 0).toLocaleString("en-US")}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Moon className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
              Sleep
            </span>
            <p className="mt-1 text-xl font-extrabold text-[var(--ink-primary)]">
              {formatSleepMinutes(health?.sleep_minutes)}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              RHR / HRV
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
            className="mt-3 rounded-xl border border-[var(--error-border)] bg-[var(--error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--error-ink)]"
          >
            {error}
          </div>
        )}
      </section>

      {/* iPhone sync guide: Zepp -> Apple Health -> iOS Shortcuts */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[var(--accent-vital)]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            Automatic iPhone sync
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
          Zepp does not expose a public REST API, so the cleanest free bridge on iPhone is{" "}
          <strong className="text-[var(--ink-primary)]">
            Amazfit Helio Strap → Zepp App → Apple Health → iOS Shortcuts
          </strong>{" "}
          (or the <em>Health Auto Export</em> app).
          {mode === "local" && (
            <>
              {" "}
              Sign in under Settings with Supabase connected to generate your cloud webhook token.
            </>
          )}
        </p>

        {/* Webhook credentials */}
        <div className="mt-4 space-y-2.5">
          {isPlaceholderToken && (
            <div className="rounded-2xl border border-orange-500/35 bg-[var(--accent-burn-soft)] p-3.5 text-xs text-[var(--ink-primary)]">
              <p className="font-bold text-[var(--accent-burn)]">
                Personal token not initialized yet
              </p>
              <p className="mt-1 text-[var(--ink-muted)]">
                Your profile is still showing the local dev placeholder token. Tap below to generate your real Supabase webhook token, then copy the updated URL into your iPhone Shortcut.
              </p>
              <button
                type="button"
                disabled={repairingToken}
                onClick={() => void repairPersonalToken()}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-burn)] px-3.5 py-2 text-xs font-bold text-[#1A0A00] hover:bg-orange-300 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${repairingToken ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {repairingToken ? "Generating..." : "Generate personal token"}
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--accent-vital)]">
                Quick Shortcut URL (includes token · no headers needed)
              </span>
              <button
                type="button"
                onClick={() => void copyText("quick", quickShortcutUrl)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                {copiedField === "quick" ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-vital)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 break-all text-xs font-medium text-[var(--ink-primary)]">
              {quickShortcutUrl}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Webhook URL (POST)
              </span>
              <button
                type="button"
                onClick={() => void copyText("url", webhookUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                {copiedField === "url" ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-vital)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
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
                Header: X-Webhook-Token
              </span>
              <button
                type="button"
                onClick={() => void copyText("token", profile.webhook_token)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                {copiedField === "token" ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-vital)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 break-all text-xs font-medium text-[var(--ink-primary)]">
              {profile.webhook_token}
            </p>
          </div>
        </div>

        {/* Setup steps */}
        <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--ink-primary)]">
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold text-[var(--bg-canvas)]">
              1
            </span>
            <span>
              In the <strong>Zepp</strong> app: go to <em>Profile → Third-Party Account Linking (or Add accounts) → Apple Health</em> and tap Connect. If iOS only shows Read permissions, disconnect and reconnect from inside Zepp (or reinstall Zepp once) so iOS triggers the full Write prompt, then tap <strong>Turn On All</strong>.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold text-[var(--bg-canvas)]">
              2
            </span>
            <span>
              In Apple <strong>Shortcuts</strong>: create a shortcut using <em>Find Health Samples</em> (today&apos;s Active Energy, Steps, Sleep) and send them with <em>Get Contents of URL</em> (<strong>POST</strong>, JSON body) to the URL above with header <code>X-Webhook-Token</code>.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold text-[var(--bg-canvas)]">
              3
            </span>
            <span>
              In the <strong>Automation</strong> tab, schedule that shortcut to run automatically (e.g. 1 PM, 7 PM, and 10 PM with &ldquo;Run Immediately&rdquo;). Payloads from <em>Health Auto Export</em> are also supported natively.
            </span>
          </li>
        </ol>

        <details className="mt-3 rounded-2xl bg-[var(--bg-canvas)] p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
            View accepted JSON payload example
          </summary>
          <pre className="mt-2 overflow-x-auto text-[11px] leading-relaxed text-[var(--ink-muted)]">
            {samplePayload}
          </pre>
        </details>
      </section>

      {/* Zepp CSV import + manual override */}
      <section className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              Import Zepp CSV export
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Profile → Settings → Privacy → Export Data (ACTIVITY_*.csv)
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
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            Upload CSV
          </button>
        </div>

        <form
          onSubmit={handleManualSave}
          className="space-y-3 border-t border-[var(--border-hairline)] pt-4"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
            <Activity className="h-3.5 w-3.5 text-[var(--accent-burn)]" aria-hidden="true" />
            Manually edit metrics for {selectedDate}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label
                htmlFor="helio-active-kcal"
                className="block text-xs text-[var(--ink-muted)]"
              >
                Active (kcal)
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
                Steps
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
                Sleep (hrs)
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
                RHR (bpm)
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
            className="rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-[var(--bg-canvas)] hover:bg-white"
          >
            Save daily metrics
          </button>
        </form>
      </section>
    </div>
  );
}
