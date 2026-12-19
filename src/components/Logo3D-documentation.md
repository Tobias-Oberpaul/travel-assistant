# Logo3D
The logo at the top left of the header, in front of the title, as a small 3D icon that also shows activity.

`Logo3D.tsx` creates an `<icon-3d>` element from [`logo.svg`](../assets/assets-documentation.md) as round tubes (profile `tube`, thickness 0.85, flat: `contrast` 0 and `gloss` 0, frontal at rest, blue `#1455c0`, mode `static`, `interact="hover drag"`), so at rest it looks like the plain 2D icon and only turning shows the round lines: it spins slowly while hovered, can be grabbed and turned freely, and eases back to its resting pose and appends it to its host span; the element is created in code because the component lives in JavaScript outside `src`, see [icon-3d](../../tools/icon3d/icon-3d-documentation.md). The `loading` prop toggles the element's `loading` attribute, which makes it spin. [`App.tsx`](../App.tsx) passes `loading` while the timetable request runs (`offersStatus`) and while the dictation model loads or transcribes. The logo is decorative (`aria-hidden`); the page title stays the accessible name.

It sits inside the `h1` before the title text, so the header measuring in `App.tsx` (title width) includes it. It was first placed at the top right next to "Neue Reise" and moved on the user's request.

## Relevant product requirements

- [REQ-TRIP-20](../../requirements.md#req-trip-20-logo-as-activity-indicator).
