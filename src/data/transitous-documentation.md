# transitous
Client for the Transitous MOTIS 2 API: stop lookup, journey planning and a small cache.

`transitous.ts` is the only module that talks to the network. `getPlan(query)` is a synchronous read for rendering: it returns `loading`, `ready` or `error` and starts the request on first use; `subscribe`/`getVersion` let React re-render when it settles. Stations are passed as coordinates (real positions from open data; "Alle Bahnhöfe" uses the main station). Observation: geocoding returned platforms from foreign datasets, so direct trains were missed with `maxTransfers=0`. Journeys come from `/v5/plan` with `arriveBy`, `maxTransfers`, `transitModes` (always without long-distance coaches such as FlixBus, which bahn.de cannot book; narrowed for Fernverkehr/Nahverkehr).

Departure and arrival are those of the first and last train leg; the itinerary times include walking from the station coordinate to the platform and were a few minutes off bahn.de.

Transfer times are the walking times between platforms from the station data, scaled by `transferTimeFactor` per pace: `effizient` 1.0 (tightest), `normal` 1.5 (default; closest to bahn.de in tests), `entspannt` 2.0. A flat buffer was tried first and replaced, because it ignores how far apart the platforms are.

Each `Leg` keeps times, tracks, headsign, line colour, number of intermediate stops and the walk before it (transfer walking time and distance) for the journey plan.

Contracts and limits:

- Usage policy ([transitous.org/api](https://transitous.org/api/)): open source, non-commercial, fewer than about 720 routing requests per day, visible attribution to [transitous.org/sources](https://transitous.org/sources/) (shown in the "Open Source" popup, see [`App.decision-sources-popup.md`](../App.decision-sources-popup.md)). Browsers cannot set a User-Agent; the Referer is sent instead.
- Requests are cached in memory and in `sessionStorage` for 30 minutes and keyed by the full query; failed requests are kept until `retryFailed`. Timeout 15 s.
- Only start, destination, day, time and options are sent, never the device position itself. A start derived from the position reveals the nearest station.
- Fares are not part of the data; the app shows no prices (the bahn.de link shows the real fare).

`transitous.decision-timetable-source.md` records why this source was chosen, `transitous.decision-query-semantics.md` how requests are built and read, and `transitous.decision-transfer-pace.md` how transfer times are scaled.

## Current decisions

- [Timetable source](transitous.decision-timetable-source.md) `accepted`: why Transitous and no other source; consult before changing the data source or asking about prices, bike transport or OpenTripPlanner.
- [Query semantics](transitous.decision-query-semantics.md) `accepted`: coordinates instead of stop ids, no coaches, leg times, search window; consult before changing how a request is built or read.
- [Transfer pace](transitous.decision-transfer-pace.md) `accepted`: `transferTimeFactor` per pace; consult before changing transfer times.

## Relevant product requirements

- [REQ-TRIP-07](../../requirements.md#req-trip-07-real-timetable-from-open-data-only), [REQ-TRIP-16](../../requirements.md#req-trip-16-transfer-pace) and [REQ-TRIP-17](../../requirements.md#req-trip-17-connections-around-the-said-time).
