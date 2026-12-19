// Context-aware inline completion. Deterministic, prefix based – no model involved.
import { POPULAR_IDS, STATIONS, STATION_BY_ID, stationTypeLabel, type Station } from '../data/stations';
import { formatKm, type NearbyStation } from './geo';
import { getLang, L } from '../i18n/lang';
import type { StationRole } from './types';

export interface Completion {
  key: string;
  kind: 'station' | 'word';
  /** Full text that replaces the typed fragment. */
  text: string;
  meta?: string;
  station?: Station;
  /** Suggested because it is close to the user's position. */
  nearby?: boolean;
}

export interface CompletionResult {
  fragment: string;
  items: Completion[];
  /** Role implied by the word before the fragment ("von" → start). */
  context?: StationRole;
}

export interface CompletionOptions {
  /** Station ids already used in the text. */
  exclude?: ReadonlySet<string>;
  /** Stations near the user, offered first for the start. */
  nearby?: NearbyStation[];
}

const WORDS_DE = [
  'ankommen', 'abfahren', 'abreisen', 'losfahren', 'aufbrechen', 'spätestens', 'Ankunft', 'Ankunftszeit',
  'Abfahrt', 'Abfahrtszeit', 'Abreise', 'Abreisezeit',
  'heute', 'morgen', 'übermorgen', 'nächsten', 'kommenden', 'Wochenende',
  'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag',
  'Januar', 'Februar', 'März', 'April', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
  'Personen', 'Erwachsene', 'Umstieg', 'umsteigen', 'Klasse', 'Direktverbindung',
  'Fernverkehr', 'Nahverkehr', 'Deutschlandticket', 'BahnCard', 'Vorteilscard', 'Halbtax', 'Generalabonnement', 'nachmittags', 'vormittags', 'abends', 'morgens',
  'möchte', 'zurück',
];

const WORDS_EN = [
  'arrive', 'arriving', 'arrival', 'depart', 'departing', 'departure', 'leaving', 'latest',
  'today', 'tomorrow', 'weekend', 'next',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'January', 'February', 'March', 'April', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
  'adults', 'children', 'people', 'seniors', 'travellers', 'transfers', 'changes', 'connections', 'class', 'direct',
  'long-distance', 'regional', 'Deutschlandticket', 'BahnCard', 'Vorteilscard', 'Halbtax', 'morning', 'afternoon', 'evening',
];

const CONTEXT_DE: Record<string, StationRole> = {
  von: 'start', vom: 'start', ab: 'start', aus: 'start',
  nach: 'ziel', bis: 'ziel', zum: 'ziel', zur: 'ziel', richtung: 'ziel',
  über: 'via', via: 'via',
};
const CONTEXT_EN: Record<string, StationRole> = {
  from: 'start', leaving: 'start', departing: 'start',
  to: 'ziel', towards: 'ziel', toward: 'ziel', for: 'ziel', into: 'ziel',
  via: 'via', through: 'via',
};

const NO_COMPLETION_DE = new Set(['nach', 'morgen', 'abend', 'mittag', 'ohne', 'klasse', 'abfahrt', 'ankunft']);
const NO_COMPLETION_EN = new Set(['the', 'and', 'with', 'from', 'for', 'next', 'class', 'arrive', 'morning']);

/** The vocabulary of the language being typed. */
const vocab = () =>
  getLang() === 'en'
    ? { words: WORDS_EN, context: CONTEXT_EN, noCompletion: NO_COMPLETION_EN }
    : { words: WORDS_DE, context: CONTEXT_DE, noCompletion: NO_COMPLETION_DE };
const RANK = { hbf: 0, station: 1, city: 2 };

const lower = (s: string) => s.toLocaleLowerCase('de');

const asCompletion = (s: Station, meta = stationTypeLabel(s), nearby = false): Completion => ({
  key: s.id,
  kind: 'station',
  text: s.name,
  meta,
  station: s,
  nearby,
});

