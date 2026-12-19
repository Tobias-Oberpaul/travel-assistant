import { L } from '../i18n/lang';
export const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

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

/** "Sa, 12.12." / "Sat, 12 Dec" */
export function formatShort(iso: string): string {
  const d = fromIso(iso);
  return L(
    `${WEEKDAYS_SHORT[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`,
    `${WEEKDAYS_EN[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS_EN[d.getMonth()].slice(0, 3)}`,
  );
}

/** The date without the weekday, as said in a sentence: "12.12." / "12 Dec". */
export function formatDay(iso: string): string {
  const d = fromIso(iso);
  return L(`${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`, `${d.getDate()} ${MONTHS_EN[d.getMonth()].slice(0, 3)}`);
}

/** "Samstag, 12.12.2026" / "Saturday, 12 December 2026" */
export function formatLong(iso: string): string {
  const d = fromIso(iso);
  return L(
    `${WEEKDAYS[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`,
    `${WEEKDAYS_EN[d.getDay()]}, ${d.getDate()} ${MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`,
  );
}

export function relativeLabel(iso: string): string | undefined {
  const diff = Math.round((fromIso(iso).getTime() - today().getTime()) / 86_400_000);
  if (diff === 0) return L('Heute', 'Today');
  if (diff === 1) return L('Morgen', 'Tomorrow');
  if (diff === 2) return L('Übermorgen', 'Day after tomorrow');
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
  if (q === 'heute' || q === 'today') return toIso(today());
  if (q === 'morgen' || q === 'tomorrow') return toIso(addDays(today(), 1));
  if (q === 'übermorgen' || q === 'uebermorgen' || q === 'day after tomorrow') return toIso(addDays(today(), 2));
  const slash = q.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (slash) return dayMonthToIso(Number(slash[1]), Number(slash[2]), slash[3] ? Number(slash[3]) : undefined);
  const en = q.match(/^(?:(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})|([a-z]{3,})\s+(\d{1,2})(?:st|nd|rd|th)?)$/);
  if (en) {
    const mi = MONTHS_EN.findIndex((m) => m.toLowerCase().startsWith((en[2] ?? en[3]).slice(0, 3)));
    if (mi >= 0) return dayMonthToIso(Number(en[1] ?? en[4]), mi + 1);
  }
  const wdEn = WEEKDAYS_EN.findIndex((w) => q.length >= 2 && w.toLowerCase().startsWith(q));
  if (wdEn >= 0 && !/^(mo|so|sa|fr|di|mi|do)$/.test(q)) return nextWeekday(wdEn, false);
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
