# TripBar
Always-visible trip state: only what was said, mirroring the tags in the chat; centered, also when wrapped.

`TripBar.tsx` shows start, via, destination, day, time and options as the same tag buttons used in messages. Each pill has a target:

- `source`: the value comes from a tag in a sent message ([`thread.ts`](../engine/thread.ts) `FactSources`). The app opens the picker for that message tag, so a change in the bar edits the message tag and every reply after it; the message tag shows as open at the same time.
- `travellers`: the "Reisende" pill summarises all groups (the discount only once it was said) and opens the [TravellersDialog](TravellersDialog.tsx); travellers come from several tags, so they are edited as a whole.
- `empty`: not said yet. The pill shows a dashed empty state ("wählen") and is never prefilled with assumptions (GPS start, today, best offer); those are only proposed by the assistant in the chat. The picker opens without selection or role switch; `suggest` only orders the options (nearest stations, today, best-offer time). Picking a value sends a short message ("von [Weilheim (Oberbay)]").

## Relevant product requirements

- [REQ-TRIP-08](../../requirements.md#req-trip-08-summary-of-the-trip).
