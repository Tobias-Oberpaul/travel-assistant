# offers
Real connections from Transitous and the recommended connection; no prices.

`offers.ts` turns Transitous itineraries ([`transitous.ts`](../data/transitous.ts)) into `Offer`s on the travel day's minute scale (arrivals after midnight exceed 1440). There are no prices: open data has no fares, and estimates differed too much from bahn.de (Observation: 71,99 € estimated vs. 74,99 € base / 56,24 € with BahnCard on bahn.de for ICE 1105). The real fare is shown on bahn.de via [booking](booking.ts).

`pickOffer` scores duration, transfers, inconvenient times (before 06:00, after 20:00, arrival after 23:00) and, with a departure time, one point per minute of waiting, so "gegen 17:00" picks a train around 17:00 rather than one hours later. With a departure time the list starts at the requested time and always contains the best offer. With an arrival time it picks among the last three trains that still arrive in time; if none does, it returns the earliest arrival with `late: true`, and the assistant says so.


## Relevant product requirements

- [REQ-TRIP-07](../../requirements.md#req-trip-07-real-timetable-from-open-data-only) and [REQ-TRIP-11](../../requirements.md#req-trip-11-time-from-the-best-offer).
