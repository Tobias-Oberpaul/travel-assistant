// Rule-based recognition of travel information in German free text. No LLM involved.
import { STATION_SPELLINGS } from '../data/stations';
import { addDays, dayMonthToIso, monthIndex, nextWeekday, toIso, today, weekdayIndex } from './dates';
import { type PlatformId } from './platforms';
import { ageFromYears, type AgeGroup } from './travellers';
import type { Entity, EntityValue, ResolvedEntity, Segment, StationRole, TimeRole } from './types';

/** Word boundaries that understand umlauts (\b is ASCII only). */
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';

interface RawMatch {
  start: number;
  end: number;
  value: EntityValue;
  /**
   * Returns true when the text typed after the match (up to the caret) could still
   * turn it into a longer match, e.g. "Berlin S" → "Berlin Südkreuz", "um 15 U" → "15 Uhr".
   */
  extendable?: (pending: string) => boolean;
}

interface Rule {
  regex: RegExp;
  /** Custom matcher used instead of `regex`. */
  scan?: (text: string) => RegExpExecArray[];
  toValue: (m: RegExpExecArray) => EntityValue | null;
  extendable?: (m: RegExpExecArray, pending: string) => boolean;
}

// ~13 000 spellings: a lookup table instead of one huge regex. `scanStations` tries the longest
// spelling at every word start; `SORTED_SPELLINGS` answers "could this still become a station?".
const stationLookup = new Map(STATION_SPELLINGS.map((s) => [s.text.toLowerCase(), s.station]));
const SPELLING_LENGTHS = [...new Set(STATION_SPELLINGS.map((s) => s.text.length))].sort((a, b) => b - a);
const SORTED_SPELLINGS = STATION_SPELLINGS.map((s) => s.text.toLowerCase()).sort();

