// Station catalogue: hand-curated large cities (aliases, "Alle Bahnhöfe") plus every German
// passenger station from open data. Recognition, completion and pickers all use this list.
import { L } from '../i18n/lang';
import DE_DATA from './stations-de.json';

export type StationType = 'hbf' | 'station' | 'city';

export interface Station {
  id: string;
  name: string;
  city: string;
  type: StationType;
  lat: number;
  lon: number;
  /**
   * Smaller places are only recognised in free text after a direction word ("von Weilheim"),
   * because many town names are also ordinary words ("Hof", "Essen").
   */
  minor?: boolean;
  /** DB station number (EVA), used for bahn.de booking links. */
  eva?: string;
  /** UIC station number, used for SBB booking links (differs from the EVA for German stations). */
  uic?: string;
  /** Name is also a common noun ("Essen", "Halle", "Hof"): needs "von/nach/…" right before it. */
  ambiguous?: boolean;
  /** Additional spellings that should be recognised in free text. */
  aliases?: string[];
  /** ISO country code; missing means Germany (all stations of the open data). */
  country?: string;
}

type Extra = [name: string, lat: number, lon: number];

interface CitySeed {
  city: string;
  lat: number;
  lon: number;
  aliases?: string[];
  hbfName?: string;
  extra?: Extra[];
  /** Missing means Germany. */
  country?: string;
  /** UIC number of the main station (SBB links). */
  uic?: string;
}

// Large cities: recognised anywhere in the text, with an "Alle Bahnhöfe" entry.
const CITY_SEEDS: CitySeed[] = [
  { city: 'München', lat: 48.140, lon: 11.558, aliases: ['Muenchen', 'Munich'], extra: [['München Ost', 48.127, 11.605], ['München-Pasing', 48.150, 11.461], ['München Flughafen', 48.354, 11.785]] },
  { city: 'Berlin', lat: 52.525, lon: 13.369, extra: [['Berlin Südkreuz', 52.475, 13.365], ['Berlin Ostbahnhof', 52.510, 13.435], ['Berlin Gesundbrunnen', 52.549, 13.389], ['Berlin-Spandau', 52.534, 13.197], ['Berlin Flughafen BER', 52.364, 13.510]] },
  { city: 'Hamburg', lat: 53.553, lon: 10.007, extra: [['Hamburg-Altona', 53.552, 9.935], ['Hamburg Dammtor', 53.561, 9.990], ['Hamburg-Harburg', 53.456, 9.991]] },
  { city: 'Köln', lat: 50.943, lon: 6.959, aliases: ['Koeln', 'Cologne'], extra: [['Köln Messe/Deutz', 50.941, 6.975], ['Köln/Bonn Flughafen', 50.879, 7.122]] },
  { city: 'Frankfurt', lat: 50.107, lon: 8.663, aliases: ['Frankfurt am Main', 'Frankfurt (Main)'], hbfName: 'Frankfurt (Main) Hbf', extra: [['Frankfurt (Main) Süd', 50.099, 8.686], ['Frankfurt Flughafen Fernbf', 50.053, 8.570]] },
  { city: 'Stuttgart', lat: 48.784, lon: 9.182, extra: [['Stuttgart Flughafen/Messe', 48.690, 9.193]] },
  { city: 'Düsseldorf', lat: 51.220, lon: 6.794, aliases: ['Duesseldorf'], extra: [['Düsseldorf Flughafen', 51.292, 6.787]] },
  { city: 'Leipzig', lat: 51.345, lon: 12.382 },
  { city: 'Dresden', lat: 51.040, lon: 13.732, extra: [['Dresden-Neustadt', 51.065, 13.741]] },
  { city: 'Hannover', lat: 52.377, lon: 9.742, extra: [['Hannover Messe/Laatzen', 52.316, 9.804]] },
  { city: 'Nürnberg', lat: 49.446, lon: 11.082, aliases: ['Nuernberg'] },
  { city: 'Bremen', lat: 53.083, lon: 8.814 },
  { city: 'Dortmund', lat: 51.518, lon: 7.459 },
  { city: 'Essen', lat: 51.451, lon: 7.014 },
  { city: 'Mannheim', lat: 49.480, lon: 8.470 },
  { city: 'Karlsruhe', lat: 48.994, lon: 8.400 },
  { city: 'Augsburg', lat: 48.365, lon: 10.886 },
  { city: 'Freiburg', lat: 47.998, lon: 7.842, hbfName: 'Freiburg (Breisgau) Hbf' },
  { city: 'Münster', lat: 51.957, lon: 7.635, aliases: ['Muenster'], hbfName: 'Münster (Westf) Hbf' },
  { city: 'Bonn', lat: 50.732, lon: 7.097 },
  { city: 'Mainz', lat: 50.001, lon: 8.259 },
  { city: 'Würzburg', lat: 49.802, lon: 9.936, aliases: ['Wuerzburg'] },
  { city: 'Regensburg', lat: 49.012, lon: 12.100 },
  { city: 'Ulm', lat: 48.400, lon: 9.983 },
  { city: 'Kassel', lat: 51.313, lon: 9.447, hbfName: 'Kassel-Wilhelmshöhe' },
  { city: 'Erfurt', lat: 50.973, lon: 11.039 },
  { city: 'Rostock', lat: 54.078, lon: 12.131 },
  { city: 'Kiel', lat: 54.315, lon: 10.132 },
  { city: 'Lübeck', lat: 53.868, lon: 10.669, aliases: ['Luebeck'] },
  { city: 'Heidelberg', lat: 49.404, lon: 8.676 },
  { city: 'Bielefeld', lat: 52.029, lon: 8.533 },
  { city: 'Göttingen', lat: 51.537, lon: 9.927, aliases: ['Goettingen'] },
  { city: 'Halle', lat: 51.478, lon: 11.987, hbfName: 'Halle (Saale) Hbf' },
  { city: 'Wien', lat: 48.185, lon: 16.376, hbfName: 'Wien Hbf', country: 'AT', uic: '8103000' },
  { city: 'Zürich', lat: 47.378, lon: 8.540, aliases: ['Zuerich'], hbfName: 'Zürich HB', country: 'CH', uic: '8503000' },
  { city: 'Salzburg', lat: 47.813, lon: 13.046, country: 'AT', uic: '8100002' },
  { city: 'Basel', lat: 47.547, lon: 7.590, hbfName: 'Basel SBB', country: 'CH', uic: '8500010' },
  { city: 'Amsterdam', lat: 52.379, lon: 4.900, hbfName: 'Amsterdam Centraal', country: 'NL' },
  { city: 'Paris', lat: 48.877, lon: 2.359, hbfName: 'Paris Est', country: 'FR' },
];

