import type { HealthDailyMetrics } from "@/types/nutrition";

/**
 * Faz parsing de ficheiros CSV exportados pela app Zepp
 * (ex: ACTIVITY_*.csv ou SLEEP_*.csv) para métricas diárias.
 */
export function parseZeppCsv(csvText: string): HealthDailyMetrics[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = lines[0]
    .split(",")
    .map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ""));

  const colIndex = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const dateIdx = colIndex(["date", "day", "data"]);
  const stepsIdx = colIndex(["steps", "passos"]);
  const calIdx = colIndex(["calories", "cal", "burn", "calorias"]);
  const deepIdx = colIndex(["deepsleeptime", "deep_sleep"]);
  const shallowIdx = colIndex(["shallowsleeptime", "light_sleep"]);
  const remIdx = colIndex(["remsleeptime", "rem"]);
  const totalSleepIdx = colIndex(["sleep", "totalsleep"]);
  const rhrIdx = colIndex(["resting", "rhr", "heartrate"]);

  if (dateIdx === -1) return [];

  const results: HealthDailyMetrics[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const rawDate = cols[dateIdx];
    if (!rawDate) continue;

    // Normaliza YYYY-MM-DD ou YYYY/MM/DD
    const dateMatch = rawDate.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!dateMatch) continue;
    const metricDate = `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`;

    const num = (idx: number) => {
      if (idx === -1 || !cols[idx]) return 0;
      const v = Number(cols[idx]);
      return Number.isFinite(v) ? Math.round(v) : 0;
    };

    const steps = num(stepsIdx);
    const activeCalories = num(calIdx);

    let sleepMinutes: number | null = null;
    if (deepIdx !== -1 || shallowIdx !== -1) {
      const total = num(deepIdx) + num(shallowIdx) + num(remIdx);
      if (total > 0) sleepMinutes = total;
    } else if (totalSleepIdx !== -1) {
      const s = num(totalSleepIdx);
      if (s > 0) sleepMinutes = s;
    }

    const rhr = rhrIdx !== -1 ? num(rhrIdx) : 0;

    results.push({
      metric_date: metricDate,
      active_calories: activeCalories,
      basal_calories: 0,
      steps,
      sleep_minutes: sleepMinutes,
      resting_hr: rhr > 25 ? rhr : null,
      hrv_ms: null,
      workouts: [],
      source: "zepp_csv",
      synced_at: nowIso,
    });
  }

  return results;
}
