# booking
Builds the bahn.de link that hands a chosen connection over to the real booking.

`booking.ts` turns start, destination, departure time, class and travellers into a link to `https://www.bahn.de/buchung/fahrplan/suche#…`. Stations are identified by their EVA number (`Station.eva` from [stations](../data/stations.ts)) (`soid=A=1@O=<name>@L=<EVA>@`); without one, only the name is passed. It is a plain link in a new tab: no bahn.de interface is called, and the real fare is shown on bahn.de.

Travellers use `r=<type>:<discount>:<class>:<count>`, groups separated by commas. Observation (manual test on bahn.de, 2026-12-10): 8 = Kind 0–5, 9 = Kind 6–14, 13 = Person 27–64, 16 = keine Ermäßigung, 17 = BahnCard 25 2. Klasse. Unknown: codes for 15–26, 65+, BahnCard 50/100 and 1st-class BahnCards. If any group needs an unknown code, `r` is omitted (`travellersPrefilled: false`) and the chat asks to check travellers on bahn.de. The URL format is not documented by DB and may change.

Consumer: `nextQuestion` in [`assistant.ts`](assistant.ts) adds one link per listed offer; [ChatMessage](../components/ChatMessage.tsx) renders "Auf bahn.de buchen".

## Relevant product requirements

- [REQ-TRIP-13](../../requirements.md#req-trip-13-hand-over-to-the-booking-on-bahnde).