// All German stations come from open data (stations-de.json, generated once from the Trainline
// station database, ODbL 1.0): [name, lat, lon, EVA, UIC]. Foreign destinations are listed here as
// name|lat|lon|city (optional)|country|UIC number (optional).
const FOREIGN = `
Innsbruck Hbf|47.263|11.401||AT|8100108
Linz (Donau) Hbf|48.290|14.292|Linz|AT
Graz Hbf|47.072|15.418||AT|8100173
Bregenz|47.503|9.739||AT|8100090
Praha hl.n.|50.083|14.435|Prag|CZ
København H|55.673|12.565|Kopenhagen|DK
Bruxelles-Midi|50.836|4.336|Brüssel|BE
Luxembourg|49.600|6.134|Luxemburg|LU
Strasbourg|48.585|7.734|Straßburg|FR
Bern|46.949|7.439||CH
Milano Centrale|45.486|9.204|Mailand|IT
Verona Porta Nuova|45.429|10.982|Verona|IT
Venezia Santa Lucia|45.441|12.321|Venedig|IT
Bolzano/Bozen|46.497|11.358|Bozen|IT
Warszawa Centralna|52.229|21.003|Warschau|PL
Budapest-Keleti|47.500|19.084|Budapest|HU
`;

/**
 * English names of cities whose German name differs. They are extra spellings for recognition in
 * both languages (no German sentence uses them), plus "Munich Central Station" style names.
 */
export const CITY_EN: Record<string, string> = {
  München: 'Munich', Köln: 'Cologne', Nürnberg: 'Nuremberg', Hannover: 'Hanover', Wien: 'Vienna', Zürich: 'Zurich',
  Prag: 'Prague', Kopenhagen: 'Copenhagen', Brüssel: 'Brussels', Mailand: 'Milan', Venedig: 'Venice', Warschau: 'Warsaw',
  Bozen: 'Bolzano', Luxemburg: 'Luxembourg', Straßburg: 'Strasbourg',
};

