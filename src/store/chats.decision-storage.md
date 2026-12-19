# chats.decision-storage
Where several trips are kept between visits.
Status: accepted
Scope: the storage in [`chats.ts`](chats.ts). Decided by the user on 2026-12-19: trips are saved in local storage.
## Question
How are several trips kept so that they are still there after a reload, without a backend?
## Decision
The `localStorage` of the browser holds one JSON entry with all started trips and the open one. Entities of a message (a `Map`) are stored as pairs; replies are not stored because they are recomputed from the messages ([thread.ts](../engine/thread.ts)).
## Alternatives considered
- IndexedDB: Hypothesis (general knowledge, not tried here): more room and asynchronous, but a trip is a few kilobytes, so the limit of about 5 MB for local storage is far away and a synchronous read at start-up keeps the code short. Not needed now.
- Server or account: not in scope for a private prototype without a backend; it would also send what people typed to a server.
## Consequences
- Trips stay on one device and one browser; clearing site data deletes them. The README says so under data sources and privacy.
- Unknown: how many trips a user ends up with; there is no limit and no cleanup apart from deleting by hand.
- Stored data is read back without schema migration; a changed message shape needs a new key (`.v2`) or a migration.
