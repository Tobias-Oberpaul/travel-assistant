# ExampleStack
Example sentences as stacked cards under the input on the start screen.

`ExampleStack.tsx` renders `examplesFor()` (the same three trips in the current language) (a label of what the sentence shows, the sentence and a small photo of its destination from [examples](../assets/examples/examples-documentation.md), decorative with empty `alt`, 38 px at the left) as cards: the first lies in front, the others peek out below it; the stack is 480 px wide at most and centered under the input (on narrow screens inset by the input's corner radius, 26 px per side), so it reads as secondary; hovering or focusing the stack (`:hover`, `:focus-within`) fans them out downwards over the free space under the input without moving the page, because only the stacked height is reserved. While fanned out, `.stack:hover::after` extends the hit area over the whole fan; without it the pointer leaves the small stack in the gap between two cards, the fan closes and the card under the pointer jumps back (observed with a scripted mouse sweep). The cards are never disabled or dimmed: a translucent front card shows the text of the cards behind it, and a click while a sentence is being typed simply restarts the typing. On devices without hover (`@media (hover: none)`) the cards are always fanned out; reduced motion removes the transition through the global rule in [`styles.css`](../styles.css). A click calls `onPick`, which in [`App.tsx`](../App.tsx) types the sentence into the composer through `EditorHandle.play` so the tags appear; it is not sent, the user changes it or presses Enter.

- Shown on every visit to the start screen, i.e. as long as the chat has no message (also after "Neue Reise"); the chat itself does not show them. They are kept to one compact stack so returning users are not slowed down.
- The first example goes to Munich ("von Berlin nach München"), because its photo shows Munich; it first went to Berlin.
- Change implications: examples must stay short enough for one line and should show one new feature each; check new ones with the recognition rules, because the tags in the composer are the demonstration.

## Relevant product requirements

- [REQ-TRIP-09](../../requirements.md#req-trip-09-real-chat-with-visible-history) (start screen).
