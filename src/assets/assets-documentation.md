# assets
Static assets bundled into the app.

`logo.svg` is the app logo for now: the icon "map-pin-check" from [Lucide](https://lucide.dev) (ISC license, notice in [`LICENSE`](../../LICENSE)), taken unchanged except for the `width` and `height` attributes. It is an outline on a 24 by 24 grid with strokes of width 2 (round caps and joins, `fill="none"`): the pin as one open line, a ring and a check mark. It replaced a train front drawn for the project; a project logo can replace this file. [Logo3D](../components/Logo3D-documentation.md) imports it as text (`?raw`), recolors it and turns it into the 3D icon; [favicon](../favicon-documentation.md) uses it for the browser tab. A new logo needs only a new file with a `viewBox`; it should be an outline with few, bold strokes, because [Logo3D](../components/Logo3D-documentation.md) turns every stroke into a round tube.

## Relevant product requirements

- [REQ-TRIP-20](../../requirements.md#req-trip-20-logo-as-activity-indicator).

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
- Directory [examples/](examples/examples-documentation.md) — Small destination photos for the example cards on the start screen.
<!-- resource-bound:index:end -->
