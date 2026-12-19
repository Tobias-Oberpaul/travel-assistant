# TripSidebar
The panel at the left that lists the trips.
`TripSidebar.tsx` renders `<aside class="sidebar">` with a list of the trips (already sorted, newest first, by `App.tsx`). It is always in the page but has width 0 and `inert` until `open` is true (`App.tsx` passes more than one started trip; a new trip that is still the start screen is neither listed nor counted, so "Neue Reise" or a click on the title does not open the panel); then its width animates to 264 px and, because `.shell` in [`styles.css`](../styles.css) is a flex row, the app next to it shifts and narrows. The inner list keeps its fixed width while the panel slides, so the names do not reflow. With reduced motion there is no transition. Below 720 px the panel is hidden (no toggle yet), so on narrow screens other trips cannot be reached.

- Each entry is a button that opens the trip (`aria-current` on the open one). "Umbenennen" (pencil) and "Löschen" (trash) sit on the entry, over the end of its name, and show on hover and on keyboard focus within the entry (always on devices without hover); there is no menu.
- Renaming swaps the entry for a text field: Enter or leaving it saves, Escape cancels, an empty name restores the automatic one (`renameTrip` in `App.tsx`). A ref makes sure it finishes once, because unmounting the field may also fire a blur.
- Deleting is two clicks on the same button: the first turns it into "Löschen?", the second deletes. Leaving the entry with the pointer or the focus cancels. A deleted trip cannot be restored.
Data and rules for the trips are in [chats](../store/chats-documentation.md).
## Relevant product requirements
- [REQ-TRIP-23](../../requirements.md#req-trip-23-trips-panel).
