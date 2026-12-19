# assistant
Builds the assistant's replies: acknowledgement, next question and suggested answers.

`assistant.ts` provides `welcome`, `nextQuestion` and `acknowledge`. `nextQuestion` asks for the next missing piece in fixed order: destination → start (confirm the nearest station) → day (no silent "today") → time (confirm the best offer) → travellers (when not said; with `Facts.travellersOpen`, e.g. "mit meiner Familie", ask who exactly) → discount (unless `Facts.discountSaid`) → class → result with offers. Each step is skipped once the conversation contains it. Once start and destination are known, a loading timetable request gives a pending reply ("Ich suche passende Verbindungen …"), a failed one an error reply with `retry`. A piece counts as answered once it is in the conversation `Facts`; assumptions alone do not end the question.

The result reply carries `offers.platform` (the preselected booking platform) and, per offer, the links of all platforms (`offers.links`); it says in one line when the platform is not bahn.de, and why if the route chose it. It also carries `offers.earlier`/`offers.later` (action `more`: show the next earlier or later connections in the same list; `MORE_STEP` = 120 minutes is the shift of the timetable requests, see [thread.ts](thread.ts)) and `offers.key`, the ids of the answer's own list and states for whom the prices are ("Für 2 Personen (27–64), 1 Kind (6–14), BahnCard 50") or invites to add travellers.

Chip actions: `send` (text sent as a user message), `pick` (free choice such as "Andere Zeit", "Anderer Bahnhof", "Ankunftszeit angeben": opens the tag picker at the chip; the choice is sent as a short message), `prompt` (prompt word into the composer; currently unused by replies), `locate`, `travellers` (opens the dialog), `reset`. Replies are pure functions of facts and location; [`thread.ts`](thread.ts) recomputes them, so a `pending` reply updates by itself once the location is known.

## Relevant product requirements

- [REQ-TRIP-09](../../requirements.md#req-trip-09-real-chat-with-visible-history), [REQ-TRIP-10](../../requirements.md#req-trip-10-start-from-the-nearest-station), [REQ-TRIP-11](../../requirements.md#req-trip-11-time-from-the-best-offer).
