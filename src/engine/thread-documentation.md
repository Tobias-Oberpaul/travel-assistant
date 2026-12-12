# thread
Derives the visible chat from the stored messages.

`thread.ts` stores only what cannot be recomputed: user messages (segments, entities, the role hint at sending time) and placeholders for assistant messages (with their typing flag). `deriveThread` walks the messages in order, resolves roles per user message, merges facts ([`conversation.ts`](conversation.ts)) and builds each assistant reply from the facts up to its position ([`assistant.ts`](assistant.ts)). `FactSources` records which message tag currently provides each fact (same slot rules as `mergeFacts`); the [TripBar](../components/TripBar.tsx) uses it to edit the original tag.

Consequences:

- Editing, removing or unwrapping a tag in a sent message updates that reply and every later one; the trip bar follows the final facts.
- Replies also follow the location: a start question waiting for it updates once it is known.
- Earlier replies stay history: they still show the question that was open at that point.
- Best offers depend on the current time, so replies are recomputed on every render; that is cheap for this catalogue.

- "Frühere / Spätere Verbindungen" count up `more` on the assistant message instead of sending one. `withMore` adds one shifted timetable request per step (`offersAt` in [trip.ts](trip.ts)), keeps only connections before or after the shown list, adds booking links, marks a direction as `loading` while its request runs, and drops the button at the start or end of the day. The best offer and the said time stay those of the answer.
