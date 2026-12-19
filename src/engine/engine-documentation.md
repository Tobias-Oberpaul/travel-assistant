# engine
Rule-based language layer: recognition, role resolution, completion, dates and display labels. No DOM, no network, no model.

Start with `recognize.ts` for "a phrase is not recognised", `presentation.ts` for "a label or picker option is wrong", `assistant.ts` for "the chat asks the wrong thing" and `offers.ts` for "the best offer looks wrong".

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
- Group [assistant](assistant-documentation.md) — Builds the assistant's replies: acknowledgement, next question and suggested answers.
- Group [autocomplete](autocomplete-documentation.md) — Prefix-based completion for stations and travel vocabulary.
- Group [booking](booking-documentation.md) — Builds the link that hands a chosen connection over to the booking platform (bahn.de, SBB or ÖBB).
- Group [conversation](conversation-documentation.md) — What the user has said across all chat messages.
- Group [dates](dates-documentation.md) — Local-date helpers and date formats in German and English.
- Group [geo](geo-documentation.md) — Distance and nearest-station lookup on the local station catalogue.
- Group [offers](offers-documentation.md) — Real connections from Transitous and the recommended connection; no prices.
- Group [platforms](platforms-documentation.md) — Booking platforms (bahn.de, SBB, ÖBB) and the discount cards each one knows.
- Group [presentation](presentation-documentation.md) — Labels, titles, tones and picker options for every entity kind.
- Group [recognize](recognize-documentation.md) — Recognition engine for German and English free text, and the role resolver.
- Group [rules-de](rules-de-documentation.md) — German recognition rules and the words that decide roles.
- Group [rules-en](rules-en-documentation.md) — English recognition rules: the same entities as the German ones, from English phrasing.
- Group [rules-shared](rules-shared-documentation.md) — Building blocks shared by the German and the English recognition rules.
- Group [thread](thread-documentation.md) — Derives the visible chat from the stored messages.
- Group [travellers](travellers-documentation.md) — Traveller groups with age group and discount cards, as in the DB booking dialog.
- Group [trip](trip-documentation.md) — The effective trip: conversation facts plus assumptions.
- Group [types](types-documentation.md) — Shared types for entities and segments.
<!-- resource-bound:index:end -->

## Relevant product requirements

- [REQ-TRIP-02](../../requirements.md#req-trip-02-recognise-travel-information) and [REQ-TRIP-06](../../requirements.md#req-trip-06-no-ai): keep all logic deterministic.
