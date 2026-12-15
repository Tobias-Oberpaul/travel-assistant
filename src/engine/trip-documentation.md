# trip
The effective trip: conversation facts plus assumptions.

`trip.ts` builds a `Trip` from [`Facts`](conversation.ts) and the position. It requests the connections for the current question through `getPlan` ([`transitous.ts`](../data/transitous.ts)): around the said time (arrival, or departure searched from 30 minutes earlier via `AROUND_LEAD` so that trains just before it are found; for today, trains that have already left are dropped), otherwise from now rounded to 15 minutes (today) or from 07:00. `offersStatus` is `loading` until the answer arrives and `error` if it fails. Each value carries its source: start said or from GPS / the simulated position; date said or today; time said or from the best offer. Assumptions never become facts by themselves; the user confirms them by sending an answer.

Consumers: [assistant](assistant.ts) for questions and offers, [TripBar](../components/TripBar.tsx) for the pills.

`offersAt(trip, minutes)` repeats the trip's timetable request at another time (same parameters, cached) for "Frühere / Spätere Verbindungen".