function stationCandidates(fragment: string): Completion[] {
  const f = lower(fragment);
  const nameHit = (s: Station) => lower(s.name).startsWith(f);
  // Also later words of a name: "Kohlg" → "Bad Kohlgrub Kurhaus". Ranked after real prefix hits.
  const wordHit = (s: Station) => f.length >= 3 && lower(s.name).split(/[\s\-/(]+/).some((w) => w.startsWith(f));
  const prefixHit = (s: Station) => nameHit(s) || (s.aliases ?? []).some((a) => lower(a).startsWith(f));
  let found = STATIONS.filter((s) => prefixHit(s) || wordHit(s));
  // With one or two letters many places match: show one main station per city
  // and rank frequent destinations first ("B" → Berlin before Basel).
  const short = f.length < 3;
  if (short) {
    const seen = new Set<string>();
    found = found
      .filter((s) => s.type !== 'city')
      .sort((a, b) => RANK[a.type] - RANK[b.type])
      .filter((s) => !seen.has(s.city) && !!seen.add(s.city));
  }
  const popularity = (s: Station) => {
    const i = POPULAR_IDS.indexOf(s.id);
    return i < 0 ? POPULAR_IDS.length : i;
  };
  return found
    .sort(
      (a, b) =>
        Number(!prefixHit(a)) - Number(!prefixHit(b)) ||
        (short ? popularity(a) - popularity(b) : 0) ||
        Number(!!a.minor) - Number(!!b.minor) || // large cities first
        (a.city === b.city ? RANK[a.type] - RANK[b.type] : a.city.localeCompare(b.city, 'de')),
    )
    .slice(0, 6)
    .map((s) => asCompletion(s));
}

/**
 * @param before text of the current text node before the caret
 * @param after  text after the caret (completion only at word end)
 */
export function complete(before: string, after: string, opts: CompletionOptions = {}): CompletionResult | null {
  if (/^[\p{L}\p{N}]/u.test(after)) return null;
  const { words: WORDS, context: CONTEXT_WORDS, noCompletion: NO_WORD_COMPLETION } = vocab();
  const exclude = opts.exclude ?? new Set<string>();
  const keep = (c: Completion) => !c.station || !exclude.has(c.station.id);

  // Right after "von " / "nach ": suggest before anything is typed.
  // Start → nearest stations to the user; destination → popular destinations.
  const ctxOnly = before.match(/(?:^|[^\p{L}])([\p{L}]+)\s$/u)?.[1];
  const ctx = ctxOnly ? CONTEXT_WORDS[lower(ctxOnly)] : undefined;
  if (ctx) {
    const near = ctx === 'start' ? (opts.nearby ?? []).map((n) => asCompletion(n.station, `${formatKm(n.km)} · ${L('in deiner Nähe', 'near you')}`, true)) : [];
    const popular = POPULAR_IDS.map((id) => STATION_BY_ID.get(id)).filter((s): s is Station => !!s).map((s) => asCompletion(s));
    const items = [...near, ...popular.filter((p) => !near.some((n) => n.key === p.key))].filter(keep).slice(0, 5);
    return items.length ? { fragment: '', items, context: ctx } : null;
  }

  // Try multi-word fragments first so "München O" can complete to "München Ost".
  for (const words of [3, 2, 1]) {
    const m = before.match(new RegExp(`(?:^|\\s)((?:[^\\s]+\\s){${words - 1}}[^\\s]+)$`, 'u'));
    if (!m) continue;
    const fragment = m[1];
    if (!/\p{L}/u.test(fragment)) continue;
    const prefix = before.slice(0, before.length - fragment.length);
    const prev = prefix.match(/([\p{L}]+)\s+$/u)?.[1];
    const context = prev ? CONTEXT_WORDS[lower(prev)] : undefined;

    // After "von/nach/…" one letter is enough; without context, only capitalised words of 3+ letters
    // are treated as places, so "Ich" or "Am" at the start of a sentence do not open a station list.
    const firstWord = fragment.split(/\s/)[0];
    const looksLikePlace = context ? fragment.length >= 1 : fragment.length >= 3 && firstWord[0] !== lower(firstWord[0]);
    if (!looksLikePlace) {
      if (words === 1) break;
      continue;
    }
    const items = stationCandidates(fragment)
      .filter(keep)
      .filter((c) => !(lower(c.text) === lower(fragment) && words > 1 && c.station?.type === 'city'));
    if (items.length) return { fragment, items, context };
  }

  // Single word completion for vocabulary.
  const word = before.match(/(?:^|[^\p{L}])([\p{L}]{3,})$/u)?.[1];
  if (!word || NO_WORD_COMPLETION.has(lower(word))) return null;
  const hit = WORDS.find((w) => lower(w).startsWith(lower(word)) && w.length > word.length);
  if (!hit) return null;
  const text = word + hit.slice(word.length);
  return { fragment: word, items: [{ key: `w-${hit}`, kind: 'word', text }] };
}

/** Remaining characters to show as ghost text, if the completion extends the fragment literally. */
export function ghostSuffix(fragment: string, completion: Completion | undefined): string {
  if (!completion) return '';
  if (!lower(completion.text).startsWith(lower(fragment))) return '';
  return completion.text.slice(fragment.length);
}
