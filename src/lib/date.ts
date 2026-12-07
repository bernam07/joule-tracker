export function formatLocalDateIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return formatLocalDateIso(dt);
}

export function formatReadablePtDate(
  isoDate: string,
  todayIso?: string
): string {
  if (!isoDate) return "Hoje";
  const today = todayIso || "";
  const yesterday = today ? shiftIsoDate(today, -1) : "";

  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);

  const short = new Intl.DateTimeFormat("pt-PT", {
    day: "numeric",
    month: "short",
  }).format(dt);

  if (today && isoDate === today) return `Hoje, ${short}`;
  if (yesterday && isoDate === yesterday) return `Ontem, ${short}`;

  return new Intl.DateTimeFormat("pt-PT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function formatSleepMinutes(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}
