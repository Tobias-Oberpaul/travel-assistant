// English recognition rules: the same entities as rules-de.ts, from English phrasing.
// Dates are read day first like in the UK ("24/12"); "December 24" works too. Times are 24-hour or
// with am/pm ("9am", "6 pm"); a bare hour after "at", "around", "by" … is that hour ("at 9" = 09:00).
// Companion and group words keep the German nouns as `who` (stored with the trip, shown translated).
import { addDays, dayMonthToIso, nextWeekday, toIso, today } from './dates';
import { B, E, PLATFORM_WORDS, r, stationRule, type RoleWords, type Rule } from './rules-shared';
import { ageFromYears, type AgeGroup } from './travellers';

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, both: 2 };
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBER_WORDS[s.toLowerCase()] ?? NaN);
const COUNT = '\\d|a|an|one|two|three|four|five|six';

const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_NAMES = '(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)';
const month = (name: string) => MONTHS_EN.findIndex((m) => m.startsWith(name.toLowerCase().slice(0, 3))) + 1;
const ORD = '(?:st|nd|rd|th)?';
const WEEKDAYS_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Parts of the day, as in German: morning 8, late morning 10, afternoon 15, evening 18. */
const DAYTIME: Record<string, number> = {
  'early in the morning': 7 * 60, 'early morning': 7 * 60, 'in the morning': 8 * 60, 'this morning': 8 * 60, morning: 8 * 60,
  'late morning': 10 * 60, 'in the late morning': 10 * 60, 'around lunchtime': 12 * 60, 'at lunchtime': 12 * 60, lunchtime: 12 * 60,
  'in the afternoon': 15 * 60, 'this afternoon': 15 * 60, afternoon: 15 * 60,
  'in the evening': 18 * 60, 'this evening': 18 * 60, evening: 18 * 60, tonight: 18 * 60,
};
const DAYTIME_WORDS = Object.keys(DAYTIME)
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/ /g, '\\s'))
  .join('|');

// Traveller nouns and the age group they imply.
const GROUP_NOUN_AGES: [RegExp, AgeGroup][] = [
  [/^(bab(y|ies)|infants?|toddlers?)$/i, 'baby'],
  [/^(child|children|kids?)$/i, 'kid'],
  [/^(teens?|teenagers?|youths?|young people|students?|trainees?|apprentices?)$/i, 'youth'],
  [/^(seniors?|pensioners?|retirees?|older people)$/i, 'senior'],
];
const GROUP_NOUNS =
  'adults|adult|grown-ups|grown-up|people|persons|person|travellers|traveller|travelers|traveler|passengers|passenger|' +
  'children|child|kids|kid|babies|baby|infants|infant|toddlers|toddler|teenagers|teenager|teens|teen|youths|youth|young\\speople|' +
  'students|student|trainees|trainee|apprentices|apprentice|seniors|senior|pensioners|pensioner|retirees|retiree|older\\speople';
const groupAge = (noun: string): AgeGroup => GROUP_NOUN_AGES.find(([re]) => re.test(noun.replace(/\s+/g, ' ')))?.[1] ?? 'adult';
/** Text typed after a traveller that may still become an age: " (", " (8", ", 8 ye", " aged 8". */
const AGE_PENDING = /^,?\s?$|^\s?\(\d{0,2}\)?$|^,?\s(a|ag|age|aged)?(\s\d{0,2})?$|^,?\s\d{1,2}(\s(y|ye|yea|year|years(\s(o|ol)?)?)?)?$/i;
const AGE_AFTER = '(?:\\s?\\((\\d{1,2})\\)|,?\\s(?:aged\\s)?(\\d{1,2})(?:\\syears?\\sold)?)?';