/** English spellings of a main station: "Munich Central Station", "Cologne main station", "Vienna Hbf". */
const englishHbf = (names: string[]) => names.flatMap((n) => [`${n} Central Station`, `${n} Central`, `${n} main station`, `${n} Hbf`, `${n} Hauptbahnhof`]);

/** Short names people use for stations whose official name is longer. */
const ALIASES: Record<string, string> = {
  'Germering-Unterpfaffenhofen': 'Germering',
  'Grafing Bahnhof': 'Grafing',
  'Prien am Chiemsee': 'Prien',
  'Lindau-Insel': 'Lindau',
  'Friedrichshafen Stadt': 'Friedrichshafen',
  'Schwäbisch Hall-Hessental': 'Schwäbisch Hall',
  'Limburg Süd': 'Limburg',
  'Leverkusen Mitte': 'Leverkusen',
  'Siegburg/Bonn': 'Siegburg',
  'Norddeich Mole': 'Norddeich',
  'Westerland (Sylt)': 'Sylt',
  'Ostseebad Binz': 'Binz',
  'Plauen (Vogtl) ob Bf': 'Plauen',
  'Lutherstadt Wittenberg Hbf': 'Wittenberg',
  'Jena Paradies': 'Jena',
};

function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** "Weilheim (Oberbay)" → "Weilheim", "Kempten (Allgäu) Hbf" → "Kempten". */
function cityOf(name: string): string {
  return name.replace(/\s*Hbf$/, '').replace(/\s*\(.*\)\s*/, ' ').trim();
}

function buildMajor(seed: CitySeed): Station[] {
  const hbfName = seed.hbfName ?? `${seed.city} Hbf`;
  const en = CITY_EN[seed.city];
  const cityAliases = [...(seed.aliases ?? []), ...(en && !seed.aliases?.includes(en) ? [en] : [])];
  return [
    {
      id: slug(hbfName),
      name: hbfName,
      city: seed.city,
      type: 'hbf',
      lat: seed.lat,
      lon: seed.lon,
      aliases: [`${seed.city} Hauptbahnhof`, `${seed.city} Hbf`, ...englishHbf([seed.city, ...(en ? [en] : [])])],
      country: seed.country,
      uic: seed.uic,
    },
    ...(seed.extra ?? []).map<Station>(([name, lat, lon]) => ({
      id: slug(name),
      name,
      city: seed.city,
      type: 'station',
      lat,
      lon,
      country: seed.country,
      // "München Flughafen" → "Munich Airport", "Frankfurt Flughafen Fernbf" → "Frankfurt Airport"
      ...(/Flughafen/.test(name) ? { aliases: [`${en ?? seed.city} Airport`] } : {}),
    })),
    { id: `city-${slug(seed.city)}`, name: seed.city, city: seed.city, type: 'city', lat: seed.lat, lon: seed.lon, aliases: cityAliases, country: seed.country },
  ];
}

const DE_STATIONS = DE_DATA as [name: string, lat: number, lon: number, eva: string, uic: string][];

const isHbf = (name: string) => /\bHbf\b|Hauptbahnhof/.test(name);
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos((a.lat * Math.PI) / 180));

/** Smaller place from the open data or the foreign list: needs a direction word in free text. */
function buildMinor(name: string, lat: number, lon: number, eva: string | undefined, majorCities: string[], explicitCity?: string, country?: string, uic?: string): Station {
  // "München-Pasing", "Frankfurt(Main)Süd" belong to the large city; others get their own city.
  const major = majorCities.find((c) => name === c || name.startsWith(`${c} `) || name.startsWith(`${c}-`) || name.startsWith(`${c}(`));
  const city = explicitCity ?? ALIASES[name] ?? major ?? cityOf(name);
  const aliases = new Set([major ? '' : city, name.replace(/\s*Hbf$/, ''), ALIASES[name] ?? '']);
  if (/ Hbf$/.test(name)) aliases.add(`${city} Hauptbahnhof`);
  const en = CITY_EN[city];
  if (en && !major) {
    aliases.add(en);
    if (isHbf(name) || explicitCity) for (const a of englishHbf([en])) aliases.add(a);
  }
  aliases.delete(name);
  aliases.delete('');
  return { id: slug(name), name, city, type: isHbf(name) ? 'hbf' : 'station', lat, lon, eva, minor: true, aliases: [...aliases], country, uic };
}

