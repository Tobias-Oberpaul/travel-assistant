# chats
The user's trips and their storage in local storage.
`chats.ts` defines `Chat` (id, optional user `title`, `autoTitle`, the stored messages of [thread.ts](../engine/thread-documentation.md), `updatedAt`) and `ChatStore` (`chats`, `activeId`). `createChat` makes a start screen (one assistant placeholder), `chatTitle` picks the user's name, else the automatic one, else "Neue Reise"; `byRecent` sorts newest first; `withoutEmpty` drops start screens that were left.

`saveChats` writes `{ chats, activeId }` as JSON under the key `reiseplanung.chats.v1`; `loadChats` reads it. Messages are plain JSON except the entities of a user message, which are a `Map` and are stored as a list of pairs. Rules:
- Only trips with at least one user message are saved. After a load the saved open trip is open again; if it was a start screen, a fresh one is opened next to the saved trips.
- A reply that was still typing when the page closed loads as finished (`typing: false`).
- Unreadable or malformed data is ignored and the app starts empty; a full or blocked storage silently saves nothing. Nothing is thrown into the UI.
- The key carries a version. Changing the shape of `StoredMessage` needs a new key or a migration, otherwise old data may load wrongly.

`chats.decision-storage.md` records why trips are stored in local storage.
## Relevant product requirements
- [REQ-TRIP-22](../../requirements.md#req-trip-22-several-trips-saved-in-the-browser).
## Current decisions
- [Trip storage](chats.decision-storage.md) `accepted`: trips are kept in the browser's local storage only; consult before adding a server, accounts or sync.
