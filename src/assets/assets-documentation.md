# assets
Static assets bundled into the app.

`logo.svg` is the app logo, a train front as one SVG: an original shape in a 48 by 48 box, drawn with `fill="currentColor"` and `fill-rule="evenodd"` so the windshield and the lights are cut-outs, plus two rail pieces below. [Logo3D](../components/Logo3D-documentation.md) imports it as text (`?raw`), recolors it and turns it into the 3D icon. A new logo needs only a new file with a `viewBox`; bold shapes extrude best, thin strokes look wiry at 34 px.

## Relevant product requirements

- [REQ-TRIP-20](../../requirements.md#req-trip-20-logo-as-activity-indicator).

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
<!-- resource-bound:index:end -->
