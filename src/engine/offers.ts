// Connections from open timetable data (Transitous) and the "best offer" choice. No prices: open
// data has no fares, the real fare is shown on bahn.de via the booking link.
import { L } from '../i18n/lang';
import { minutesOn, type Itinerary, type Leg } from '../data/transitous';
import type { PlatformId } from './platforms';
import type { TravellerGroup } from './travellers';
import type { Pace } from './types';

export interface Offer {
  id: string;
  /** Minutes after midnight of the travel day; may exceed 24 h for arrivals after midnight. */
  dep: number;
  arr: number;
  duration: number;
  transfers: number;
  /** Trains and lines, e.g. "RE1 (4016) · ICE 506". */
  train: string;
  /** Contains real-time data. */
  realTime?: boolean;
  /** Rides for the expandable journey plan. */
  legs: Leg[];
}

export interface OfferOptions {
  maxTransfers?: number | null;
  travelClass?: 1 | 2;
  /** Defaults to one adult without discount. */
  travellers?: TravellerGroup[];
  product?: 'fern' | 'nah' | 'alle';
  pace?: Pace;
  /** Where the connection is booked; bahn.de when not set. */
  platform?: PlatformId;
}

export interface OfferConstraint {
  /** Earliest departure (minutes), e.g. "now". */
  departAfter?: number;
  /** Said departure time ("gegen 18:00"): trains shortly before it count too, like on bahn.de. */
  departAround?: number;
  /** Latest arrival (minutes). */
  arriveBy?: number;
}

export interface OfferPick {
  best: Offer;
  fastest: Offer;
  /** Offers around the best one, in departure order. */
  around: Offer[];
  /** No offer arrives by the requested time; `best` is the earliest arrival instead. */
  late?: boolean;
}

/** Minutes before a said departure time that still count: for the recommendation and for the list. */
const AROUND_PICK = 15;
const AROUND_LIST = 20;
/** The timetable request for a said departure time starts this much earlier. */
export const AROUND_LEAD = 30;

/** Train names with consecutive repeats merged: ["ICE 224", "ICE 224"] is one ride. */
const rides = (it: Itinerary) => it.legs.map((l) => l.name).filter((n, i, all) => n !== all[i - 1]);

/**
 * Transitous may return the same ride several times: identical itineraries, and one where the same
 * train is split at a stop with an interchange ("ICE 224 + ICE 224"). Observation (2026-12-19,
 * München Hbf → Köln Hbf, 20 Dec 13:20): three entries for one ICE 224. Per start, end and train
 * sequence only the one with the fewest transfers stays.
 */
function withoutRepeats(itineraries: Itinerary[]): Itinerary[] {
  const best = new Map<string, Itinerary>();
  for (const it of itineraries) {
    const key = `${it.startTime}|${it.endTime}|${rides(it).join('+')}`;
    const known = best.get(key);
    if (!known || it.transfers < known.transfers) best.set(key, it);
  }
  return [...best.values()];
}

/** Turns Transitous itineraries into offers on the travel day's minute scale. */
export function offersFromItineraries(iso: string, itineraries: Itinerary[]): Offer[] {
  return withoutRepeats(itineraries)
    .map((it) => {
      const dep = minutesOn(iso, it.startTime);
      const arr = minutesOn(iso, it.endTime);
      const id = `${it.startTime}|${it.endTime}|${it.legs.map((l) => l.name).join('+')}`;
      return {
        id,
        dep,
        arr,
        duration: arr - dep,
        transfers: it.transfers,
        train: it.legs.map((l) => l.name).join(' · '),
        realTime: it.realTime,
        legs: it.legs,
      };
    })
    .sort((a, b) => a.dep - b.dep || a.arr - b.arr);
}

/** Picks the best offer: a weighted balance of travel time, changes and a convenient time. */
export function pickOffer(offers: Offer[], c: OfferConstraint = {}): OfferPick | null {
  if (!offers.length) return null;

  if (c.arriveBy != null) {
    // The last trains that still arrive in time; the list shows arrivals around the requested time.
    const inTime = offers.filter((o) => o.arr <= c.arriveBy!);
    if (!inTime.length) {
      const earliest = offers.reduce((a, b) => (b.arr < a.arr ? b : a));
      const i = offers.indexOf(earliest);
      return { best: earliest, fastest: earliest, around: offers.slice(i, i + 3), late: true };
    }
    return choose(offers, inTime.slice(-3), c, 2);
  }

  if (c.departAround != null) {
    // "gegen 18:00" also means 17:55. The list starts a little before the time, the recommendation
    // may leave up to 15 minutes early.
    const t = c.departAround;
    const pool = offers.filter((o) => o.dep >= t - AROUND_PICK).slice(0, 6);
    if (!pool.length) return null;
    const first = offers.findIndex((o) => o.dep >= t - AROUND_LIST);
    return choose(offers, pool, c, 0, first);
  }

  let pool = offers.filter((o) => c.departAfter == null || o.dep >= c.departAfter);
  if (c.departAfter != null && c.departAfter > 0) pool = pool.slice(0, 6);
  if (!pool.length) return null;
  return choose(offers, pool, c, 1);
}

/** Best of `pool` plus a window of neighbouring offers (`before` earlier ones) for the list. */
function choose(offers: Offer[], pool: Offer[], c: OfferConstraint, before: number, listStart?: number): OfferPick {

  // Late or very early trips are rarely what people mean by "the best connection".
  const inconvenience = (o: Offer) => (o.dep < 6 * 60 ? 90 : 0) + (o.dep >= 20 * 60 ? 90 : 0) + (o.arr >= 23 * 60 ? 120 : 0);
  const score = (o: Offer) =>
    o.duration + o.transfers * 15 + inconvenience(o) +
    (c.arriveBy != null ? (c.arriveBy - o.arr) * 0.4 : 0) +
    // Someone asking for 17:00 wants to leave around 17:00, not hours later.
    (c.departAfter != null && c.departAfter > 0 ? (o.dep - c.departAfter) * 1.0 : 0) +
    // Softer than `departAfter`: "gegen 18:00" leaves room either way. Observation (Berlin → München,
    // 18:00): 1.0 recommended 17:55 with a change over the 32 min faster direct ICE at 18:36.
    (c.departAround != null ? Math.abs(o.dep - c.departAround) * 0.75 : 0);

  const best = pool.reduce((a, b) => (score(b) < score(a) ? b : a));
  const fastest = pool.reduce((a, b) => (b.duration < a.duration ? b : a));
  // List window: with a departure time it starts at the requested time, otherwise around the best
  // offer. The best offer is always part of the list.
  const anchor =
    listStart != null && listStart >= 0
      ? listStart
      : c.departAfter != null && c.departAfter > 0
        ? offers.indexOf(pool[0])
        : offers.indexOf(best) - before;
  const start = Math.max(0, anchor);
  const around = offers.slice(start, start + 4);
  if (!around.includes(best)) around.splice(3, 1, best);
  return { best, fastest, around };
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

export function transfersLabel(n: number): string {
  return n === 0 ? L('direkt', 'direct') : n === 1 ? L('1 Umstieg', '1 change') : L(`${n} Umstiege`, `${n} changes`);
}
