# booking
Builds the link that hands a chosen connection over to the booking platform (bahn.de, SBB or ÖBB).

`booking.ts` offers two functions. `bookingLink` builds the link for one platform (`OfferOptions.platform`, default bahn.de, see [platforms](platforms.ts)) and returns a `BookingLink` with `platform`, `routePrefilled` and `travellersPrefilled`; `bookingLinks` builds it for all platforms, which feeds the split button's menu (the platform in `opts` is only the preselected one). Without a stated discount for a platform (`discountKnown`) the bahn.de link omits the travellers. For bahn.de it turns start, destination, departure time, class and travellers into a link to `https://www.bahn.de/buchung/fahrplan/suche#…`. `sbbLink` fills start, destination, day and time of the SBB search (stations by `Station.uic`; without it the start page opens). `oebbLink` opens the ÖBB timetable with the same data and sets `BookingLink.note`, because the ÖBB shop cannot be filled from outside; the chat note tells to pick "Ticket und Preise". Neither passes travellers or cards (`travellersPrefilled` is true only for one adult without SBB card). Stations are identified by their EVA number (`Station.eva` from [stations](../data/stations.ts)) (`soid=A=1@O=<name>@L=<EVA>@`); without one, only the name is passed. It is a plain link in a new tab: no bahn.de interface is called, and the real fare is shown on bahn.de.

Travellers use `r=<type>:<discount>:<class>:<count>`, groups separated by commas. Observation (manual test on bahn.de, 2026-12-10): 8 = Kind 0–5, 9 = Kind 6–14, 13 = Person 27–64, 16 = keine Ermäßigung, 17 = BahnCard 25 2. Klasse. Only the card of bahn.de counts here (`cardFor(group, 'db')`). Unknown: codes for 15–26, 65+, BahnCard 50/100 and 1st-class BahnCards. If any group needs an unknown code, `r` is omitted (`travellersPrefilled: false`) and the chat asks to check travellers on bahn.de. The URL format is not documented by DB and may change.

`booking.decision-platforms.md` records why there are three platforms, why the discount model is per platform and what was observed and is still unknown about the SBB and ÖBB links (the URL formats are not documented by either company and may change). Consumer: `nextQuestion` in [`assistant.ts`](assistant.ts) adds one link per listed offer; [ChatMessage](../components/ChatMessage.tsx) renders the split button "Buchen" and the note for the preselected platform.

## Current decisions

- [Booking platforms](booking.decision-platforms.md) `accepted`: bahn.de, SBB and ÖBB with per-platform discount cards; consult before adding a platform or prefilling SBB/ÖBB links.

## Relevant product requirements

- [REQ-TRIP-13](../../requirements.md#req-trip-13-hand-over-to-the-booking-platform).