/** Companions; `who` is the German noun kept with the trip (presentation translates it back). */
const COMPANIONS: Record<string, { who: string; age: AgeGroup; count?: number }> = {
  wife: { who: 'Frau', age: 'adult' }, husband: { who: 'Mann', age: 'adult' },
  partner: { who: 'Partner', age: 'adult' }, girlfriend: { who: 'Freundin', age: 'adult' }, boyfriend: { who: 'Freund', age: 'adult' },
  friend: { who: 'Freund', age: 'adult' }, mother: { who: 'Mutter', age: 'adult' }, father: { who: 'Vater', age: 'adult' },
  mum: { who: 'Mama', age: 'adult' }, mom: { who: 'Mama', age: 'adult' }, dad: { who: 'Papa', age: 'adult' },
  sister: { who: 'Schwester', age: 'adult' }, brother: { who: 'Bruder', age: 'adult' }, colleague: { who: 'Kollege', age: 'adult' },
  grandma: { who: 'Oma', age: 'senior' }, grandmother: { who: 'Oma', age: 'senior' }, granny: { who: 'Oma', age: 'senior' },
  grandpa: { who: 'Opa', age: 'senior' }, grandfather: { who: 'Opa', age: 'senior' },
  son: { who: 'Sohn', age: 'kid' }, daughter: { who: 'Tochter', age: 'kid' }, child: { who: 'Kind', age: 'kid' }, kid: { who: 'Kind', age: 'kid' },
  baby: { who: 'Baby', age: 'baby' },
  parents: { who: 'Eltern', age: 'adult', count: 2 }, grandparents: { who: 'Großeltern', age: 'senior', count: 2 },
};
const COMPANION_NOUNS = Object.keys(COMPANIONS).sort((a, b) => b.length - a.length).join('|');
const GROUPS: Record<string, string> = {
  family: 'Familie', kids: 'Kinder', children: 'Kinder', friends: 'Freunde', group: 'Gruppe', colleagues: 'Kolleginnen', people: 'Leute',
};
const GROUP_WORDS = Object.keys(GROUPS).sort((a, b) => b.length - a.length).join('|');

/** "the kid", "the wife" count only when they join the party: after "with"/"and" or right after a tag. */
const definiteArticleOk = (before: string) => /^\s*$/.test(before) || /(?:^|[^\p{L}])(?:with|and|plus)\s+$/iu.test(before);

const DIRECTION_BEFORE = /(?:^|[^\p{L}])(from|to|towards|toward|via|through|in|into|for|leaving|departing|reach|reaching)\s+$/iu;
const STRICT_DIRECTION_BEFORE = /(?:^|[^\p{L}])(from|to|towards|toward|via|through|in|into|leaving|departing)\s+$/iu;

// "by" and "from" also mean "by train" or "from Munich": they count only when no other tag (•, ◇)
// follows, like "bis" and "ab" in German.
const ARRIVAL_WORDS =
  'arrive|arrives|arriving|arrival|get there|be there|get in|be in|reach|reaching|at the latest|no later than|until|till|by(?!\\s*(?:[•◇]|train|rail|bus|car|plane))';
const DEPARTURE_WORDS =
  'leave|leaves|leaving|depart|departs|departing|departure|set off|setting off|head off|start|starting|go|going|after|from(?!\\s*[•◇])';
const ARRIVAL_RE = new RegExp(`(?<![\\p{L}])(${ARRIVAL_WORDS})(?![\\p{L}])`, 'iu');
const DEPARTURE_RE = new RegExp(`(?<![\\p{L}])(${DEPARTURE_WORDS})(?![\\p{L}])`, 'iu');

const NEGATION_BEFORE = /(?:^|[^\p{L}])(?:not|no|never|won't be|am not|'m not)\s+$/iu;

/** 12-hour clock: "9 pm" → 21:00, "12 am" → 00:00, "12 pm" → 12:00. */
function clock(h: number, min: number, meridiem?: string): number | null {
  if (min > 59) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    const pm = /^p/i.test(meridiem);
    h = (h % 12) + (pm ? 12 : 0);
  } else if (h > 23) return null;
  return h * 60 + min;
}

const MERIDIEM = '(a\\.?m\\.?|p\\.?m\\.?)';

export const ROLES_EN: RoleWords = {
  stationPrep: /(?:^|[^\p{L}])(from|leaving|departing|out of|to|towards|toward|for|into|in|reach|reaching|via|through)\s+$/iu,
  start: new Set(['from', 'leaving', 'departing', 'out of']),
  via: new Set(['via', 'through']),
  stationPost: null,
  clauses: /,|\sand\s|\sbut\s|\sthen\s/iu,
  arrival: ARRIVAL_RE,
  departure: DEPARTURE_RE,
};

