# styles
Global stylesheet with design tokens and all component styles.

`styles.css` defines colour tokens per tag tone (`station`, `date`, `time`, `people`, `option`) shared by inline tags and pickers. Tag classes (`tag`, `tag--<tone>`, `tag--fresh`, `tag--open`) are set imperatively in [`editor/dom.ts`](editor/dom.ts), so renaming them needs changes there. Animations are disabled under `prefers-reduced-motion`.

Focus and shadow tokens: `--focus-ring` and `--focus-offset` define the one focus ring; controls made of several parts draw it on their frame (`.composer__field:has(.editor__input:focus)`, `.picker__search:focus-within`, `.picker:has(.picker__list:focus-visible)`), so a new composite control needs such a rule instead of its own outline. `--shadow-float` is the only shadow and belongs to floating elements (suggestion list, picker, tooltip, dialog, sources popup); fixed elements get none.

## Relevant product requirements

- [REQ-TRIP-18](../requirements.md#req-trip-18-consistent-focus-ring) and [REQ-TRIP-19](../requirements.md#req-trip-19-flat-surfaces).
