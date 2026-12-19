# travellers
Traveller groups with age group and discount cards, as in the DB booking dialog.

`travellers.ts` defines `AgeGroup` (0–5, 6–14, 15–26, 27–64, 65+), and `TravellerGroup` (`discounts`: at most one card per platform, empty means none), plus labels and summaries used by chat, trip bar and dialog, in the current language ([lang](../i18n/lang-documentation.md); `AGE_GROUPS` labels are getters). `who` is always the German noun ("Tochter"), also from English input; `whoLabel` shows it in the current language (`WHO_EN`). A new companion or group word in [rules-de](rules-de-documentation.md) or [rules-en](rules-en-documentation.md) needs an entry there. The cards themselves (`Discount`) live in [platforms](platforms.ts); `discountsSummary(groups, platform?)` lists all cards or only those of one platform, `cardFor` returns a group's card for a platform.

- `groupsFromEntities` turns one message's `passengers` and `discount` entities into groups. Companions ("meine Tochter") and children without any adult add the writer as one adult; "zu zweit" already includes the writer, and with companions it includes them too ("zu zweit mit meiner Tochter" is the writer and the daughter, not three people: the `zu` group shrinks to the rest, at least the writer); dialog entities carry `complete` and add nobody. A card right after an adult group belongs to it (a later card of the same platform replaces it, cards of other platforms are added); otherwise it applies to every group that is not a child and has no card of that platform yet. A message with travellers replaces the earlier ones; a message that only gives a count ("zu zweit", "two of us") sets `travellersAgesOpen` in [conversation](conversation.ts) and the assistant asks for the ages before the discount; a lone card updates them.
- Groups of unknown size (`style: 'group'`, count 0, e.g. "Familie") form no group here; [conversation](conversation.ts) sets `Facts.travellersOpen` and the assistant asks. Their tag opens the dialog.
- `travellersMessage` turns the dialog result into a message with exact entities, so the dialog does not depend on recognition.

Consumers: [conversation](conversation.ts) (`Facts.travellers`), [booking](booking.ts) (traveller codes in the bahn.de link, from the bahn.de card only), [recognize](recognize.ts) (age from years), [TravellersDialog](../components/TravellersDialog.tsx), [TripBar](../components/TripBar.tsx).

## Relevant product requirements

- [REQ-TRIP-12](../../requirements.md#req-trip-12-travellers-ages-and-discounts).
