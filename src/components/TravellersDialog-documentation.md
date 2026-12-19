# TravellersDialog
Modal editor for travellers: one row per group with count, age group and one discount card per platform.

`TravellersDialog.tsx` uses a native `<dialog>` (`showModal`, Escape and backdrop click close, focus stays inside). It starts with the said travellers or one adult. Each adult row has a selection for bahn.de, SBB and ÖBB cards (`setCard` changes one platform and keeps the others). Children get no discount select ("fährt kostenlos mit"); SBB's Junior-Karte and Kinder-Mitfahrkarte are not modelled. "Übernehmen" calls `onApply`; `App.tsx` sends the result as a chat message via `travellersMessage` ([`travellers.ts`](../engine/travellers.ts)), so the change appears in the history and the replies follow. Opened from the trip bar ("Reisende") and from the assistant chip "Reisende & Ermäßigungen".

## Relevant product requirements

- [REQ-TRIP-12](../../requirements.md#req-trip-12-travellers-ages-and-discounts).
