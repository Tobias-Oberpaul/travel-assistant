# travellers
Traveller groups with age group and discount, as in the DB booking dialog.

`travellers.ts` defines `AgeGroup` (0–5, 6–14, 15–26, 27–64, 65+), `Discount` (none, BahnCard 25/50/100) and `TravellerGroup`, plus labels and summaries used by chat, trip bar and dialog.

- `groupsFromEntities` turns one message's `passengers` and `bahncard` entities into groups. Companions ("meine Tochter") and children without any adult add the writer as one adult; "zu zweit" already includes the writer; dialog entities carry `complete` and add nobody. A BahnCard right after an adult group belongs to it, otherwise it applies to every group that is not a child. A message with travellers replaces the earlier ones; a lone BahnCard updates them.
- Groups of unknown size (`style: 'group'`, count 0, e.g. "Familie") form no group here; [conversation](conversation.ts) sets `Facts.travellersOpen` and the assistant asks. Their tag opens the dialog.
- `travellersMessage` turns the dialog result into a message with exact entities, so the dialog does not depend on recognition.

Consumers: [conversation](conversation.ts) (`Facts.travellers`), [booking](booking.ts) (traveller codes in the bahn.de link), [recognize](recognize.ts) (age from years), [TravellersDialog](../components/TravellersDialog.tsx), [TripBar](../components/TripBar.tsx).

## Relevant product requirements

- [REQ-TRIP-12](../../requirements.md#req-trip-12-travellers-ages-and-discounts).
