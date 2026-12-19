# styles
Global stylesheet with design tokens and all component styles.

Shape: everything clickable (buttons, chips, menu rows, trip entries, example cards, "Frühere/Spätere Verbindungen", fields) is a pill (`border-radius: 999px`, round images); surfaces with content (connection cards, popups, dialogs, tooltips, messages) keep rounded corners. The user asked for this consistency (2026-12-19). `styles.css` has one set of color tokens on `:root`, each `light-dark(light, dark)`: `color-scheme: light dark` makes them follow the system, and `data-theme="light"`/`"dark"` on `<html>` (from [theme](store/theme-documentation.md)) pins one. Filled, strong controls (preselected answer, "Buchen", send) use `--ink`/`--on-ink`, black on light and light on dark; tooltips use `--tip-bg`; hover tints `--tint`. A new color must be a token with both values, not a literal, or it breaks one of the designs. Observation (2026-12-19, axe in both designs over nine states): no contrast violation. It defines colour tokens per tag tone (`station`, `date`, `time`, `people`, `option`) shared by inline tags and pickers. Tag classes (`tag`, `tag--<tone>`, `tag--fresh`, `tag--open`) are set imperatively in [`editor/dom.ts`](editor/dom.ts), so renaming them needs changes there. Animations are disabled under `prefers-reduced-motion`.

Focus and shadow tokens: `--focus-ring` and `--focus-offset` define the one focus ring; controls made of several parts draw it on their frame (`.composer__field:has(.editor__input:focus)`, `.picker__search:focus-within`, `.picker:has(.picker__list:focus-visible)`), so a new composite control needs such a rule instead of its own outline. `--shadow-float` is the only shadow and belongs to floating elements (suggestion list, picker, tooltip, dialog, sources popup); fixed elements get none.

## Relevant product requirements

- [REQ-TRIP-18](../requirements.md#req-trip-18-consistent-focus-ring) and [REQ-TRIP-19](../requirements.md#req-trip-19-flat-surfaces).
