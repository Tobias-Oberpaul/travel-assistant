export const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

export function today(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function toIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "Sa, 12.12." */
export function formatShort(iso: string): string {
  const d = fromIso(iso);
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
}

/** "Samstag, 12.12.2026" */
export function formatLong(iso: string): string {
  const d = fromIso(iso);
  return `${WEEKDAYS[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function relativeLabel(iso: string): string | undefined {
  const diff = Math.round((fromIso(iso).getTime() - today().getTime()) / 86_400_000);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Morgen';
  if (diff === 2) return 'Übermorgen';
  return undefined;
}

/** Builds a date for day/month; dates already past this year roll over to next year. */
export function dayMonthToIso(day: number, month: number, year?: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const base = today();
  let y = year ?? base.getFullYear();
  if (y < 100) y += 2000;
  const d = new Date(y, month - 1, day);
  if (d.getMonth() !== month - 1) return null; // e.g. 31.02.
  if (year === undefined && d < base) d.setFullYear(y + 1);
  return toIso(d);
}

/** Next occurrence of a weekday. "nächsten"/"kommenden" never returns today. */
export function nextWeekday(weekday: number, allowToday: boolean): string {
  const base = today();
  let diff = (weekday - base.getDay() + 7) % 7;
  if (diff === 0 && !allowToday) diff = 7;
  return toIso(addDays(base, diff));
}

export function monthIndex(name: string): number {
  const n = name.toLowerCase().replace('ä', 'a');
  return MONTHS.findIndex((m) => m.toLowerCase().replace('ä', 'a').startsWith(n.slice(0, 3)));
}

export function weekdayIndex(name: string): number {
  const n = name.toLowerCase();
  return WEEKDAYS.findIndex((w) => w.toLowerCase() === n || WEEKDAYS_SHORT[WEEKDAYS.indexOf(w)].toLowerCase() === n);
}

/** Loose parser used by the date picker search ("24.12", "fr", "morgen", "3. januar"). */
export function parseDateQuery(query: string): string | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  if (q === 'heute') return toIso(today());
  if (q === 'morgen') return toIso(addDays(today(), 1));
  if (q === 'übermorgen' || q === 'uebermorgen') return toIso(addDays(today(), 2));
  let m = q.match(/^(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?$/);
  if (m) return dayMonthToIso(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
  m = q.match(/^(\d{1,2})\.?\s*([a-zä]{3,})$/);
  if (m) {
    const mi = monthIndex(m[2]);
    if (mi >= 0) return dayMonthToIso(Number(m[1]), mi + 1);
  }
  const wd = WEEKDAYS.findIndex((w) => q.length >= 2 && w.toLowerCase().startsWith(q));
  if (wd >= 0) return nextWeekday(wd, false);
  return null;
}
