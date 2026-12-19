# platforms
Booking platforms (DB, SBB, ÖBB) and the discount cards each one knows.

`platforms.ts` defines `PlatformId`, `PLATFORMS` (shown names "DB", "SBB", "ÖBB", each with its `country` for the line under it in menus; the user asked for "DB" instead of "bahn.de" so the three read alike), the `Discount` ids and `CARDS` (BahnCard 25/50/100 for bahn.de, Halbtax and GA for SBB, Vorteilscard Classic/Jugend/Senior/Family for ÖBB) with small helpers (`cardLabel`, `platformOf`, `cardsOf`). `none` is "keine Ermäßigung" and belongs to no platform. The timetable is the same for every platform; only the hand-over link ([booking](booking.ts)) and the cards differ. `platformForCountries` is the automatic choice when the user names none: ÖBB if every stop is in Austria, SBB if every stop is in Switzerland, bahn.de otherwise; [trip](trip.ts) feeds it with `Station.country` ([stations](../data/stations.ts)).

- A card belongs to exactly one platform, so a card counts only when booking there. [travellers](travellers.ts) keeps at most one card per platform per group; [conversation](conversation.ts) records for which platforms a discount was said, and [assistant](assistant.ts) asks again after a switch.
- Change implications: a new card needs its id in `Discount`, an entry in `CARDS`, a recognition rule in [recognize](recognize.ts) and, for a new platform, an entry in `PLATFORMS`, `CARD_QUESTION` in `assistant.ts`, `PLATFORM_WORDS` in `recognize.ts` and a link in [booking](booking.ts).
- Age groups are shared and follow bahn.de's boundaries; the other platforms differ slightly (see [`booking.decision-platforms.md`](booking.decision-platforms.md)).

## Relevant product requirements

- [REQ-TRIP-12](../../requirements.md#req-trip-12-travellers-ages-and-discounts) and [REQ-TRIP-13](../../requirements.md#req-trip-13-hand-over-to-the-booking-platform).
