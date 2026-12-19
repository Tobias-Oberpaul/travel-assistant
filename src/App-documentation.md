# App
Chat shell: message history, trip bar, composer, tag picker and tooltip.

`App.tsx` holds all trips in one store ([chats](store/chats-documentation.md): `chats`, `activeId`, saved to local storage on every change) and derives everything else from the messages of the open trip on render: the thread with all replies and the final facts ([`thread.ts`](engine/thread.ts)), the `Trip` ([`trip.ts`](engine/trip.ts)) for the trip bar and completion.

- Message ids (and entity ids in [`recognize.ts`](engine/recognize.ts)) are random UUIDs. Observation: module-level counters restarted on hot reload while the chat state survived, which created duplicate ids, doubled messages and a stuck typing indicator.
- Adjustments are sent as messages; `lastResult` marks the newest result, older results render `superseded` (text only, no connection list).
- Header: title, [TripBar](components/TripBar.tsx) and "Neue Reise" share one row while the tags fit (measured from the tags' natural width in a layout effect); otherwise `app__header--stacked` moves the tags below both and lets them wrap.
- Sending (Enter, send button, answer chip) adds the user message and an assistant placeholder that shows a 1100 ms typing phase (0 ms with reduced motion): the [AgentAvatar](components/AgentAvatar-documentation.md) orb glides over first, and the dots of [ChatMessage](components/ChatMessage-documentation.md) appear once it has landed (`dots--after-glide`, delayed by `--orb-glide` in `styles.css`), then show for about 650 ms. Chip texts run through `parseMessage`, so chip answers and typed answers behave the same.
- `roleHint` comes from the last reply's topic; it is stored with each user message, so a bare "Weilheim" after "Startest du in …?" stays the start even when the thread is recomputed.
- The picker edits a composer tag (through `EditorHandle`), a tag in a sent message (`patchEntity`, `replaceSegment` on the stored message; also when opened from the trip bar) or an empty slot from the trip bar or a `pick` chip (`commitEmpty` sends the chosen value as a short message, e.g. "Ankunft um [12:00]"). Users never have to type a free choice. Message edits recompute the following replies.
- The [TravellersDialog](components/TravellersDialog.tsx) opens from the trip bar or the `travellers` chip; its result is sent as a message (`travellersMessage`).
- `useSyncExternalStore` on the Transitous store re-derives replies when timetable answers arrive; the `retry` chip calls `retryFailed`. A text button "Open Source" fixed in the bottom-right corner opens a popup (closes on outside click or Esc) with the link to the source repository (`REPO_URL`) and the data sources (Transitous, whose usage policy requires attribution, and the station data source) plus the position in use (GPS or simulated); the key hints (Enter, Tab) and the "location is asked when needed" note were dropped from the visible UI, the key hints remain as screen-reader text (`composer-hint`).
- The header starts with the logo, inside the title ([Logo3D](components/Logo3D-documentation.md)), which spins on hover, can be dragged, and spins fast while `trip.offersStatus` is `loading` or the dictation loads or transcribes.
- Dictation (`useDictation`, preloaded on idle, [dictation](dictation/dictation-documentation.md)): mic button and Ctrl+Shift+D toggle, Esc discards; the transcript passes `correctStations`, is appended to the composer and sent immediately.
- The location is requested once a destination exists and no start was said.
- Before the first message the app shows a centered start screen (`app--start`: title and composer, plus the example cards), like ChatGPT; the greeting is not part of the history.
- Only the latest assistant message shows answer chips; older ones remain as history.
- The start screen shows example cards under the input ([ExampleStack](components/ExampleStack-documentation.md)) as long as the chat is empty. A card types its example through `EditorHandle.play` (`tryExample`) and does not send it.

- Trips: `newTrip` (header "Neue Reise", the title button and the `reset` chip) adds a start screen unless the open trip is one already; `openTrip` removes a start screen that was left; `renameTrip` and `deleteTrip` come from the [TripSidebar](components/TripSidebar-documentation.md), which lists only started trips (`startedTrips`) and slides in while there are more than one; `sidebarCollapsed` (saved by [sidebar](store/sidebar-documentation.md)) folds it to a rail, toggled by its button or Ctrl+Shift+S (⌃⇧S on a Mac) (only while the panel is shown, `sidebarShown`). Entering a trip resets the composer, the picker and the tooltip and jumps to the end without smooth scrolling (`enterTrip`, scrolled in a layout effect so no frame shows the top first); the messages a trip has when it is opened or the page loads (`shownAtOpen`) appear at once, and only messages added afterwards get `enter` and fly in. Observation (2026-12-19): an earlier version suppressed the animation with a class for 400 ms; removing the class restarted the entry animation of the whole history, so in long trips every message slid by 6 px under the resting orb (the user saw the avatar slip) and the switch dropped to 15 to 33 frames in 1.5 s; per-message `enter` keeps it at 0 px and about 86 frames. The reply timer of a sent message updates the trip it was sent in (`chatId`), not the one that is open when it fires. The automatic name (`autoTitle`) comes from the start and destination facts of the open trip.
- The title is a button next to the logo: click starts a new trip, hover sets `hovering` on the logo.
## Relevant product requirements

- [REQ-TRIP-04](../requirements.md#req-trip-04-change-a-tag-through-a-searchable-select), [REQ-TRIP-08](../requirements.md#req-trip-08-summary-of-the-trip), [REQ-TRIP-07](../requirements.md#req-trip-07-real-timetable-from-open-data-only) (attribution), [REQ-TRIP-09](../requirements.md#req-trip-09-real-chat-with-visible-history) (also the start screen), [REQ-TRIP-22](../requirements.md#req-trip-22-several-trips-saved-in-the-browser), [REQ-TRIP-23](../requirements.md#req-trip-23-trips-panel).

`App.decision-sources-popup.md` records where the required data attribution and the repository link are shown.

## Current decisions

- [Sources popup](App.decision-sources-popup.md) `accepted`: where the required attribution and the repository link are shown; consult before moving or removing the "Open Source" button.

"Frühere / Spätere" (`more` chips) change the latest assistant message (`more` counter) and skip the scroll to the bottom.
