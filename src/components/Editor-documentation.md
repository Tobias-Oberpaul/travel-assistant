# Editor
The chat composer: free text with inline tags, ghost-text completion and the station suggestion list.

`Editor.tsx` is an uncontrolled `contentEditable` component. It keeps entities in a ref, runs [`recognize`](../engine/recognize.ts) on each input, re-renders the DOM through [`editor/dom.ts`](../editor/dom.ts) when tags are created and reports a `DocState` to its parent. The parent controls it only through the imperative `EditorHandle`.

`Editor.decision-inline-tags.md` records why the editor uses `contentEditable` with atomic button tags and when words turn into tags.

- Recognition modes: `normal` on every input, `idle` after 900 ms without typing, `force` on blur, Tab, Enter/`submit()` and 90 ms after the last character of a demo (`play`). Observation (2026-12-19): the demo used to wait `IDLE_MS` + 50 ms before forcing, so the last word ("Berlin") stood untagged for about one second and the demo seemed to hang; completion itself costs about 1 to 2 ms per keystroke over the 6684 stations, so it was not the cause.
- Tab without a suggestion confirms the typed text: if it creates a tag, or the caret sits directly after a tag, focus stays in the composer and the caret moves behind the tag and a space (added if missing). Otherwise Tab moves focus on as usual.
- Enter sends: it forces recognition and calls `onSubmit` with the final `DocState`; the app then resets the composer.
- Completion comes from [`autocomplete.ts`](../engine/autocomplete.ts). Tab accepts; arrow keys move in the station list; Enter accepts a suggestion only after the user moved to it with the arrow keys (otherwise Enter sends); Escape dismisses until the text before the caret changes. A station suggestion is inserted directly as a tag. The list opens above the composer.
- Tag clicks bubble to `onOpenTag`; Enter/Space on a focused tag button does the same.
- `nearby` feeds start suggestions; `roleHint` resolves a lone station to the role the assistant just asked for.
- Change implications: new entity kinds need a rule in `recognize.ts`, labels and picker options in `presentation.ts`, and a tone in `styles.css`.

## Current decisions

- [Inline tags in contentEditable](Editor.decision-inline-tags.md) `accepted`: atomic button tags, commit only finished matches.

## Relevant product requirements

- [REQ-TRIP-03](../../requirements.md#req-trip-03-inline-tags-replace-recognised-words) (also the Tab behaviour), [REQ-TRIP-18](../../requirements.md#req-trip-18-consistent-focus-ring) and [REQ-TRIP-05](../../requirements.md#req-trip-05-contextual-word-completion).
