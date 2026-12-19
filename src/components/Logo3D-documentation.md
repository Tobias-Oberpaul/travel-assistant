# Logo3D
The logo at the top left of the header, in front of the title, as a small 3D icon that also shows activity.

`Logo3D.tsx` creates an `<icon-3d>` element from [`logo.svg`](../assets/assets-documentation.md) as round tubes (profile `tube`, flat: `contrast` 0 and `gloss` 0, `fan` for side visibility, frontal at rest, mode `static`, `interact="hover drag"`; size, line thickness, color and fan come from `Logo3D.settings.ts`), so at rest it looks like the plain 2D icon and only turning shows the round lines: it spins slowly while hovered, can be grabbed and turned freely, and eases back to its resting pose and appends it to its host span; the element is created in code because the component lives in JavaScript outside `src`, see [icon-3d](../../tools/icon3d/icon-3d-documentation.md). `Logo3D.settings.ts` holds `LOGO_SETTINGS`: `size` (px, 22), `strokeWidth` (px on screen, 1.5), `color` (black `#101012`) and `fan` (degrees, 8). `Logo3D.tsx` derives the tube `thickness` as `strokeWidth / (2 * size / 24)` because the Lucide icon draws 2-unit strokes in a 24-unit box, and sets the size of the host span inline. Observation (2026-12-19, screenshots at 6x): at angle 90 without `fan` the logo vanished, with `fan` 8 a thin band stays visible. The `loading` prop toggles the element's `loading` attribute, which makes it spin. [`App.tsx`](../App.tsx) passes `loading` while the timetable request runs (`offersStatus`) and while the dictation model loads or transcribes. The logo is decorative (`aria-hidden`); the page title stays the accessible name.

It sits inside the `h1` before the title text, so the header measuring in `App.tsx` (title width) includes it. It was first placed at the top right next to "Neue Reise" and moved on the user's request.

## Relevant product requirements

- [REQ-TRIP-20](../../requirements.md#req-trip-20-logo-as-activity-indicator).
