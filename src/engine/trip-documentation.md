# trip
The effective trip: conversation facts plus assumptions.

`trip.ts` builds a `Trip` from [`Facts`](conversation.ts) and the position. It requests the connections for the current question through `getPlan` ([`transitous.ts`](../data/transitous.ts)): around the said time (arrival, or departure searched from 30 minutes earlier via `AROUND_LEAD` so that trains just before it are found; for today, trains that have already left are dropped), otherwise from now rounded to 15 minutes (today) or from 07:00. `offersStatus` is `loading` until the answer arrives and `error` if it fails. Each value carries its source: start said or from GPS / the simulated position; date said or today; time said or from the best offer. Assumptions never become facts by themselves; the user confirms them by sending an answer.

Consumers: [assistant](assistant.ts) for questions and offers, [TripBar](../components/TripBar.tsx) for the pills.

The trip's `platform` field is the booking platform: the said one (`source: 'said'`), else chosen by the countries of start, via stops and destination (`'route'`, see [platforms](platforms.ts)), else bahn.de (`'default'`); it is also written to `options.platform`. `discountSaid` carries the platforms a discount was stated for.

`offersAt(trip, minutes)` repeats the trip's timetable request at another time (same parameters, cached) for "Frühere / Spätere Verbindungen".

## Relevant product requirements

- [REQ-TRIP-10](../../requirements.md#req-trip-10-start-from-the-nearest-station), [REQ-TRIP-11](../../requirements.md#req-trip-11-time-from-the-best-offer) and [REQ-TRIP-17](../../requirements.md#req-trip-17-connections-around-the-said-time) (search window around a said time).

Without a real location (`simulated`), the proposed start is `SIMULATED_START` (München Hbf) and `nearby` holds only that station. If the destination is in Munich, the nearest stations to the simulated point are used instead.
