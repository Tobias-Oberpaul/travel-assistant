# geo
Distance and nearest-station lookup on the local station catalogue.

`geo.ts` computes great-circle distances and returns the closest stations to a position, skipping "Alle Bahnhöfe" entries and the destination city so a trip never starts where it ends. Used by [`trip.ts`](trip.ts) and for the "in deiner Nähe" completions.

## Relevant product requirements

- [REQ-TRIP-10](../../requirements.md#req-trip-10-start-from-the-nearest-station).
