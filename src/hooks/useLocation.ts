import { useCallback, useRef, useState } from 'react';
import type { LocationStatus } from '../engine/assistant';
import type { Position } from '../engine/geo';

export interface LocationState {
  status: LocationStatus;
  position: Position | null;
  accuracy?: number;
  /** Why a simulated position is used. */
  note?: string;
}

/** Simulated fallback: Munich city centre. */
const SIMULATED: Position = { lat: 48.1374, lon: 11.5755 };

/**
 * Browser geolocation with a simulated fallback. The position never leaves the browser;
 * it is only used to find the nearest station in the local catalogue.
 * Nothing is requested until `request()` is called (first focus of the editor).
 */
export function useLocation() {
  const [state, setState] = useState<LocationState>({ status: 'idle', position: null });
  const asked = useRef(false);

  const request = useCallback((force = false) => {
    if (asked.current && !force) return;
    asked.current = true;
    const simulate = (note: string) => setState({ status: 'simulated', position: SIMULATED, note });
    if (!('geolocation' in navigator)) return simulate('Dein Browser unterstützt keine Standortabfrage.');
    setState((s) => ({ ...s, status: 'locating' }));
    navigator.geolocation.getCurrentPosition(
      (p) => setState({ status: 'gps', position: { lat: p.coords.latitude, lon: p.coords.longitude }, accuracy: p.coords.accuracy }),
      (err) =>
        simulate(err.code === err.PERMISSION_DENIED ? 'Standortfreigabe abgelehnt.' : 'Standort konnte nicht bestimmt werden.'),
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 10 * 60_000 },
    );
  }, []);

  return { ...state, request };
}
