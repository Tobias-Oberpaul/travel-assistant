// Recognition corpus for both languages: run with `npm run test:lang`.
// For every sentence it prints the recognized tags (kind, value, role) and the merged facts, and
// compares them with the expected output in scripts/lang-corpus.expected.json. `--update` writes the
// current output as the new expectation (only after checking the differences by hand).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMessage, mergeFacts, EMPTY_FACTS } from '../src/engine/conversation';
import { complete } from '../src/engine/autocomplete';
import { correctStations } from '../src/dictation/correct';
import { setLang, type Lang } from '../src/i18n/lang';

// "Today" is fixed to the day the expectations were recorded (Saturday, 2026-12-19, noon local
// time), so "morgen", "Freitag" and "24.12." give the same dates on every day and in every time
// zone. Observation (2026-12-20, 00:07 CET): with the real clock, 12 date cases differed after
// midnight. The engine reads the clock only when called, so replacing Date here is early enough.
const FIXED_NOW = new Date(2026, 11, 19, 12, 0).getTime();
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args: ConstructorParameters<typeof Date> | []) {
    if (args.length === 0) super(FIXED_NOW);
    else super(...(args as ConstructorParameters<typeof Date>));
  }
  static now() {
    return FIXED_NOW;
  }
} as DateConstructor;

const DE = [
  'Morgen um 9 von Berlin nach München',
  'Am Freitag von Hamburg nach Wien, ankommen bis 18 Uhr',
  'Zu zweit mit meiner Tochter (8) nach Köln, ohne Umstieg',
  'morgen um 9 von München nach Berlin, zu zweit',
  'übermorgen gegen 18:00 nach Frankfurt',
  'am 24.12. um 7:30 von Hamburg über Hannover nach Köln',
  'nächsten Samstag abends nach Leipzig',
  'heute nachmittag von Weilheim nach Augsburg',
  'mit meiner Frau und 2 Kindern (6 und 9) nach Dresden',
  'mit meiner Familie nach Rostock',
  'allein, keine Ermäßigung, 1. Klasse',
  'nicht allein',
  'BahnCard 50 und 2. Klasse',
  'mit Halbtax nach Zürich',
  'Vorteilscard Jugend nach Salzburg',
  'maximal ein Umstieg, entspannt umsteigen',
  'nur Nahverkehr mit dem Deutschlandticket',
  'knappe Umstiege, so schnell wie möglich',
  'Ich muss spätestens um 14 Uhr in Stuttgart sein',
  'um 9 losfahren, um 14:00 in Nürnberg ankommen',
  'Weilheim',
  'von Hof nach Essen',
  'zum Essen nach Halle',
  'über ÖBB buchen',
  'am 3. Januar um 15 Uhr nach Paris',
  'auch mit Umstieg',
  '2 Erwachsene und 1 Kind',
  'drei Senioren und ein Kind (4)',
  'mit dem ICE nach Bremen',
  'Ankunft um 12:00',
  'zu zweit',
  'zu dritt mit meiner Frau und meinem Sohn (10)',
  '1 Erwachsener und 1 Kind',
  '2 Erwachsene und 1 Kind',
];

const EN = [
  'Tomorrow at 9 from Berlin to Munich',
  'On Friday from Hamburg to Vienna, arriving by 6 pm',
  'Two of us with my daughter (8) to Cologne, no transfers',
  'tomorrow at 9am from Munich to Berlin, two of us',
  'the day after tomorrow around 18:00 to Frankfurt',
  'on 24 December at 7:30 from Hamburg via Hanover to Cologne',
  'on 24/12 at 7.30 am from Hamburg via Hannover to Köln',
  'next Saturday in the evening to Leipzig',
  'today in the afternoon from Weilheim to Augsburg',
  'with my wife and 2 children (6 and 9) to Dresden',
  'with my family to Rostock',
  'just me, no discount, first class',
  'not alone',
  'BahnCard 50 and second class',
  'with Halbtax to Zurich',
  'Vorteilscard Youth to Salzburg',
  'at most one change, relaxed transfers',
  'regional trains only with the Deutschlandticket',
  'tight connections, as fast as possible',
  'I need to be in Stuttgart by 2 pm',
  'leave at 9, arrive in Nuremberg at 14:00',
  'Weilheim',
  'from Hof to Essen',
  'book with ÖBB',
  'on January 3 at 3 pm to Paris',
  'changes are fine',
  '2 adults and 1 child',
  'three seniors and a child (4)',
  'with the ICE to Bremen',
  'arrival at 12:00',
  'Munich to Berlin tomorrow at noon',
  'from Munich Central Station to Prague',
  'a direct train to Vienna on Monday',
  'me and my husband to Milan the day after tomorrow',
  'this weekend to Copenhagen',
  // Texts the answer buttons send (assistant.ts): each must be understood.
  'Yes, from München Hbf',
  'on 22 Dec',
  'at 09:30',
  'also with changes',
  'relaxed transfers',
  'tight connections',
  'no changes',
  'second class',
  'first class',
  '2 adults and 3 children',
  'no discount',
  'Vorteilscard Youth',
  'GA',
  'to Berlin Hbf',
  'the day after tomorrow',
  'from Hamburg Hbf',
  'two of us',
  '1 adult and 1 child',
  // The travellers dialog's message ("[2 people (27–64)] with [BahnCard 50]") carries its own tags.
];

