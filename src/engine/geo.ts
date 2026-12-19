import { L } from '../i18n/lang';
import { STATIONS, type Station } from '../data/stations';

export interface Position {
  lat: number;
  lon: number;
}

export interface NearbyStation {
  station: Station;
  km: number;
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * Closest real stations (no "Alle Bahnhöfe" entries) to a position.
 * Stations in `excludeCities` are skipped, so a trip never starts where it ends.
 */
export function nearestStations(pos: Position, count = 3, excludeCities: ReadonlySet<string> = new Set()): NearbyStation[] {
  return STATIONS.filter((s) => s.type !== 'city' && !excludeCities.has(s.city))
    .map((station) => ({ station, km: distanceKm(pos, station) }))
    .sort((a, b) => a.km - b.km || (a.station.type === 'hbf' ? -1 : 1))
    .slice(0, count);
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 100) * 10} m`;
  if (km < 10) return `${L(km.toFixed(1).replace('.', ','), km.toFixed(1))} km`;
  return `${Math.round(km)} km`;
}
