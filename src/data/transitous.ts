// Real timetable data from Transitous (https://transitous.org), a community-run MOTIS 2 instance
// based on open data (DELFI GTFS and others). Usage policy: open source, non-commercial, light on
// resources (< 720 routing requests per day), visible attribution. Requests are cached in memory
// and in sessionStorage, so re-renders and reloads do not repeat them.
import { L } from '../i18n/lang';
import { defaultStationForCity, type Station } from './stations';

const API = 'https://api.transitous.org/api';
const TIMEOUT_MS = 15_000;
/** Scale for the walking time between platforms, per chosen pace. */
const PACE_FACTOR = { effizient: 1, normal: 1.5, entspannt: 2 } as const;
const CACHE_PREFIX = 'transitous7:'; // bump when the query semantics change
const CACHE_TTL_MS = 30 * 60_000;

export const ATTRIBUTION_URL = 'https://transitous.org/sources/';

export interface PlanQuery {
  from: Station;
  to: Station;
  /** Local date and minutes after midnight the search refers to. */
  iso: string;
  minutes: number;
  arriveBy: boolean;
  maxTransfers?: number | null;
  product?: 'fern' | 'nah' | 'alle';
  pace?: 'effizient' | 'normal' | 'entspannt';
}

/** One train or bus ride of a connection. */
export interface Leg {
  mode: string;
  name: string;
  from: string;
  to: string;
  startTime: string;
  endTime: string;
  fromTrack?: string;
  toTrack?: string;
  /** Direction shown on the train ("nach Herrsching"). */
  headsign?: string;
  /** Stops between boarding and leaving. */
  stops: number;
  /** Line colour from the data (S-Bahn green …), without "#". */
  color?: string;
  realTime?: boolean;
  /** Walking right before this ride (transfer or way to the platform), in minutes / metres. */
  walkBefore?: { minutes: number; meters?: number };
}

export interface Itinerary {
  startTime: string;
  endTime: string;
  transfers: number;
  legs: Leg[];
  realTime: boolean;
}

export type PlanState =
  | { status: 'loading' }
  | { status: 'ready'; itineraries: Itinerary[] }
  | { status: 'error'; message: string };

// ------------------------------------------------------------------ store

const states = new Map<string, PlanState>();
const listeners = new Set<() => void>();
let version = 0;

const notify = () => {
  version++;
  listeners.forEach((l) => l());
};

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getVersion = () => version;

function readCache<T>(key: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return undefined;
    const { at, value } = JSON.parse(raw) as { at: number; value: T };
    return Date.now() - at < CACHE_TTL_MS ? value : undefined;
  } catch {
    return undefined;
  }
}

function writeCache(key: string, value: unknown) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // storage full or disabled: memory cache still works
  }
}

async function getJson(path: string, params: Record<string, string>): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ stops

/**
 * Stations are passed as coordinates (real positions from open data). Observation: geocoding
 * returned single platforms from foreign datasets (e.g. "Berlin Hbf" as an Austrian platform id),
 * so "ohne Umstieg" found nothing although direct ICEs exist. "Alle Bahnhöfe" uses the main station.
 */
function resolvePlace(station: Station): Promise<string> {
  const s = station.type === 'city' ? (defaultStationForCity(station.city) ?? station) : station;
  return Promise.resolve(`${s.lat},${s.lon}`);
}

// ------------------------------------------------------------------ plan

// Everything bookable via bahn.de: rail and local transport, but no long-distance coaches
// (FlixBus etc.), which bahn.de cannot sell.
const MODES = {
  fern: 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL',
  nah: 'REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN,SUBWAY,TRAM,BUS,FERRY',
  alle: 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN,SUBWAY,TRAM,BUS,FERRY',
} as const;

const localDate = (iso: string, minutes: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minutes);
};

export function queryKey(q: PlanQuery): string {
  return [q.from.id, q.to.id, q.iso, q.minutes, q.arriveBy ? 'a' : 'd', q.maxTransfers ?? '', q.product ?? '', q.pace ?? 'normal'].join('|');
}

interface ApiLeg {
  mode: string;
  startTime: string;
  endTime: string;
  displayName?: string;
  routeShortName?: string;
  from: { name: string; track?: string; scheduledTrack?: string };
  to: { name: string; track?: string; scheduledTrack?: string };
  realTime?: boolean;
  headsign?: string;
  routeColor?: string;
  intermediateStops?: unknown[];
  duration?: number;
  distance?: number;
}

