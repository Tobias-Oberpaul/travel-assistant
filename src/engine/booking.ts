// Hand-over to the booking platform (bahn.de, SBB or ÖBB). Only links; no platform interface is
// called, real fares are shown on the platform.
//  - bahn.de: opens the connection search with start, destination, departure time, class and
//    (where the codes are known) travellers prefilled.
//  - SBB: opens the connection search with start, destination, day and time prefilled (stations by
//    UIC number); without a UIC number it opens the start page.
//  - ÖBB: the ticket shop keeps its search internally, so there is no link into it. The link opens the
//    ÖBB timetable (Scotty) with start, destination, day and time; its connections lead to the shop.
//  See `booking.decision-platforms.md`.
import { L } from '../i18n/lang';
import type { Station } from '../data/stations';
import type { Offer, OfferOptions } from './offers';
import { DEFAULT_PLATFORM, PLATFORMS, type PlatformId } from './platforms';
import { cardFor, type TravellerGroup } from './travellers';

const BASE = 'https://www.bahn.de/buchung/fahrplan/suche';
/** SBB in the language of the tool (the site has /de and /en). */
const sbbBase = () => `https://www.sbb.ch/${L('de', 'en')}`;
const OEBB_TIMETABLE = 'https://fahrplan.oebb.at/bin/query.exe/dn';

/**
 * Traveller codes of the bahn.de search URL (`r=<type>:<discount>:<class>:<count>`, groups
 * separated by commas). Observation (tested on bahn.de, 2026-12-10): 8 = Kind 0–5, 9 = Kind 6–14,
 * 13 = Person 27–64, 16 = keine Ermäßigung, 17 = BahnCard 25 2. Klasse.
 * Unknown: codes for 15–26, 65+, BahnCard 50 and 100. Those travellers are not prefilled.
 */
const AGE_CODE: Partial<Record<TravellerGroup['age'], number>> = { baby: 8, kid: 9, adult: 13 };
const DISCOUNT_CODE: Record<string, [number, string]> = {
  none: [16, 'KLASSENLOS'],
  bc25: [17, 'KLASSE_2'],
};

const pad = (n: number) => String(n).padStart(2, '0');

function place(s: Station): { name: string; id: string; eva?: string } {
  const eva = s.eva;
  const raw = eva ? `A=1@O=${s.name}@L=${eva}@` : `O=${s.name}`;
  return { name: s.name, id: raw, eva };
}

function travellersParam(groups: TravellerGroup[], firstClass: boolean): string | null {
  const parts: string[] = [];
  for (const g of groups) {
    const card = cardFor(g, 'db') ?? 'none';
    if (firstClass && card !== 'none') return null; // only the 2nd-class BahnCard code is known
    const age = AGE_CODE[g.age];
    const discount = DISCOUNT_CODE[card];
    if (age === undefined || !discount) return null;
    parts.push(`${age}:${discount[0]}:${discount[1]}:${g.count}`);
  }
  return parts.join(',');
}

export interface BookingLink {
  url: string;
  platform: PlatformId;
  /** Start, destination and time were prefilled; otherwise they must be entered on the platform. */
  routePrefilled: boolean;
  /** Travellers and discounts were prefilled; otherwise they must be entered on the platform. */
  travellersPrefilled: boolean;
  /** What the user should know about this hand-over, shown in the note next to the connections. */
  note?: string;
}

const hhmm = (minutes: number, sep: string) => {
  const m = Math.max(0, Math.min(minutes, 23 * 60 + 59));
  return `${pad(Math.floor(m / 60))}${sep}${pad(m % 60)}`;
};

/**
 * Experiment (2026-12-19, on the user's request): a text fragment (`:~:text=`) asks the browser to
 * scroll to and mark the chosen connection on the platform page, here from its departure to its
 * arrival time ("09:54 … 14:05"). The browser removes it from the address before the page reads it,
 * so the platform's own parameters stay unchanged. Unknown: whether it finds the times on pages that
 * load their connections after the page itself (bahn.de); if not, the page opens as before.
 */
export function highlightDirective(offer: Offer): string {
  const time = (m: number) => encodeURIComponent(hhmm(((m % 1440) + 1440) % 1440, ':'));
  return `:~:text=${time(offer.dep)},${time(offer.arr)}`;
}

/**
 * Search time for platforms that repeat it as text above the list (SBB, ÖBB): one minute before the
 * departure. Observation (ÖBB timetable, 2026-12-19): with the departure itself, the first "10:16" on
 * the page was the request summary ("Zeit: 10:16"), so the highlight ran from there to the arrival
 * and marked a large block; one minute earlier, only the connection was marked, and it was still the
 * first in the list.
 */
const searchTime = (offer: Offer) => Math.max(0, offer.dep - 1);

/** SBB form encoding: spaces as "+", e.g. "Zürich+HB". */
const sbbText = (s: string) => encodeURIComponent(s).replace(/%20/g, '+');

/**
 * Observation (SBB search URL copied from sbb.ch, 2026-12-19):
 * `?stops=Zürich+HB_I8503000~München+Hbf_I8020347&day=2026-12-19&time=13_44&moment=dep&reduction=none`.
 * Unknown: the `reduction` values for Halbtax and GA, `moment` for arrival, travellers, via stops.
 * Without a UIC number for both stations the start page is opened.
 */
