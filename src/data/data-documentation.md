# data
Station catalogue (all German stations from open data) and the open-data timetable client.

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
- Group [stations-de](stations-de-documentation.md) — All German passenger stations from open data: name, lat, lon, EVA.
- Group [stations](stations-documentation.md) — Station catalogue: curated large cities plus all German stations from open data, and their spellings.
- Group [transitous](transitous-documentation.md) — Client for the Transitous MOTIS 2 API: stop lookup, journey planning and a small cache.
<!-- resource-bound:index:end -->

## Relevant product requirements

- [REQ-TRIP-07](../../requirements.md#req-trip-07-real-timetable-from-open-data-only): only open data; credit the source.

## Current decisions

- [Timetable source](transitous.decision-timetable-source.md) `accepted`: Transitous (MOTIS 2) for connections, no prices (real fare on bahn.de).
