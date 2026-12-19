# Logo3D
The logo at the top right of the header, as a small 3D icon that also shows activity.

`Logo3D.tsx` creates an `<icon-3d>` element from [`logo.svg`](../assets/assets-documentation.md) (blue `#1455c0`, depth 0.2, mode `follow` with a range of 28°) and appends it to its host span; the element is created in code because the component lives in JavaScript outside `src`, see [icon-3d](../../tools/icon3d/icon-3d-documentation.md). The `loading` prop toggles the element's `loading` attribute, which makes it spin. [`App.tsx`](../App.tsx) passes `loading` while the timetable request runs (`offersStatus`) and while the dictation model loads or transcribes. The logo is decorative (`aria-hidden`); the page title stays the accessible name.

It sits in `.app__actions` next to "Neue Reise", which the header measuring in `App.tsx` counts as one block.

## Relevant product requirements

- [REQ-TRIP-20](../../requirements.md#req-trip-20-logo-as-activity-indicator).