function legName(l: ApiLeg): string {
  if (l.displayName) return l.displayName;
  if (l.routeShortName) return l.routeShortName;
  return l.mode === 'BUS' ? 'Bus' : l.mode;
}

async function fetchPlan(q: PlanQuery): Promise<Itinerary[]> {
  const [fromPlace, toPlace] = await Promise.all([resolvePlace(q.from), resolvePlace(q.to)]);
  const params: Record<string, string> = {
    fromPlace,
    toPlace,
    time: localDate(q.iso, q.minutes).toISOString(),
    arriveBy: String(q.arriveBy),
    numItineraries: '6',
    detailedTransfers: 'false',
    detailedLegs: 'false',
    language: 'de',
  };
  // Transfer times come from the station data (walking between platforms, e.g. S-Bahn tief →
  // Gleis 23). `transferTimeFactor` scales them with that distance instead of adding a flat buffer.
  // Observation (München → Berlin): factor 1.0 left 6 min to the ICE, 1.5 matched bahn.de's
  // S8 + ICE 722, 2.0 picked the S-Bahn one run earlier with 11–13 min.
  params.transferTimeFactor = String(PACE_FACTOR[q.pace ?? 'normal']);
  if (q.maxTransfers != null) params.maxTransfers = String(q.maxTransfers);
  params.transitModes = MODES[q.product ?? 'alle'];

  const data = (await getJson('/v5/plan', params)) as {
    itineraries?: { startTime: string; endTime: string; transfers: number; legs: ApiLeg[] }[];
  };
  return (data.itineraries ?? []).map((it) => {
    const legs = it.legs.filter((l) => l.mode !== 'WALK' && l.mode !== 'BIKE');
    // Walks between two rides are transfers; the first and last walk only reach the station.
    const walkBefore = (l: ApiLeg) => {
      const i = it.legs.indexOf(l);
      const prev = it.legs[i - 1];
      if (i <= 0 || !prev || prev.mode !== 'WALK' || !legs.some((x) => it.legs.indexOf(x) < i)) return undefined;
      return { minutes: Math.round((prev.duration ?? 0) / 60), meters: prev.distance ? Math.round(prev.distance) : undefined };
    };
    // Train times, not itinerary times: the itinerary includes the walk from the station
    // coordinate to the platform (Observation: 09:22 instead of the ICE's 09:25).
    return {
      startTime: legs[0]?.startTime ?? it.startTime,
      endTime: legs[legs.length - 1]?.endTime ?? it.endTime,
      transfers: it.transfers,
      realTime: legs.some((l) => l.realTime),
      legs: legs.map((l) => ({
        mode: l.mode,
        name: legName(l),
        from: l.from.name,
        to: l.to.name,
        startTime: l.startTime,
        endTime: l.endTime,
        fromTrack: l.from.track ?? l.from.scheduledTrack,
        toTrack: l.to.track ?? l.to.scheduledTrack,
        headsign: l.headsign,
        stops: l.intermediateStops?.length ?? 0,
        color: l.routeColor,
        realTime: l.realTime,
        walkBefore: walkBefore(l),
      })),
    };
  });
}

/**
 * Synchronous read used while rendering: returns the cached state and starts the request on first
 * use. Components re-render through `subscribe` once it settles.
 */
export function getPlan(q: PlanQuery): PlanState {
  const key = queryKey(q);
  const known = states.get(key);
  if (known) return known;
  const cached = readCache<Itinerary[]>(`plan:${key}`);
  if (cached) {
    const state: PlanState = { status: 'ready', itineraries: cached };
    states.set(key, state);
    return state;
  }
  const loading: PlanState = { status: 'loading' };
  states.set(key, loading);
  fetchPlan(q)
    .then((itineraries) => {
      states.set(key, { status: 'ready', itineraries });
      writeCache(`plan:${key}`, itineraries);
    })
    .catch((err: unknown) => {
      const message = err instanceof DOMException && err.name === 'AbortError' ? L('Zeitüberschreitung', 'timeout') : String((err as Error).message ?? err);
      states.set(key, { status: 'error', message });
    })
    .finally(notify);
  return loading;
}

/** Forgets failed requests so the next render tries again. */
export function retryFailed() {
  for (const [key, s] of states) if (s.status === 'error') states.delete(key);
  notify();
}

/** Minutes after midnight of `iso` (local time); later days add 1440. */
export function minutesOn(iso: string, isoTime: string): number {
  return Math.round((new Date(isoTime).getTime() - localDate(iso, 0).getTime()) / 60_000);
}
