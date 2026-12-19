# ExampleStack
Example sentences as stacked cards for first-time visitors on the start screen.

`ExampleStack.tsx` renders `EXAMPLES` (a label of what the sentence shows plus the sentence) as cards: the first lies in front, the others peek out below it; hovering or focusing the stack (`:hover`, `:focus-within`) fans them out downwards over the free space under the input without moving the page, because only the stacked height is reserved. On devices without hover (`@media (hover: none)`) the cards are always fanned out; reduced motion removes the transition through the global rule in [`styles.css`](../styles.css). A click calls `onPick`, which in [`App.tsx`](../App.tsx) types the sentence into the composer through `EditorHandle.play` so the tags appear; it is not sent, the user changes it or presses Enter.

- Shown only on the start screen and only until a first message was ever sent from this browser (`reiseplanung:first-message-sent` in local storage, set in `App.tsx`; nothing leaves the device). Returning users see the plain start screen.
- Change implications: examples must stay short enough for one line and should show one new feature each; check new ones with the recognition rules, because the tags in the composer are the demonstration.

## Relevant product requirements

- [REQ-TRIP-09](../../requirements.md#req-trip-09-real-chat-with-visible-history) (start screen).
