# TravellersDialog
Modal editor for travellers: one row per group with count, age group and discount.

`TravellersDialog.tsx` uses a native `<dialog>` (`showModal`, Escape and backdrop click close, focus stays inside). It starts with the said travellers or one adult. Children get no discount select ("fährt kostenlos mit"). "Übernehmen" calls `onApply`; `App.tsx` sends the result as a chat message via `travellersMessage` ([`travellers.ts`](../engine/travellers.ts)), so the change appears in the history and the replies follow. Opened from the trip bar ("Reisende") and from the assistant chip "Reisende & Ermäßigungen".

## Relevant product requirements

- [REQ-TRIP-12](../../requirements.md#req-trip-12-travellers-ages-and-discounts).
