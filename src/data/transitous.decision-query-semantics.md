# transitous.decision-query-semantics
How a connection request is built so that its results match what bahn.de can book and show.

Status: accepted

Scope: request construction and result mapping in [`transitous.ts`](transitous.ts), the search window in [`trip.ts`](../engine/trip.ts). Chosen by the agent while fixing observed differences to bahn.de; accepted under the owner's delegation on 2026-12-19.

## Question

How should start, destination, modes, times and the search window be sent and read, so that the list does not miss trains or show trains that bahn.de cannot book?

## Decision

- Start and destination are sent as station coordinates from the open station data, not as geocoded stop ids.
- `transitModes` never contains long-distance coaches (FlixBus): the hand-over to bahn.de ([booking](../engine/booking.ts)) cannot book them. "Fernverkehr" and "Nahverkehr" narrow the set.
- Shown times are those of the first and last ride, not of the itinerary.
- For a said departure time the search starts 30 minutes earlier (`AROUND_LEAD` in [`offers.ts`](../engine/offers.ts)); [REQ-TRIP-17](../../requirements.md#req-trip-17-connections-around-the-said-time).
- DB city meta-stations (EVA 8096…) are not part of `stations-de.json`.

## Alternatives considered

- Geocoded stop ids. Observation: geocoding returned platforms from foreign datasets, so direct trains were missed with `maxTransfers=0`.
- Itinerary times. Observation: they include the walk from the station coordinate to the platform and showed 09:22 instead of the ICE's 09:25.
- Search from exactly the said time. Observation (Berlin → München, "gegen 18:00"): bahn.de listed the 17:55 ICE 803 + ICE 727, which was missing from the list.
- Bike transport filter: see [`transitous.decision-timetable-source.md`](transitous.decision-timetable-source.md).

## Consequences

- Changing any of these changes the results of cached requests: bump `CACHE_PREFIX` in `transitous.ts`.
- Station positions are part of the contract: wrong coordinates in `stations-de.json` route to the wrong place.
- Unknown: how often Transitous omits a connection that bahn.de lists, beyond the cases above.