/** Town names that are also ordinary words need "von/nach/…" right before them. */
const AMBIGUOUS_CITIES = new Set(['Essen', 'Halle', 'Hof', 'Weiden', 'Leer', 'Lauf', 'Werden', 'Kirchen', 'Linden', 'Au', 'Gera', 'Mainz-Kastel']);

export const STATIONS: Station[] = (() => {
  const majors = CITY_SEEDS.flatMap(buildMajor);
  const majorCities = CITY_SEEDS.map((c) => c.city).sort((a, b) => b.length - a.length);
  // Give the hand-curated stations their real EVA number and position: same name, otherwise
  // the closest open-data station within 1.5 km with a similar name.
  const byName = new Map(DE_STATIONS.map((d) => [d[0], d]));
  const used = new Set<string>();
  for (const s of majors) {
    if (s.type === 'city') continue;
    let d = byName.get(s.name);
    if (!d) {
      const near = DE_STATIONS.filter((x) => km({ lat: x[1], lon: x[2] }, s) < 1.5).sort(
        (x, y) => km({ lat: x[1], lon: x[2] }, s) - km({ lat: y[1], lon: y[2] }, s),
      );
      d = near.find((x) => x[0].startsWith(s.city.slice(0, 5)) && isHbf(x[0]) === (s.type === 'hbf'));
    }
    if (d && !used.has(d[3])) {
      used.add(d[3]);
      Object.assign(s, { lat: d[1], lon: d[2], eva: d[3], uic: d[4] || undefined });
    }
  }
  const foreign = FOREIGN.trim()
    .split('\n')
    .map((line) => {
      const [name, lat, lon, city, country, uic] = line.split('|');
      return buildMinor(name, Number(lat), Number(lon), undefined, majorCities, city || undefined, country, uic || undefined);
    });
  const german = DE_STATIONS.filter((d) => !used.has(d[3])).map(([name, lat, lon, eva, uic]) => buildMinor(name, lat, lon, eva, majorCities, undefined, undefined, uic || undefined));

  const seen = new Set<string>();
  return [...majors, ...german, ...foreign]
    .filter((s) => !seen.has(s.id) && !!seen.add(s.id))
    .map((s) => (AMBIGUOUS_CITIES.has(s.city) ? { ...s, ambiguous: true } : s));
})();

export const STATION_BY_ID = new Map(STATIONS.map((s) => [s.id, s]));

/** The station a bare city mention resolves to (main station, like a human would assume). */
export function defaultStationForCity(city: string): Station | undefined {
  return STATIONS.find((s) => s.city === city && s.type === 'hbf') ?? STATIONS.find((s) => s.city === city && s.type !== 'city');
}

export function stationTypeLabel(station: Station): string {
  if (station.type === 'city') return L('Alle Bahnhöfe', 'All stations');
  if (station.type === 'hbf') return L('Hauptbahnhof', 'Central station');
  return L('Bahnhof', 'Station');
}

/** Spellings that may appear in free text, mapped to a station. */
export interface StationSpelling {
  text: string;
  station: Station;
}

export const STATION_SPELLINGS: StationSpelling[] = (() => {
  const byText = new Map<string, StationSpelling>();
  // When several stations share a spelling ("Hof"): its own name, then large cities, then the
  // main station, then names without a regional suffix ("Hof Hbf" before "Hof (Münstertal)").
  const score = (text: string, s: Station) =>
    (s.name.toLowerCase() === text.toLowerCase() ? 0 : 8) + (s.minor ? 4 : 0) + (s.type === 'hbf' ? 0 : 2) + (s.name.includes('(') ? 1 : 0);
  const add = (text: string, station: Station) => {
    const key = text.toLowerCase();
    const known = byText.get(key);
    if (!known || score(text, station) < score(text, known.station)) byText.set(key, { text, station });
  };
  for (const station of STATIONS) {
    const target = station.type === 'city' ? defaultStationForCity(station.city) ?? station : station;
    add(station.name, target);
    for (const alias of station.aliases ?? []) add(alias, target);
  }
  // Longest first so "Berlin Südkreuz" wins over "Berlin".
  return [...byText.values()].sort((a, b) => b.text.length - a.text.length);
})();

/** Most frequently requested destinations, used before anything is typed. */
export const POPULAR_IDS = ['berlin-hbf', 'hamburg-hbf', 'munchen-hbf', 'koln-hbf', 'frankfurt-main-hbf', 'leipzig-hbf'];
