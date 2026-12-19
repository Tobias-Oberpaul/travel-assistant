// Hand-over to the booking platform (bahn.de, SBB or ÖBB). Only links; no platform interface is
// called, real fares are shown on the platform.
//  - bahn.de: opens the connection search with start, destination, departure time, class and
//    (where the codes are known) travellers prefilled.
//  - SBB and ÖBB: open the start page of the ticket shop. Unknown: the URL parameters of both shops
//    are not documented publicly (ÖBB offers partners a parameterised link without publishing it),
//    so nothing is prefilled; see `booking.decision-platforms.md`.
import type { Station } from '../data/stations';
import type { Offer, OfferOptions } from './offers';
import { DEFAULT_PLATFORM, PLATFORMS, type PlatformId } from './platforms';
import { cardFor, type TravellerGroup } from './travellers';

const BASE = 'https://www.bahn.de/buchung/fahrplan/suche';
/** Start pages of the other shops, opened without prefilled data. */
const SHOP_URL: Record<Exclude<PlatformId, 'db'>, string> = {
  sbb: 'https://www.sbb.ch/de',
  oebb: 'https://shop.oebbtickets.at/de/ticket',
};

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
  if (platform !== 'db') return { url: SHOP_URL[platform], platform, routePrefilled: false, travellersPrefilled: false };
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
  return { url: `${BASE}#${hash}`, platform, routePrefilled: true, travellersPrefilled: r !== null };
}