const COMPLETE: Record<Lang, string[]> = {
  de: ['von ', 'nach Ber', 'morgen um 9 von Mün', 'Ankunf', 'Freit', 'Direktv'],
  en: ['from ', 'to Ber', 'tomorrow at 9 from Mun', 'arriv', 'Frid', 'Vien'],
};

const DICTATION: Record<Lang, string[]> = {
  de: ['morgen nach Mönchen', 'von Hamburk nach Berlin'],
  en: ['tomorrow to Munik', 'from Hamburk to Berlin'],
};

function describe(lang: Lang, text: string) {
  setLang(lang);
  const { entities } = parseMessage(text);
  const tags = entities.map((e) => `${e.source} → ${JSON.stringify(e.value)}${e.role ? ` (${e.role})` : ''}`);
  const { facts } = mergeFacts(EMPTY_FACTS, entities);
  return { tags, facts };
}

const out: Record<string, unknown> = {};
for (const [lang, list] of [['de', DE], ['en', EN]] as const) {
  for (const s of list) out[`${lang}: ${s}`] = describe(lang, s);
  for (const s of COMPLETE[lang]) {
    setLang(lang);
    const r = complete(s, '');
    out[`${lang} complete: ${s}`] = r ? r.items.slice(0, 3).map((i) => i.text) : null;
  }
  for (const s of DICTATION[lang]) {
    setLang(lang);
    out[`${lang} dictation: ${s}`] = correctStations(s);
  }
}

const file = 'scripts/lang-corpus.expected.json'; // run from the project root (npm run test:lang)
const update = process.argv.includes('--update');
let expected: Record<string, unknown> = {};
try {
  expected = JSON.parse(readFileSync(file, 'utf8'));
} catch {
  /* first run */
}
// Dates depend on today: compare them relative to today by replacing ISO dates with day offsets.
const today = new Date();
today.setHours(0, 0, 0, 0);
const relative = (v: unknown) =>
  JSON.stringify(v).replace(/\d{4}-\d{2}-\d{2}/g, (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `D${Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000)}`;
  });
let failed = 0;
for (const [k, v] of Object.entries(out)) {
  if (!(k in expected)) {
    console.log(`NEW  ${k}\n     ${relative(v)}`);
    continue;
  }
  if (relative(v) !== relative(expected[k])) {
    failed++;
    console.log(`DIFF ${k}\n  was ${relative(expected[k])}\n  now ${relative(v)}`);
  }
}
if (process.argv.includes('--show')) {
  for (const [k, v] of Object.entries(out)) {
    const o = v as { tags?: string[] } | string[] | string | null;
    const shown = o && typeof o === 'object' && 'tags' in o ? (o.tags as string[]).map((t) => t.replace(/\{"kind":"(\w+)",?/, '$1 ').replace(/"/g, '').replace(/}/, '')).join(' | ') : JSON.stringify(o);
    if (k.startsWith(process.argv[process.argv.indexOf('--show') + 1] ?? '')) console.log(`${k}\n    ${shown}`);
  }
}
if (update) {
  writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
  console.log(`Wrote ${Object.keys(out).length} expectations.`);
} else console.log(failed ? `${failed} difference(s).` : `All ${Object.keys(out).length} cases as expected.`);
process.exit(failed && !update ? 1 : 0);
