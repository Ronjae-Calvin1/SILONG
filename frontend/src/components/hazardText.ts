// "Last reported 10 min ago (3:42 PM) · 3 reports". Times are shown in Philippine time.
const MANILA: Intl.DateTimeFormatOptions = { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" };

export function manilaTime(iso: string, now: number): string {
  const d = new Date(iso);
  const day = (t: Date) => t.toLocaleDateString("en-PH", { timeZone: "Asia/Manila" });
  if (day(d) === day(new Date(now))) return d.toLocaleTimeString("en-PH", MANILA);
  return d.toLocaleString("en-PH", { ...MANILA, month: "short", day: "numeric" });
}

export function agoShort(iso: string, now: number): string {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

export function lastReportedText(iso: string, count: number, now: number): string {
  return `Last reported ${agoShort(iso, now)} (${manilaTime(iso, now)}) · ${count} ${count === 1 ? "report" : "reports"}`;
}
