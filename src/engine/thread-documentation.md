# thread
Derives the visible chat from the stored messages.

`thread.ts` stores only what cannot be recomputed: user messages (segments, entities, the role hint and the language at sending time: `lang`, read by `resolveRoles`, so a German message keeps its roles after a switch to English; older messages without it count as German) and placeholders for assistant messages (with their typing flag). `deriveThread` walks the messages in order, resolves roles per user message, merges facts ([`conversation.ts`](conversation.ts)) and builds each assistant reply from the facts up to its position ([`assistant.ts`](assistant.ts)). `FactSources` records which message tag currently provides each fact (same slot rules as `mergeFacts`); the [TripBar](../components/TripBar.tsx) uses it to edit the original tag.

Consequences:

- Editing, removing or unwrapping a tag in a sent message updates that reply and every later one; the trip bar follows the final facts.
- Replies also follow the location: a start question waiting for it updates once it is known.
- Earlier replies stay history: they still show the question that was open at that point.
- Best offers depend on the current time, so replies are recomputed on every render; that is cheap for this catalogue.

- "Frühere / Spätere Verbindungen" count up `more` on the assistant message instead of sending one; the page is `later − earlier`, so going back returns to the answer. `withMore` replaces the list with the next page of the same size: it pools the answer's timetable with shifted requests (`offersAt` in [trip.ts](trip.ts), cached), takes the window `page × size` away from the answer's first connection, adds booking links, shows the first departure of the following page on the buttons, marks a direction as `loading` while its request runs, and drops the button at the start or end of the day. The best offer and the said time stay those of the answer.

## Relevant product requirements

- [REQ-TRIP-09](../../requirements.md#req-trip-09-real-chat-with-visible-history) (history, paging of earlier/later connections).
