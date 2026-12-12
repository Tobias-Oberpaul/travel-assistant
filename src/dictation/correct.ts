// Speech recognition misspells place names ("Weihlheim"). After a direction word, an unknown
// word (or up to three) is replaced by the closest station spelling if it is close enough.
import { STATION_SPELLINGS } from '../data/stations';

const known = new Set(STATION_SPELLINGS.map((s) => s.text.toLowerCase()));
const byFirst = new Map<string, string[]>();
for (const s of STATION_SPELLINGS) {
  const k = s.text[0].toLowerCase();
  byFirst.set(k, [...(byFirst.get(k) ?? []), s.text]);
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** Allowed edits: none for short words, 1 from 5 letters, 2 from 9 letters. */
const tolerance = (len: number) => (len >= 9 ? 2 : len >= 5 ? 1 : 0);

/** Ordinary words after "nach/von" that must not become stations ("nach Hause" ≠ "Hausen"). */
const KEEP = new Set([
  'hause', 'haus', 'arbeit', 'schule', 'oben', 'unten', 'links', 'rechts', 'vorne', 'hinten', 'draußen',
  'mir', 'dir', 'uns', 'euch', 'ihnen', 'meiner', 'meinem', 'meinen', 'deiner', 'unserer', 'der', 'dem', 'den', 'die', 'das',
  'einem', 'einer', 'einen', 'mittag', 'morgen', 'heute', 'abend', 'feierabend', 'urlaub', 'ostern', 'weihnachten', 'neujahr',
  'möglichkeit', 'wunsch', 'bedarf', 'plan', 'hotel', 'oma', 'opa', 'mama', 'papa', 'freunden', 'familie',
]);

function closest(phrase: string): string | null {
  const p = phrase.toLowerCase();
  if (known.has(p) || KEEP.has(p.split(' ')[0])) return null;
  const max = tolerance(p.length);
  if (!max) return null;
  let best: string | null = null;
  let bestD = max + 1;
  for (const cand of byFirst.get(p[0]) ?? []) {
    if (Math.abs(cand.length - p.length) > max) continue;
    const d = distance(p, cand.toLowerCase());
    if (d < bestD) {
      bestD = d;
      best = cand;
    }
  }
  return best;
}

const DIRECTION = /(?<![\p{L}])(von|vom|nach|ab|aus|bis|über|via|richtung)\s+/giu;

export function correctStations(text: string): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(DIRECTION)) {
    const start = m.index! + m[0].length;
    if (start < last) continue;
    const rest = text.slice(start);
    const words = rest.match(/^[\p{L}][\p{L}\-()]*(?:\s[\p{L}][\p{L}\-()]*){0,2}/u)?.[0];
    if (!words) continue;
    const parts = words.split(' ');
    // Longest phrase first: "Bad Kohlgrup" → "Bad Kohlgrub".
    for (let n = parts.length; n >= 1; n--) {
      const phrase = parts.slice(0, n).join(' ');
      if (known.has(phrase.toLowerCase())) break;
      const fix = closest(phrase);
      if (fix) {
        out += text.slice(last, start) + fix;
        last = start + phrase.length;
        break;
      }
    }
  }
  return out + text.slice(last);
}