function sbbLink(from: Station, to: Station, iso: string, offer: Offer, opts: OfferOptions): BookingLink {
  const travellers = opts.travellers ?? [{ count: 1, age: 'adult' as const, discounts: [] }];
  const single = travellers.length === 1 && travellers[0].count === 1 && travellers[0].age !== 'baby' && travellers[0].age !== 'kid' && !cardFor(travellers[0], 'sbb');
  if (!from.uic || !to.uic) return { url: sbbBase(), platform: 'sbb', routePrefilled: false, travellersPrefilled: false };
  const stops = `${sbbText(from.name)}_I${from.uic}~${sbbText(to.name)}_I${to.uic}`;
  const url = `${sbbBase()}?stops=${stops}&day=${iso}&time=${hhmm(searchTime(offer), '_')}&moment=dep&reduction=none#${highlightDirective(offer)}`;
  return { url, platform: 'sbb', routePrefilled: true, travellersPrefilled: single };
}

/**
 * Observation (tested with a request on 2026-12-19): `query.exe/dn?S=<from>!&Z=<to>!&date=dd.mm.yyyy&time=hh:mm&timesel=depart&start=1`
 * answers with the connections of that day and a "Ticket und Preise" link per connection.
 * The ÖBB ticket shop itself (`shop.oebbtickets.at`) shows no search parameters in its address.
 * Unknown: whether the ticket link keeps travellers or cards; they are not passed.
 */
function oebbLink(from: Station, to: Station, iso: string, offer: Offer): BookingLink {
  const [y, m, d] = iso.split('-');
  // "!" asks for exactly this station. Observation (2026-12-19): without it, German names such as
  // "München Hbf" stopped at "Ihre Eingabe ist nicht eindeutig" and no connections were shown.
  const exact = (s: Station) => encodeURIComponent(`${s.name}!`);
  const url = `${OEBB_TIMETABLE}?S=${exact(from)}&Z=${exact(to)}&date=${d}.${m}.${y}&time=${hhmm(searchTime(offer), ':')}&timesel=depart&start=1#${highlightDirective(offer)}`;
  return {
    url,
    platform: 'oebb',
    routePrefilled: true,
    travellersPrefilled: false,
    note: L('ÖBB-Fahrplanauskunft, dort bei der Verbindung „Ticket und Preise“ wählen', 'ÖBB timetable; choose "Ticket und Preise" at the connection there'),
  };
}

/** Links of one offer for every platform, for the split button's menu; `opts.platform` is the preselected one. */
export function bookingLinks(
  from: Station,
  to: Station,
  iso: string,
  offer: Offer,
  opts: OfferOptions,
  discountSaid: PlatformId[],
): Record<PlatformId, BookingLink> {
  return Object.fromEntries(
    PLATFORMS.map((p) => [p.id, bookingLink(from, to, iso, offer, { ...opts, platform: p.id }, discountSaid.includes(p.id))]),
  ) as Record<PlatformId, BookingLink>;
}

/**
 * @param discountKnown a discount was stated for this platform. Otherwise the travellers are not
 *        prefilled: bahn.de would book "keine Ermäßigung" for someone who never said so.
 */
export function bookingLink(from: Station, to: Station, iso: string, offer: Offer, opts: OfferOptions, discountKnown = true): BookingLink {
  const platform = opts.platform ?? DEFAULT_PLATFORM;
  if (platform === 'sbb') return sbbLink(from, to, iso, offer, opts);
  if (platform === 'oebb') return oebbLink(from, to, iso, offer);
  const s = place(from);
  const z = place(to);
  const dep = Math.max(0, Math.min(offer.dep, 23 * 60 + 59));
  const r = !discountKnown ? null : opts.travellers ? travellersParam(opts.travellers, opts.travelClass === 1) : '13:16:KLASSENLOS:1';
  const params: [string, string][] = [
    ['sts', 'true'],
    ['so', s.name],
    ['zo', z.name],
    ['kl', opts.travelClass === 1 ? '1' : '2'],
    ...(r ? ([['r', r]] as [string, string][]) : []),
    ['soid', s.id],
    ['zoid', z.id],
    ['sot', 'ST'],
    ['zot', 'ST'],
    ...(s.eva ? ([['soei', s.eva]] as [string, string][]) : []),
    ...(z.eva ? ([['zoei', z.eva]] as [string, string][]) : []),
    ['hd', `${iso}T${pad(Math.floor(dep / 60))}:${pad(dep % 60)}:00`],
    ['hza', 'D'],
    ['ar', 'false'],
    ['s', 'true'],
    ['d', 'false'],
    ['hz', '[]'],
    ['fm', 'false'],
    ['bp', 'false'],
  ];
  // bahn.de reads these from the hash; keep ":" and "," readable, encode everything else.
  const hash = params
    .map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%3A/g, ':').replace(/%2C/g, ',')}`)
    .join('&');
  return { url: `${BASE}#${hash}${highlightDirective(offer)}`, platform, routePrefilled: true, travellersPrefilled: r !== null };
}