function hasLongerSpelling(typed: string): boolean {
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
function scanStations(text: string): RegExpExecArray[] {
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

const NUMBER_WORDS: Record<string, number> = {
  ein: 1, eine: 1, einem: 1, einer: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6,
  zweit: 2, dritt: 3, viert: 4, fünft: 5, sechst: 6,
};
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBER_WORDS[s.toLowerCase()] ?? NaN);

const DAYTIME: Record<string, number> = {
  'früh morgens': 7 * 60, morgens: 8 * 60, 'am morgen': 8 * 60, vormittags: 10 * 60, 'am vormittag': 10 * 60,
  mittags: 12 * 60, 'am mittag': 12 * 60, nachmittags: 15 * 60, 'am nachmittag': 15 * 60, abends: 18 * 60, 'am abend': 18 * 60,
};

const MONTH_NAMES = '(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jan|Feb|Mär|Apr|Jun|Jul|Aug|Sept|Sep|Okt|Nov|Dez)';
const WEEKDAY_NAMES = '(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonnabend|Sonntag)';

const r = (source: string) => new RegExp(`${B}(?:${source})${E}`, 'giu');

// Traveller nouns and the age group they imply.
const GROUP_NOUN_AGES: [RegExp, AgeGroup][] = [
  [/^(babys?|kleinkind(er[n]?)?)$/i, 'baby'],
  [/^kind(er[n]?)?$/i, 'kid'],
  [/^(jugendliche[nr]?|student(in|innen|en)?|azubis?)$/i, 'youth'],
  [/^(senior(in|innen|en)?|rentner(in|innen|n)?)$/i, 'senior'],
];
const GROUP_NOUNS =
  'Erwachsenen|Erwachsener|Erwachsene|Personen|Person|Leuten|Leute|Reisenden|Reisende|Kindern|Kinder|Kind|Kleinkindern|Kleinkinder|Kleinkind|Babys|Baby|' +
  'Jugendlichen|Jugendliche|Jugendlicher|Studentinnen|Studentin|Studenten|Student|Azubis|Azubi|Seniorinnen|Seniorin|Senioren|Senior|Rentnerinnen|Rentnerin|Rentnern|Rentner';
/** Text typed after a traveller that may still become an age: " (", " (8", ", 8 Ja". */
const AGE_PENDING = /^,?\s?$|^\s(a|al)$|^\s?\(\d{0,2}(\s?J?a?h?r?e?\.?)?$|^,?\s\d{1,2}(\s(J|Ja|Jah|Jahr|Jahre(\s(a|al)?)?)?)?$/i;
const groupAge = (noun: string): AgeGroup => GROUP_NOUN_AGES.find(([re]) => re.test(noun))?.[1] ?? 'adult';

const COMPANIONS: Record<string, { who: string; age: AgeGroup; count?: number }> = {
  frau: { who: 'Frau', age: 'adult' }, frauen: { who: 'Frau', age: 'adult' }, mann: { who: 'Mann', age: 'adult' },
  partnerin: { who: 'Partnerin', age: 'adult' }, partner: { who: 'Partner', age: 'adult' },
  freundin: { who: 'Freundin', age: 'adult' }, freund: { who: 'Freund', age: 'adult' },
  mutter: { who: 'Mutter', age: 'adult' }, vater: { who: 'Vater', age: 'adult' },
  mama: { who: 'Mama', age: 'adult' }, papa: { who: 'Papa', age: 'adult' },
  schwester: { who: 'Schwester', age: 'adult' }, bruder: { who: 'Bruder', age: 'adult' },
  kollegin: { who: 'Kollegin', age: 'adult' }, kollege: { who: 'Kollege', age: 'adult' }, kollegen: { who: 'Kollege', age: 'adult' },
  oma: { who: 'Oma', age: 'senior' }, opa: { who: 'Opa', age: 'senior' },
  sohn: { who: 'Sohn', age: 'kid' }, tochter: { who: 'Tochter', age: 'kid' }, kind: { who: 'Kind', age: 'kid' },
  baby: { who: 'Baby', age: 'baby' },
  eltern: { who: 'Eltern', age: 'adult', count: 2 }, großeltern: { who: 'Großeltern', age: 'senior', count: 2 },
};
const GROUPS: Record<string, string> = {
  familie: 'Familie', kindern: 'Kinder', kinder: 'Kinder', kids: 'Kinder', freunden: 'Freunde', freunde: 'Freunde',
  freundinnen: 'Freundinnen', gruppe: 'Gruppe', leuten: 'Leute', kolleginnen: 'Kolleginnen',
};
const GROUP_WORDS = Object.keys(GROUPS)
  .sort((a, b) => b.length - a.length)
  .map((k) => k[0].toUpperCase() + k.slice(1))
  .join('|');

/**
 * "mit dem Kind" / "mit der Frau" / "beim Kind" mean my child or wife only when they join a
 * travelling party: after "mit"/"und", after another traveller word ("meiner Frauen beim Kind") or
 * right after a tag. "Ich übernachte beim Opa" stays text.
 */
const definiteArticleOk = (before: string) =>
  /^\s*$/.test(before) || /(?:^|[^\p{L}])(?:mit|und|sowie)\s+$/iu.test(before) || /(?:^|[^\p{L}])(?:frau|frauen|mann|kind|kinder|sohn|tochter|partner|partnerin|freund|freundin)\s+$/iu.test(before);

const COMPANION_NOUNS = Object.keys(COMPANIONS)
  .sort((a, b) => b.length - a.length)
  .map((k) => k[0].toUpperCase() + k.slice(1))
  .join('|');
const companion = (noun: string) => {
  const c = COMPANIONS[noun.toLowerCase()];
  return c ? { who: c.who, age: c.age, count: c.count ?? 1 } : null;
};

const DIRECTION_BEFORE = /(?:^|[^\p{L}])(von|vom|nach|ab|aus|bis|über|via|zum|zur|richtung|in)\s+$/iu;
const STRICT_DIRECTION_BEFORE = /(?:^|[^\p{L}])(von|nach|ab|aus|bis|über|via|richtung|in)\s+$/iu;

/** Words that mark a time as arrival or departure. Exported for completion vocabulary. */
const ARRIVAL_WORDS =
  'ankommen|ankunftszeit|ankunft|ankomme|ankommt|eintreffen|da sein|dort sein|an sein|spätestens|bis(?!\\s*[•◇])';
const DEPARTURE_WORDS =
  'losfahren|losfahre|abfahren|abfahrtszeit|abfahrt|abfahre|abreisen|abreisezeit|abreise|reise ab|wegfahren|fahre los|fahren los|aufbrechen|losgehen|starten|los|ab(?!\\s*[•◇])';
const ARRIVAL_RE = new RegExp(`(?<![\\p{L}])(${ARRIVAL_WORDS})(?![\\p{L}])`, 'iu');
const DEPARTURE_RE = new RegExp(`(?<![\\p{L}])(${DEPARTURE_WORDS})(?![\\p{L}])`, 'iu');

/** A negation directly before a word ("nicht allein", "weder … noch" excluded on purpose: too rare). */
const NEGATION_BEFORE = /(?:^|[^\p{L}])(?:nicht|kein|keine|keinen|keiner|nie|niemals)\s+$/iu;

const isGroupValue = (v: EntityValue) => v.kind === 'passengers' && v.style === 'group';
const isPeopleValue = (v: EntityValue) => v.kind === 'passengers' && v.style !== 'group';

const PLATFORM_WORDS: Record<string, PlatformId> = {
  'bahn.de': 'db', db: 'db', deutschebahn: 'db',
  sbb: 'sbb', 'sbb.ch': 'sbb',
  öbb: 'oebb', oebb: 'oebb', 'oebb.at': 'oebb',
};

const RULES: Rule[] = [
  // Stations and cities (matched by `scanStations`, the regex is never executed)
  {
    regex: /$^/,
    scan: scanStations,
    toValue: (m) => {
      const station = stationLookup.get(m[1].toLowerCase());
      if (!station) return null;
      // Lower-case words ("essen", "halle") and smaller towns ("Hof", "Weilheim") only count as
      // places next to a direction word: "von Hof", "nach Weilheim", "Weilheim aus".
      const first = m[1][0];
      const before = m.input.slice(0, m.index);
      const after = m.input.slice(m.index + m[0].length);
      // A message that is only a place name ("Weilheim") answers a chat question about a station.
      const bare = !before.trim() && !after.trim();
      const outbound = bare || /^\s+aus(?![\p{L}])/iu.test(after);
      // Names that are also nouns ("zum Essen", "in der Halle") need a clear direction word.
      if (station.ambiguous && !STRICT_DIRECTION_BEFORE.test(before) && !outbound) return null;
      const needsContext = station.minor || first === first.toLowerCase();
      if (needsContext && !DIRECTION_BEFORE.test(before) && !outbound) return null;
      return { kind: 'station', stationId: station.id };
    },
    extendable: (m, pending) => {
      return hasLongerSpelling((m[0] + pending).toLowerCase());
    },
  },
  // 22.10. / 22.10 / 22.10.2027
  {
    regex: new RegExp(`${B}(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}|\\d{2})?)?(?![\\p{L}\\d])`, 'giu'),
    toValue: (m) => {
      const iso = dayMonthToIso(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
      return iso ? { kind: 'date', iso } : null;
    },
  },
  // 22. Oktober / 3 Jan
  {
    regex: r(`(\\d{1,2})\\.?\\s?${MONTH_NAMES}\\.?(?:\\s(\\d{4}))?`),
    toValue: (m) => {
      const iso = dayMonthToIso(Number(m[1]), monthIndex(m[2]) + 1, m[3] ? Number(m[3]) : undefined);
      return iso ? { kind: 'date', iso } : null;
    },
  },
  // heute / morgen / übermorgen
  {
    regex: r('(heute|übermorgen|uebermorgen|morgen)'),
    toValue: (m) => {
      const w = m[1].toLowerCase();
      const offset = w === 'heute' ? 0 : w === 'morgen' ? 1 : 2;
      return { kind: 'date', iso: toIso(addDays(today(), offset)) };
    },
  },
  // nächsten Samstag / diesen Freitag / Sonntag
  {
    regex: r(`(?:(nächste[nrms]?|naechste[nrms]?|kommende[nrms]?|diese[nrms]?)\\s+)?${WEEKDAY_NAMES}`),
    toValue: (m) => {
      const name = m[2].toLowerCase() === 'sonnabend' ? 'samstag' : m[2];
      const isThis = !!m[1] && m[1].toLowerCase().startsWith('dies');
      return { kind: 'date', iso: nextWeekday(weekdayIndex(name), isThis) };
    },
  },
  // (nächstes / am) Wochenende → Samstag
  {
    regex: r('(?:nächstes|kommendes|dieses)\\s+Wochenende|Wochenende'),
    toValue: () => ({ kind: 'date', iso: nextWeekday(6, true) }),
  },
  // 15:00 (Uhr) / 15 Uhr / 15.30 Uhr / um 15
  {
    regex: new RegExp(
      `${B}(?:(\\d{1,2}):(\\d{2})(?:\\s?Uhr)?|(\\d{1,2})(?:\\.(\\d{2}))?\\s?Uhr|(?<=(?<![\\p{L}])(?:um|gegen|ab|bis|vor|zwischen)\\s)(\\d{1,2})(?=[\\s,;!?]|$))${E}`,
      'giu',
    ),
    toValue: (m) => {
      const h = Number(m[1] ?? m[3] ?? m[5]);
      const min = Number(m[2] ?? m[4] ?? 0);
      if (h > 23 || min > 59) return null;
      return { kind: 'time', minutes: h * 60 + min };
    },
    // "um 15" / "7:30" may still become "um 15 Uhr" / "7:30 Uhr"
    extendable: (m, pending) => !/uhr$/i.test(m[0]) && /^\s*(u|uh|uhr)?$/i.test(pending),
  },
  // morgens / am Abend …
  {
    regex: r('(früh morgens|am Morgen|am Vormittag|am Mittag|am Nachmittag|am Abend|morgens|vormittags|mittags|nachmittags|abends)'),
    toValue: (m) => ({ kind: 'time', minutes: DAYTIME[m[1].toLowerCase()] }),
  },
  // Travellers: "2 Erwachsene", "ein Kind (8)", "zwei 10-jährige Kinder", "3 Senioren"
  {
    regex: r(
      `(\\d|ein|eine|einem|einen|einer|zwei|drei|vier|fünf|sechs)\\s(?:(\\d{1,2})-?jährige[nr]?\\s)?(${GROUP_NOUNS})(?:\\s?\\((\\d{1,2})(?:\\s?J(?:ahre)?\\.?)?\\))?`,
    ),
    toValue: (m) => {
      const n = num(m[1]);
      if (Number.isNaN(n) || n < 1 || n > 9) return null;
      const years = m[2] ?? m[4];
      return { kind: 'passengers', count: n, age: years ? ageFromYears(Number(years)) : groupAge(m[3]), style: 'count' };
    },
    extendable: (_m, pending) => AGE_PENDING.test(pending),
  },
  // Companions: "meine Tochter", "meiner 7-jährigen Tochter", "meinem Sohn (12)", "meinen Kindern".
  // Also "mit der Frau", "mit dem Kind" and "beim Kind" (see `definiteArticleOk`).
  {
    regex: r(
      `(?:(?:meine[nmr]?|unsere[nmr]?)|(dem|der|beim))\\s(?:(\\d{1,2})-?jährige[nmr]?\\s)?(${COMPANION_NOUNS})(?:\\s?\\((\\d{1,2})\\)|,?\\s(\\d{1,2})\\sJahre(?:\\salt)?)?`,
    ),
    toValue: (m) => {
      if (m[1] && !definiteArticleOk(m.input.slice(0, m.index))) return null;
      const c = companion(m[3]);
      if (!c) return null;
      const years = m[2] ?? m[4] ?? m[5];
      return { kind: 'passengers', count: c.count, age: years ? ageFromYears(Number(years)) : c.age, style: 'companion', who: c.who };
    },
    extendable: (_m, pending) => AGE_PENDING.test(pending),
  },
  // Groups of unknown size: "mit meiner Familie", "mit Freunden", "mit den Kindern" → ask who exactly.
  {
    regex: r(`(?:(?:meine[nmr]?|unsere[nmr]?|der|den)\\s)?(${GROUP_WORDS})`),
    toValue: (m) => {
      const who = GROUPS[m[1].toLowerCase()];
      // Without a possessive, only directly after "mit": "mit Freunden", not "Freunde besuchen".
      if (!m[0].includes(' ') && !/(?:^|\s)mit\s$/iu.test(m.input.slice(0, m.index))) return null;
      return who ? { kind: 'passengers', count: 0, age: 'adult', style: 'group', who } : null;
    },
  },
  {
    regex: r('zu\\s(zweit|dritt|viert|fünft|sechst)'),
    toValue: (m) => ({ kind: 'passengers', count: num(m[1]), age: 'adult', style: 'zu' }),
  },
  {
    regex: r('(alleine|allein)'),
    // "nicht allein", "keine ... allein": the opposite of what the tag would say, so it stays text.
    toValue: (m) => (NEGATION_BEFORE.test(m.input.slice(0, m.index)) ? null : { kind: 'passengers', count: 1, age: 'adult', style: 'zu' }),
  },
  // Umstiege
  {
    regex: r('ohne\\s(?:Umstieg|Umsteigen|umzusteigen)|Direktverbindung|direkte Verbindung'),
    toValue: () => ({ kind: 'transfers', max: 0 }),
  },
  {
    regex: r('(?:max(?:imal|\\.)?|höchstens)\\s(\\d|ein|einem|einen|zwei)\\s?(?:Umstieg|Umstiege|Umstiegen|mal umsteigen)|(einmal) umsteigen'),
    toValue: (m) => ({ kind: 'transfers', max: m[2] ? 1 : num(m[1]) }),
  },
  // Any number of transfers: "auch mit Umstieg", "beliebig umsteigen"
  {
    regex: r('auch\\smit\\sUmstieg(?:e|en)?|beliebig\\s(?:umsteigen|viele\\sUmstiege)'),
    toValue: () => ({ kind: 'transfers', max: null }),
  },
  // Klasse
  {
    regex: new RegExp(`${B}(?:(1\\.|erste[rn]?)|(2\\.|zweite[rn]?))\\s?Klasse${E}`, 'giu'),
    toValue: (m) => ({ kind: 'class', n: m[1] ? 1 : 2 }),
  },
  // Umstiegszeit: "entspannt umsteigen", "mit viel Puffer", "knappe Umstiege", "möglichst schnell"
  {
    regex: r('(entspannte[nr]?\\s(?:Reise|Umstiege?|umsteigen)|entspannt\\s(?:reisen|umsteigen)|(?:mit\\s)?(?:viel|mehr)\\s(?:Puffer|Zeit\\szum\\sUmsteigen|Luft)|ohne\\sStress)|(knappe[nr]?\\sUmstiege?|knapp\\sumsteigen|möglichst\\sschnell|effiziente\\sReise|so\\sschnell\\swie\\smöglich)'),
    toValue: (m) => ({ kind: 'pace', mode: m[1] ? 'entspannt' : 'effizient' }),
  },
  // Verkehrsmittel
  {
    regex: r('nur\\s(?:Fernverkehr|ICE|IC)|mit\\sdem\\sICE|Fernverkehr'),
    toValue: () => ({ kind: 'product', mode: 'fern' }),
  },
  {
    regex: r('(?:nur\\s)?(?:Nahverkehr|Regionalverkehr|Regionalbahn)|Deutschlandticket|Deutschland-Ticket|D-Ticket'),
    toValue: () => ({ kind: 'product', mode: 'nah' }),
  },
  // Discount cards: BahnCard (DB), Halbtax / GA (SBB), Vorteilscard (ÖBB)
  {
    regex: r('(?:BahnCard|BC)\\s?(25|50|100)|(keine)\\s(?:BahnCard|Ermäßigung|Vorteilscard|Halbtax)'),
    toValue: (m) => ({ kind: 'discount', type: m[2] ? 'none' : (`bc${m[1]}` as 'bc25' | 'bc50' | 'bc100') }),
  },
  {
    regex: r('Halbtax(?:[-\\s]?Abo)?'),
    toValue: () => ({ kind: 'discount', type: 'halbtax' }),
  },
  {
    regex: r('Generalabonnement|GA(?:[-\\s]?Abo)?'),
    toValue: () => ({ kind: 'discount', type: 'ga' }),
  },
  // "Vorteilscard" alone is the Classic card; "Vorteilscard Jugend" may still be typed after it.
  {
    regex: r('(?:ÖBB[-\\s])?Vorteilscard(?:\\s(Classic|Jugend|Senior|Family|Familie))?'),
    toValue: (m) => {
      const variant = m[1]?.toLowerCase();
      const type = variant === 'jugend' ? 'vcjugend' : variant === 'senior' ? 'vcsenior' : variant === 'family' || variant === 'familie' ? 'vcfamily' : 'vc';
      return { kind: 'discount', type };
    },
    extendable: (m, pending) => !/\s\S+$/.test(m[0].replace(/^ÖBB[-\s]/i, '')) && /^\s?[a-zäöü]{0,7}$/i.test(pending),
  },
  // Booking platform: "über ÖBB buchen", "bei der SBB", "mit bahn.de"
  {
    regex: r('(?:über|bei|mit|per|auf)\\s(?:der\\s|dem\\s)?(bahn\\.de|DB|Deutsche\\sBahn|SBB|sbb\\.ch|ÖBB|OEBB|oebb\\.at)'),
    toValue: (m) => ({ kind: 'platform', id: PLATFORM_WORDS[m[1].toLowerCase().replace(/\s/g, '')] }),
  },
];

function findMatches(text: string, ignored: ReadonlySet<string>): RawMatch[] {
  const all: RawMatch[] = [];
  for (const rule of RULES) {
    rule.regex.lastIndex = 0;
    const found: RegExpExecArray[] = [];
    if (rule.scan) found.push(...rule.scan(text));
    else {
      let r: RegExpExecArray | null;
      while ((r = rule.regex.exec(text))) {
        if (r[0].length === 0) rule.regex.lastIndex++;
        else found.push(r);
      }
    }
    for (const m of found) {
      if (ignored.has(m[0].toLowerCase())) continue;
      const value = rule.toValue(m);
      if (!value) continue;
      const match = m;
      all.push({
        start: m.index,
        end: m.index + m[0].length,
        value,
        extendable: rule.extendable ? (pending) => rule.extendable!(match, pending) : undefined,
      });
    }
  }
  // Longest match wins, then earliest.
  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const picked: RawMatch[] = [];
  for (const m of all) {
    if (picked.every((p) => m.end <= p.start || m.start >= p.end)) picked.push(m);
  }
  return picked.sort((a, b) => a.start - b.start);
}

/**
 * normal: commit matches the user has finished typing (followed by a space or punctuation)
 * idle:   additionally commit matches that are only waiting for a possible extension
 * force:  commit everything, including a match right at the caret (on blur / programmatic input)
 */
export type RecognizeMode = 'normal' | 'idle' | 'force';

/** Unique across hot reloads and messages (a module counter would restart on reload). */
export const newEntityId = () => `e-${crypto.randomUUID()}`;

export interface RecognizeResult {
  segments: Segment[];
  created: Entity[];
  /** New caret position (logical offset), if the caret was moved by replacements. */
  caret: number | null;
  /** Group tags ("Familie") turned back into text because the message names who travels. */
  unwrapped: number;
}

/** Logical length: text counts characters, an entity counts as one position. */
export const segLength = (s: Segment) => (s.type === 'text' ? s.text.length : 1);

/**
 * Turns finished matches inside text segments into entity segments.
 * `caret` is a logical offset (see segLength); `ignored` holds lower-cased spellings the user
 * explicitly kept as plain text.
 */
export function recognize(
  segments: Segment[],
  caret: number | null,
  mode: RecognizeMode,
  ignored: ReadonlySet<string> = new Set(),
  /** Entities already in `segments`, to see what the rest of the message says. */
  existing: ReadonlyMap<string, Entity> = new Map(),
): RecognizeResult {
  const out: Segment[] = [];
  const created: Entity[] = [];
  let pos = 0;
  let caretOut = caret;
  let shift = 0; // characters removed so far by replacements

  segments.forEach((seg, index) => {
    if (seg.type === 'entity') {
      out.push(seg);
      pos += 1;
      return;
    }
    const text = seg.text;
    const isLast = index === segments.length - 1;
    let cursor = 0;
    for (const m of findMatches(text, ignored)) {
      const absStart = pos + m.start;
      const absEnd = pos + m.end;
      const after = text.slice(m.end);
      const boundary = after === '' ? mode === 'force' || !isLast : /^[\s,.;:!?)]/.test(after) || text[m.end - 1] === '.';
      if (!boundary) continue;
      if (mode !== 'force' && caret !== null && caret >= absStart && caret <= absEnd) continue;
      if (mode !== 'force' && m.extendable && caret !== null && caret > absEnd && caret <= pos + text.length) {
        const pending = text.slice(m.end, caret - pos);
        const waiting = m.extendable(pending);
        if (waiting && (mode === 'normal' || /\S/.test(pending))) continue;
      }
      if (m.start > cursor) out.push({ type: 'text', text: text.slice(cursor, m.start) });
      const entity: Entity = { id: newEntityId(), value: m.value, source: text.slice(m.start, m.end) };
      created.push(entity);
      out.push({ type: 'entity', id: entity.id });
      const removed = m.end - m.start - 1;
      if (caretOut !== null && caret !== null) {
        if (caret >= absEnd) caretOut -= removed;
        else if (caret > absStart) caretOut = absStart - shift + 1;
      }
      shift += removed;
      cursor = m.end;
    }
    if (cursor < text.length) out.push({ type: 'text', text: text.slice(cursor) });
    pos += text.length;
  });

  // "mit Familie, das heißt mit Frau und 2 Kindern": once the message names who travels, a group
  // tag of unknown size ("Familie (wer?)") is no open question anymore and goes back to plain text.
  const valueOf = (id: string) => created.find((e) => e.id === id) ?? existing.get(id);
  const entityOf = (s: Segment) => (s.type === 'entity' ? valueOf(s.id) : undefined);
  let unwrapped = 0;
  let final = out;
  if (out.some((s) => { const e = entityOf(s); return !!e && isPeopleValue(e.value); })) {
    final = [];
    let at = 0;
    let caretShift = 0;
    for (const s of out) {
      const e = entityOf(s);
      if (e && isGroupValue(e.value)) {
        final.push({ type: 'text', text: e.source });
        if (caretOut !== null && caretOut > at) caretShift += e.source.length - 1;
        // A tag created in this very pass never reached the editor: nothing to re-render for it.
        const i = created.indexOf(e);
        if (i >= 0) created.splice(i, 1);
        else unwrapped++;
      } else final.push(s);
      at += segLength(s);
    }
    if (caretOut !== null) caretOut += caretShift;
  }

  return { segments: mergeText(final), created, caret: caretOut, unwrapped };
}

export function mergeText(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segments) {
    const last = out[out.length - 1];
    if (s.type === 'text' && last?.type === 'text') last.text += s.text;
    else if (s.type === 'text' && s.text === '') continue;
    else out.push(s.type === 'text' ? { ...s } : s);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Role resolution: decides from the surrounding sentence whether a station is
// start or destination and whether a time means departure or arrival.
// ---------------------------------------------------------------------------

const PLACEHOLDER = '\u2022';
/** Marks the time being resolved. */
const SELF = '\u25C6';
/** Marks another time of the same text: a hint word next to it belongs to that time. */
const OTHER_TIME = '\u25C7';

/**
 * @param hint role for a single station without any direction word, e.g. "start" when the
 *             assistant has just asked "Von wo fährst du los?" and the answer is only "Weilheim".
 */
export function resolveRoles(segments: Segment[], entities: Map<string, Entity>, hint?: StationRole): Map<string, ResolvedEntity> {
  const resolved = new Map<string, ResolvedEntity>();
  // Flatten the document, entities become a placeholder character.
  let flat = '';
  const positions = new Map<string, number>();
  for (const s of segments) {
    if (s.type === 'text') flat += s.text;
    else {
      positions.set(s.id, flat.length);
      flat += entities.get(s.id)?.value.kind === 'time' ? OTHER_TIME : PLACEHOLDER;
    }
  }

  const unresolvedStations: ResolvedEntity[] = [];
  const stationOrder: ResolvedEntity[] = [];

  for (const s of segments) {
    if (s.type !== 'entity') continue;
    const entity = entities.get(s.id);
    if (!entity) continue;
    const at = positions.get(s.id)!;
    const before = flat.slice(0, at);
    const after = flat.slice(at + 1);
    const r: ResolvedEntity = { ...entity };

    if (entity.value.kind === 'station') {
      stationOrder.push(r);
      if (entity.roleOverride) {
        r.role = entity.roleOverride;
        r.reason = 'Manuell festgelegt';
      } else {
        const prep = before.match(/(?:^|[^\p{L}])(von|vom|ab|aus|nach|bis|zum|zur|richtung|über|via|in)\s+$/iu)?.[1]?.toLowerCase();
        const post = after.match(/^\s+(aus|los|weg)(?![\p{L}])/iu)?.[1]?.toLowerCase();
        const role: StationRole | undefined =
          post || prep === 'von' || prep === 'vom' || prep === 'ab' || prep === 'aus'
            ? 'start'
            : prep === 'über' || prep === 'via'
              ? 'via'
              : prep
                ? 'ziel'
                : undefined;
        if (role) {
          r.role = role;
          r.reason = post ? `Erkannt an „… ${post}“` : `Erkannt an „${prep} …“`;
        } else unresolvedStations.push(r);
      }
    }

    if (entity.value.kind === 'time') {
      if (entity.roleOverride) {
        r.role = entity.roleOverride;
        r.reason = 'Manuell festgelegt';
      } else {
        const clauseBefore = before.split(/[.,;!?]|\sund\s|\saber\s|\sdann\s/iu).pop() ?? '';
        const clauseAfter = after.split(/[.,;!?]|\sund\s|\saber\s|\sdann\s/iu)[0] ?? '';
        // ◆ marks the time itself, • marks other entities: "bis •" (a station) is not an arrival hint.
        // Both kinds in one text ("Abfahrt um 9 Ankunft spätestens …" without a comma): the word closer
        // to the time wins.
        const hint = (before: string, after: string) => {
          const text = `${before}${SELF}${after}`;
          const arrival = text.match(ARRIVAL_RE);
          const departure = text.match(DEPARTURE_RE);
          const distance = (m: RegExpMatchArray) => Math.abs((m.index ?? 0) + m[1].length / 2 - before.length);
          if (arrival && (!departure || distance(arrival) < distance(departure))) return { role: 'ankunft' as TimeRole, word: arrival[1] };
          if (departure) return { role: 'abfahrt' as TimeRole, word: departure[1] };
          return null;
        };
        // The own clause first. Without a hint word there, the nearest other clause of the sentence
        // counts, unless it has a time of its own: in "gegen 14:00, soll ich dort ankommen" the word
        // follows after the comma, in "um 9 losfahren, um 14:00 …" "losfahren" belongs to 9.
        const sentence = `${before.split(/[.!?;]/).pop() ?? ''}${SELF}${after.split(/[.!?;]/)[0] ?? ''}`;
        const clauses = sentence.split(/,|\sund\s|\saber\s|\sdann\s/iu);
        const own = clauses.findIndex((c) => c.includes(SELF));
        const near = (d: number) => [clauses[own + d], clauses[own - d]].filter((c): c is string => !!c && !c.includes(OTHER_TIME));
        let found = hint(clauseBefore, clauseAfter);
        for (let d = 1; !found && d < clauses.length; d++) {
          for (const c of near(d)) found = found ?? hint('', c);
        }
        r.role = found?.role ?? 'abfahrt';
        r.reason = found ? `Erkannt an „${found.word}“` : 'Standardannahme: Abfahrt';
      }
    }

    resolved.set(entity.id, r);
  }

  // Stations without a preposition: fill the free slots in reading order.
  if (unresolvedStations.length) {
    const hasStart = stationOrder.some((s) => s.role === 'start');
    const hasZiel = stationOrder.some((s) => s.role === 'ziel');
    const free: StationRole[] = [];
    if (unresolvedStations.length === 1 && !hasStart && !hasZiel) free.push(hint ?? 'ziel');
    else {
      if (!hasStart) free.push('start');
      if (!hasZiel) free.push('ziel');
    }
    const fromHint = unresolvedStations.length === 1 && !hasStart && !hasZiel && hint;
    unresolvedStations.forEach((s, i) => {
      s.role = free[i] ?? 'via';
      s.reason = fromHint ? 'Antwort auf die letzte Frage' : 'Aus der Reihenfolge abgeleitet';
    });
  }

  return resolved;
}
