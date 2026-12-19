# assets
Static assets bundled into the app.

`logo.svg` is the app logo, a train front as a simple outline: an original shape in a 48 by 48 box, drawn with strokes of width 4 (round caps and joins, `fill="none"`): the body, one line for the windshield, two dots for the lights (zero-length lines) and two feet. [Logo3D](../components/Logo3D-documentation.md) imports it as text (`?raw`), recolors it and turns it into the 3D icon. A new logo needs only a new file with a `viewBox`; it should be an outline with few, bold strokes, because [Logo3D](../components/Logo3D-documentation.md) turns every stroke into a round tube.

## Relevant product requirements

- [REQ-TRIP-20](../../requirements.md#req-trip-20-logo-as-activity-indicator).

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
<!-- resource-bound:index:end -->
