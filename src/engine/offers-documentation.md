# offers
Real connections from Transitous and the recommended connection; no prices.

`offers.ts` first removes repeats (`withoutRepeats`): Transitous can return one ride several times, as identical entries and as the same train split at a stop ("ICE 224 + ICE 224"); per start, end and train sequence the entry with the fewest transfers stays. Observation (2026-12-19, München Hbf → Köln Hbf, 20 Dec): three entries for one ICE 224. It then turns the itineraries ([`transitous.ts`](../data/transitous.ts)) into `Offer`s on the travel day's minute scale (arrivals after midnight exceed 1440). There are no prices: open data has no fares, and estimates differed too much from bahn.de (Observation: 71,99 € estimated vs. 74,99 € base / 56,24 € with BahnCard on bahn.de for ICE 1105). The real fare is shown on bahn.de via [booking](booking.ts).

`pickOffer` scores duration, transfers, inconvenient times (before 06:00, after 20:00, arrival after 23:00) and the distance to the wanted departure, so "gegen 17:00" picks a train around 17:00 rather than one hours later. Two departure constraints exist. `departAfter` ("now", no said time) is strict: one point per minute of waiting, the list starts at that time. `departAround` (a said departure time) also counts trains shortly before it, like bahn.de: the recommendation may leave up to 15 minutes early (`AROUND_PICK`), 0.75 points per minute away from the time; the list starts 20 minutes before (`AROUND_LIST`). Observation (Berlin → München, gegen 18:00): before, 17:55 ICE 803 + ICE 727 was missing; now the list is 17:55, 18:36 (recommended, direct), 18:45, 19:36. The list always contains the best offer. With an arrival time it picks among the last three trains that still arrive in time; if none does, it returns the earliest arrival with `late: true`, and the assistant says so.


## Relevant product requirements

- [REQ-TRIP-07](../../requirements.md#req-trip-07-real-timetable-from-open-data-only), [REQ-TRIP-11](../../requirements.md#req-trip-11-time-from-the-best-offer) and [REQ-TRIP-17](../../requirements.md#req-trip-17-connections-around-the-said-time) (`departAround`).
- Why the request starts 30 minutes early: [query semantics](../data/transitous.decision-query-semantics.md).
