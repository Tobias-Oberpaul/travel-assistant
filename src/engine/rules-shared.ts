// Shared building blocks of the recognition rules of every language (rules-de.ts, rules-en.ts).
import { STATION_SPELLINGS } from '../data/stations';
import type { PlatformId } from './platforms';
import type { EntityValue } from './types';

/** Word boundaries that understand umlauts (\b is ASCII only). */
export const B = '(?<![\\p{L}\\p{N}])';
export const E = '(?![\\p{L}\\p{N}])';

export const r = (source: string) => new RegExp(`${B}(?:${source})${E}`, 'giu');

export interface RawMatch {
  start: number;
  end: number;
  value: EntityValue;
  /**
   * Returns true when the text typed after the match (up to the caret) could still
   * turn it into a longer match, e.g. "Berlin S" → "Berlin Südkreuz", "um 15 U" → "15 Uhr".
   */
  extendable?: (pending: string) => boolean;
}


export interface Rule {
  regex: RegExp;
  /** Custom matcher used instead of `regex`. */
  scan?: (text: string) => RegExpExecArray[];
  toValue: (m: RegExpExecArray) => EntityValue | null;
  extendable?: (m: RegExpExecArray, pending: string) => boolean;
}


// ~13 000 spellings: a lookup table instead of one huge regex. `scanStations` tries the longest
// spelling at every word start; `SORTED_SPELLINGS` answers "could this still become a station?".
export const stationLookup = new Map(STATION_SPELLINGS.map((s) => [s.text.toLowerCase(), s.station]));
const SPELLING_LENGTHS = [...new Set(STATION_SPELLINGS.map((s) => s.text.length))].sort((a, b) => b - a);
const SORTED_SPELLINGS = STATION_SPELLINGS.map((s) => s.text.toLowerCase()).sort();

export function hasLongerSpelling(typed: string): boolean {
  let lo = 0;
  let hi = SORTED_SPELLINGS.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (SORTED_SPELLINGS[mid] < typed) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < SORTED_SPELLINGS.length && SORTED_SPELLINGS[i].startsWith(typed); i++) {
    if (SORTED_SPELLINGS[i].length > typed.length) return true;
  }
  return false;
}

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Station matches shaped like regex results, so they share `toValue`/`extendable` with the rules. */
export function scanStations(text: string): RegExpExecArray[] {
  const out: RegExpExecArray[] = [];
  const lower = text.toLowerCase();
  for (let i = 0; i < text.length; i++) {
    if (!isWordChar(text[i]) || isWordChar(text[i - 1])) continue;
    for (const len of SPELLING_LENGTHS) {
      if (i + len > text.length || isWordChar(text[i + len])) continue;
      if (!stationLookup.has(lower.slice(i, i + len))) continue;
      const sub = text.slice(i, i + len);
      out.push(Object.assign([sub, sub], { index: i, input: text }) as unknown as RegExpExecArray);
      break;
    }
  }
  return out;
}

/**
 * The station rule (matched by `scanStations`, the regex is never executed). Lower-case words
 * ("essen", "halle") and smaller towns ("Hof", "Weilheim") only count as places next to a direction
 * word of the language: `direction` before the name, `outbound` after it ("Weilheim aus"); names that
 * are also nouns ("zum Essen") need a word of `strictDirection`.
 */
export function stationRule(direction: RegExp, strictDirection: RegExp, outbound: RegExp | null): Rule {
  return {
    regex: /$^/,
    scan: scanStations,
    toValue: (m) => {
      const station = stationLookup.get(m[1].toLowerCase());
      if (!station) return null;
      const first = m[1][0];
      const before = m.input.slice(0, m.index);
      const after = m.input.slice(m.index + m[0].length);
      // A message that is only a place name ("Weilheim") answers a chat question about a station.
      const bare = !before.trim() && !after.trim();
      const out = bare || (!!outbound && outbound.test(after));
      if (station.ambiguous && !strictDirection.test(before) && !out) return null;
      const needsContext = station.minor || first === first.toLowerCase();
      if (needsContext && !direction.test(before) && !out) return null;
      return { kind: 'station', stationId: station.id };
    },
    extendable: (m, pending) => hasLongerSpelling((m[0] + pending).toLowerCase()),
  };
}

export const PLATFORM_WORDS: Record<string, PlatformId> = {
  'bahn.de': 'db', db: 'db', deutschebahn: 'db',
  sbb: 'sbb', 'sbb.ch': 'sbb',
  öbb: 'oebb', oebb: 'oebb', 'oebb.at': 'oebb',
};

/** How the sentence around an entity is read to find its role (see resolveRoles in recognize.ts). */
export interface RoleWords {
  /** The direction word directly before a station: group 1. */
  stationPrep: RegExp;
  /** Direction words that make the station the start / a stop on the way; any other is the destination. */
  start: ReadonlySet<string>;
  via: ReadonlySet<string>;
  /** A word right after a station that makes it the start ("Weilheim aus"), group 1. */
  stationPost: RegExp | null;
  /** Splits a sentence into clauses: punctuation and words like "und". */
  clauses: RegExp;
  /** Words that mark a time as arrival / departure (group 1 is the word). */
  arrival: RegExp;
  departure: RegExp;
}

export type { EntityValue };
