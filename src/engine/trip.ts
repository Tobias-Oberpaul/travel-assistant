// Combines the conversation facts with assumptions (nearest station, today, best offer).
import { STATION_BY_ID, type Station } from '../data/stations';
import type { Facts } from './conversation';
import { toIso, today } from './dates';
import { nearestStations, type NearbyStation, type Position } from './geo';
import { getPlan } from '../data/transitous';
import { AROUND_LEAD, offersFromItineraries, pickOffer, type Offer, type OfferOptions, type OfferPick } from './offers';
import { DEFAULT_PLATFORM, platformForCountries, type PlatformId } from './platforms';
import type { TimeRole } from './types';

export type PositionSource = 'gps' | 'simulated';
/** Proposed start when no location is available. */
export const SIMULATED_START = 'munchen-hbf';

export interface Trip {
  start?: { station: Station; source: 'said' | PositionSource; km?: number };
  /** Nearest stations to the position, excluding the destination city. */
  nearby: NearbyStation[];
  ziel?: Station;
  via: Station[];
  date: { iso: string; source: 'said' | 'default' };
  time?: { minutes: number; role: TimeRole; source: 'said' | 'offer' };
  options: OfferOptions;
  /** Where the connections are booked: the said platform, else by route (see `platformForCountries`). */
  platform: { id: PlatformId; source: 'said' | 'route' | 'default' };
  /** Platforms a discount was stated for (see `Facts.discountSaid`). */
  discountSaid: PlatformId[];
  offers: Offer[];
  pick: OfferPick | null;
  /** State of the timetable request; `none` until start and destination are known. */
  offersStatus: 'none' | 'loading' | 'ready' | 'error';
  offersError?: string;
}

export function buildTrip(facts: Facts, position: Position | null, positionSource: PositionSource | null, now = new Date()): Trip {
  const ziel = facts.ziel ? STATION_BY_ID.get(facts.ziel) : undefined;
  const saidStart = facts.start ? STATION_BY_ID.get(facts.start) : undefined;
  const via = facts.via.map((id) => STATION_BY_ID.get(id)).filter((s): s is Station => !!s);

  const options: OfferOptions = { travellers: facts.travellers };
  for (const v of Object.values(facts.options)) {
    if (!v) continue;
    if (v.kind === 'transfers') options.maxTransfers = v.max;
    if (v.kind === 'class') options.travelClass = v.n;
    if (v.kind === 'product') options.product = v.mode;
    if (v.kind === 'pace') options.pace = v.mode;
    if (v.kind === 'platform') options.platform = v.id;
  }

  // Without a real location (simulated), the obvious default is the main station, not
  // whichever stop happens to be closest to the simulated point.
  const fallback = STATION_BY_ID.get(SIMULATED_START);
  const nearby = positionSource === 'simulated' && fallback && fallback.city !== ziel?.city
    ? [{ station: fallback, km: 0 }]
    : position ? nearestStations(position, 3, new Set(ziel ? [ziel.city] : [])) : [];
  const start: Trip['start'] = saidStart
    ? { station: saidStart, source: 'said' }
    : nearby[0] && positionSource
      ? { station: nearby[0].station, source: positionSource, km: nearby[0].km }
      : undefined;

  // Booking platform: said, else by the countries of the route (needs start and destination), else bahn.de.
  const saidPlatform = options.platform;
  const auto: PlatformId = start && ziel ? platformForCountries([start.station, ...via, ziel].map((s) => s.country ?? 'DE')) : DEFAULT_PLATFORM;
  options.platform = saidPlatform ?? auto;
  const platform: Trip['platform'] = { id: options.platform, source: saidPlatform ? 'said' : auto === DEFAULT_PLATFORM ? 'default' : 'route' };

  const date: Trip['date'] = facts.date ? { iso: facts.date, source: 'said' } : { iso: toIso(today()), source: 'default' };
  const isToday = date.iso === toIso(today());
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + 5;

  // One request per question: around the said time, otherwise from now (today) or from 07:00.
  // "Now" is rounded to 15 minutes so the request is not repeated on every render.
  let offers: Offer[] = [];
  let offersStatus: Trip['offersStatus'] = 'none';
  let offersError: string | undefined;
  if (start && ziel && start.station.id !== ziel.id) {
    // A said departure time is searched from a little earlier, so "gegen 18:00" also finds 17:55.
    const anchor = facts.time
      ? facts.time.minutes - (facts.time.role === 'ankunft' ? 0 : AROUND_LEAD)
      : isToday ? Math.ceil(nowMinutes / 15) * 15 : 7 * 60;
    const plan = getPlan({
      from: start.station,
      to: ziel,
      iso: date.iso,
      minutes: Math.max(0, Math.min(anchor, 23 * 60 + 45)),
      arriveBy: facts.time?.role === 'ankunft',
      maxTransfers: options.maxTransfers,
      product: options.product,
      pace: options.pace,
    });
    offersStatus = plan.status;
    if (plan.status === 'ready') offers = offersFromItineraries(date.iso, plan.itineraries);
    if (plan.status === 'error') offersError = plan.message;
    // The earlier search start must not bring back trains that have already left.
    if (isToday) offers = offers.filter((o) => o.dep >= nowMinutes - 5);
  }
  let pick: OfferPick | null;
  let time: Trip['time'];

  if (facts.time) {
    time = { ...facts.time, source: 'said' };
    pick = pickOffer(offers, time.role === 'ankunft' ? { arriveBy: time.minutes } : { departAround: time.minutes });
  } else {
    pick = pickOffer(offers, { departAfter: isToday ? nowMinutes : 0 });
    if (pick) time = { minutes: pick.best.dep, role: 'abfahrt', source: 'offer' };
  }

  return { start, nearby, ziel, via, date, time, options, platform, discountSaid: facts.discountSaid ?? [], offers, pick, offersStatus, offersError };
}

/**
 * Connections of the same trip from another time (minutes), for "Frühere / Spätere
 * Verbindungen". Uses the same request as `buildTrip`, only shifted, so answers are cached.
 */
export function offersAt(trip: Trip, minutes: number): { status: 'loading' | 'ready' | 'error'; offers: Offer[] } {
  if (!trip.start || !trip.ziel || !trip.time) return { status: 'ready', offers: [] };
  const plan = getPlan({
    from: trip.start.station,
    to: trip.ziel,
    iso: trip.date.iso,
    minutes: Math.max(0, Math.min(minutes, 23 * 60 + 45)),
    arriveBy: trip.time.role === 'ankunft',
    maxTransfers: trip.options.maxTransfers,
    product: trip.options.product,
    pace: trip.options.pace,
  });
  if (plan.status !== 'ready') return { status: plan.status, offers: [] };
  return { status: 'ready', offers: offersFromItineraries(trip.date.iso, plan.itineraries) };
}