export const RULES_EN: Rule[] = [
  stationRule(DIRECTION_BEFORE, STRICT_DIRECTION_BEFORE, null),
  // 24/12, 24/12/2026, 24.12. (day first, as in the UK and in Germany)
  {
    regex: new RegExp(`${B}(\\d{1,2})[/.](\\d{1,2})(?:[/.](\\d{4}|\\d{2})?)?(?![\\p{L}\\d])`, 'giu'),
    toValue: (m) => {
      const iso = dayMonthToIso(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
      return iso ? { kind: 'date', iso } : null;
    },
  },
  // 24 December, 24th of December, 3 Jan 2027
  {
    regex: r(`(\\d{1,2})${ORD}\\s(?:of\\s)?${MONTH_NAMES}\\.?(?:,?\\s(\\d{4}))?`),
    toValue: (m) => {
      const iso = dayMonthToIso(Number(m[1]), month(m[2]), m[3] ? Number(m[3]) : undefined);
      return iso ? { kind: 'date', iso } : null;
    },
  },
  // December 24, Dec 24th, January 3, 2027
  {
    regex: r(`${MONTH_NAMES}\\.?\\s(\\d{1,2})${ORD}(?:,?\\s(\\d{4}))?`),
    toValue: (m) => {
      const iso = dayMonthToIso(Number(m[2]), month(m[1]), m[3] ? Number(m[3]) : undefined);
      return iso ? { kind: 'date', iso } : null;
    },
  },
  // today / tomorrow / the day after tomorrow
  {
    regex: r('(today|tomorrow|(?:the\\s)?day\\safter\\stomorrow)'),
    toValue: (m) => {
      const w = m[1].toLowerCase();
      const offset = w === 'today' ? 0 : w === 'tomorrow' ? 1 : 2;
      return { kind: 'date', iso: toIso(addDays(today(), offset)) };
    },
  },
  // (next / this / coming) Friday
  {
    regex: r('(?:(next|this|coming|this\\scoming)\\s+)?(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)'),
    toValue: (m) => ({ kind: 'date', iso: nextWeekday(WEEKDAYS_EN.indexOf(m[2].toLowerCase()), !!m[1] && m[1].toLowerCase().startsWith('this')) }),
  },
  // (this / next / the) weekend → Saturday
  {
    regex: r('(?:this|next|the|coming)\\s+weekend|weekend'),
    toValue: () => ({ kind: 'date', iso: nextWeekday(6, true) }),
  },
  // 15:00 / 7.30 am / 9am / 9 pm / 9 o'clock / at 9 / noon / midnight
  {
    regex: new RegExp(
      `${B}(?:(\\d{1,2})[:.](\\d{2})(?:\\s?${MERIDIEM})?|(\\d{1,2})\\s?${MERIDIEM}|(\\d{1,2})\\so'?clock|(?<=(?<![\\p{L}])(?:at|around|about|by|before|after|from|until|till|between|for)\\s)(\\d{1,2})(?=[\\s,;!?]|$)|(noon|midday|midnight))(?![\\p{L}\\p{N}])`,
      'giu',
    ),
    toValue: (m) => {
      if (m[8]) return { kind: 'time', minutes: m[8].toLowerCase() === 'midnight' ? 0 : 12 * 60 };
      const minutes = m[1] ? clock(Number(m[1]), Number(m[2]), m[3]) : m[4] ? clock(Number(m[4]), 0, m[5]) : clock(Number(m[6] ?? m[7]), 0);
      return minutes === null ? null : { kind: 'time', minutes };
    },
    // "at 9" / "7:30" may still become "at 9 pm" / "7:30 am"
    extendable: (m, pending) => !/[ap]\.?m\.?$|o'?clock$|noon$|midday$|midnight$/i.test(m[0]) && /^\s?(a|p|a\.|p\.|a\.m|p\.m|am|pm|o|o'|o'c\w*)?$/i.test(pending),
  },
  // in the morning / this evening / tonight …
  {
    regex: r(`(${DAYTIME_WORDS})`),
    toValue: (m) => ({ kind: 'time', minutes: DAYTIME[m[1].toLowerCase().replace(/\s+/g, ' ')] }),
  },
  // Travellers: "2 adults", "a child (8)", "two 10-year-old children", "3 seniors"
  {
    regex: r(`(${COUNT})\\s(?:(\\d{1,2})-?years?-?old\\s)?(${GROUP_NOUNS})${AGE_AFTER}`),
    toValue: (m) => {
      const n = num(m[1]);
      if (Number.isNaN(n) || n < 1 || n > 9) return null;
      const years = m[2] ?? m[4] ?? m[5];
      return { kind: 'passengers', count: n, age: years ? ageFromYears(Number(years)) : groupAge(m[3]), style: 'count' };
    },
    extendable: (_m, pending) => AGE_PENDING.test(pending),
  },
  // Companions: "my daughter", "my 7-year-old daughter", "my son (12)", "our parents", "the kid"
  {
    regex: r(`(?:(?:my|our)|(the))\\s(?:(\\d{1,2})-?years?-?old\\s)?(${COMPANION_NOUNS})${AGE_AFTER}`),
    toValue: (m) => {
      if (m[1] && !definiteArticleOk(m.input.slice(0, m.index))) return null;
      const c = COMPANIONS[m[3].toLowerCase()];
      if (!c) return null;
      const years = m[2] ?? m[4] ?? m[5];
      return { kind: 'passengers', count: c.count ?? 1, age: years ? ageFromYears(Number(years)) : c.age, style: 'companion', who: c.who };
    },
    extendable: (_m, pending) => AGE_PENDING.test(pending),
  },
  // Groups of unknown size: "with my family", "with friends", "with the kids" → ask who exactly.
  {
    regex: r(`(?:(?:my|our|the)\\s)?(${GROUP_WORDS})`),
    toValue: (m) => {
      const who = GROUPS[m[1].toLowerCase()];
      // Without a possessive, only directly after "with": "with friends", not "friends visit".
      if (!m[0].includes(' ') && !/(?:^|\s)with\s$/iu.test(m.input.slice(0, m.index))) return null;
      return who ? { kind: 'passengers', count: 0, age: 'adult', style: 'group', who } : null;
    },
  },
  // "two of us", "the three of us", "both of us" (include the writer, like "zu zweit")
  {
    regex: r('(?:the\\s)?(two|three|four|five|six|both|\\d)\\sof\\sus'),
    toValue: (m) => {
      const n = num(m[1]);
      return n >= 1 && n <= 9 ? { kind: 'passengers', count: n, age: 'adult', style: 'zu' } : null;
    },
  },
  {
    regex: r('(alone|just\\sme|only\\sme|on\\smy\\sown|by\\smyself|solo)'),
    // "not alone": the opposite of what the tag would say, so it stays text.
    toValue: (m) => (NEGATION_BEFORE.test(m.input.slice(0, m.index)) ? null : { kind: 'passengers', count: 1, age: 'adult', style: 'zu' }),
  },
  // Transfers
  {
    regex: r('no\\s(?:transfers?|changes?)|without\\s(?:any\\s)?(?:transfers?|changes?|changing(?:\\strains)?)|direct(?:\\s(?:trains?|connections?|routes?))?|non-?stop'),
    toValue: () => ({ kind: 'transfers', max: 0 }),
  },
  {
    regex: r('(?:at\\smost|max(?:imum|\\.)?|no\\smore\\sthan|up\\sto)\\s(\\d|one|a|two)\\s(?:transfers?|changes?)|(one|a\\ssingle)\\s(?:transfer|change)|(change\\sonce)'),
    toValue: (m) => ({ kind: 'transfers', max: m[2] || m[3] ? 1 : num(m[1]) }),
  },
  // Any number of transfers: "changes are fine", "also with changes"
  {
    regex: r('(?:transfers|changes)\\sare\\s(?:fine|ok|okay)|(?:also\\s)?with\\s(?:transfers|changes)|any\\snumber\\sof\\s(?:transfers|changes)'),
    toValue: () => ({ kind: 'transfers', max: null }),
  },
  // Class
  {
    regex: new RegExp(`${B}(?:(1st|first)|(2nd|second))\\s?class${E}`, 'giu'),
    toValue: (m) => ({ kind: 'class', n: m[1] ? 1 : 2 }),
  },
  // Transfer pace
  {
    regex: r(
      '(relaxed\\s(?:transfers?|changes?|connections?|trip|journey)|(?:with\\s)?(?:plenty\\sof|more|lots\\sof)\\stime\\s(?:to\\schange|for\\s(?:transfers|changes))|no\\srush|stress-?free|take\\sit\\seasy)|' +
        '(tight\\s(?:connections?|transfers?|changes?)|short\\s(?:connections?|transfers?|changes?)|as\\sfast\\sas\\spossible|as\\squickly\\sas\\spossible|quick\\s(?:connections?|transfers?|changes?))',
    ),
    toValue: (m) => ({ kind: 'pace', mode: m[1] ? 'entspannt' : 'effizient' }),
  },
  // Kind of train
  {
    regex: r('(?:only\\s)?long-?distance(?:\\strains?)?(?:\\sonly)?|only\\s(?:ICE|IC)|(?:by|with\\sthe|on\\sthe)\\sICE|high-?speed(?:\\strains?)?(?:\\sonly)?'),
    toValue: () => ({ kind: 'product', mode: 'fern' }),
  },
  {
    regex: r('(?:only\\s)?(?:regional|local)(?:\\strains?)?(?:\\sonly)?|Deutschlandticket|Deutschland-Ticket|D-Ticket|Germany\\sticket'),
    toValue: () => ({ kind: 'product', mode: 'nah' }),
  },
  // Discount cards: BahnCard (DB), Halbtax / GA (SBB), Vorteilscard (ÖBB)
  {
    regex: r('(?:BahnCard|BC)\\s?(25|50|100)|(no|without(?:\\sa(?:ny)?)?)\\s(?:BahnCard|discount(?:\\scard)?|discounts|railcard|Vorteilscard|Halbtax)'),
    toValue: (m) => ({ kind: 'discount', type: m[2] ? 'none' : (`bc${m[1]}` as 'bc25' | 'bc50' | 'bc100') }),
  },
  {
    regex: r('Halbtax(?:[-\\s]?(?:Abo|card|travelcard))?|half[-\\s]fare(?:\\s(?:card|travelcard))?'),
    toValue: () => ({ kind: 'discount', type: 'halbtax' }),
  },
  {
    regex: r('Generalabonnement|GA(?:[-\\s]?(?:Abo|card|travelcard))?|general\\stravelcard'),
    toValue: () => ({ kind: 'discount', type: 'ga' }),
  },
  // "Vorteilscard" alone is the Classic card; "Vorteilscard Youth" may still be typed after it.
  {
    regex: r('(?:ÖBB[-\\s])?Vorteilscard(?:\\s(Classic|Youth|Jugend|Senior|Family|Familie))?'),
    toValue: (m) => {
      const variant = m[1]?.toLowerCase();
      const type = variant === 'youth' || variant === 'jugend' ? 'vcjugend' : variant === 'senior' ? 'vcsenior' : variant === 'family' || variant === 'familie' ? 'vcfamily' : 'vc';
      return { kind: 'discount', type };
    },
    extendable: (m, pending) => !/\s\S+$/.test(m[0].replace(/^ÖBB[-\s]/i, '')) && /^\s?[a-z]{0,7}$/i.test(pending),
  },
  // Booking platform: "book with ÖBB", "on bahn.de", "through SBB"
  {
    regex: r('(?:with|on|via|at|through|using)\\s(?:the\\s)?(bahn\\.de|DB|Deutsche\\sBahn|SBB|sbb\\.ch|ÖBB|OEBB|oebb\\.at)'),
    toValue: (m) => ({ kind: 'platform', id: PLATFORM_WORDS[m[1].toLowerCase().replace(/\s/g, '')] }),
  },
];

