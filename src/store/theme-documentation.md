# theme
Light or dark design: system setting or the user's choice.
`theme.ts` exports `useTheme()`: `theme` is the user's choice (local storage `reiseplanung.theme.v1`) or else the system's `prefers-color-scheme`, followed live; `toggle` switches to the other design, and choosing the system's own design clears the choice so the system leads again. It sets `data-theme` on `<html>`, which pins `color-scheme` and with it every `light-dark()` color in [`styles.css`](../styles.css), and the `theme-color` meta tag for the browser's bars. A small boot script, emitted by `vite.config.ts` as `theme-boot.js` (a file, because the Content Security Policy forbids inline scripts) and loaded in `<head>`, applies a stored choice before the first paint; without a choice nothing is set and the CSS follows the system by itself.
- Change implications: the storage key is shared with the boot script in `vite.config.ts`.
## Relevant product requirements
- [REQ-TRIP-25](../../requirements.md#req-trip-25-light-and-dark-design).
