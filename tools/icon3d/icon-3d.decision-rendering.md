# icon-3d.decision-rendering
How a turning 3D icon is rendered from an arbitrary SVG.

Status: proposed

Scope: [`icon-3d.js`](icon-3d.js). Chosen by the agent when building the tool on the user's request (a small isolated tool; a high-quality icon or logo at the top right that also serves as a loading placeholder). Not confirmed by the user yet.

## Question

How can any SVG become a small 3D icon that turns, stays sharp at small sizes, needs no heavy dependency and works as a logo and as a loading placeholder?

## Decision

Stack slices of the same SVG in depth with CSS 3D transforms (see [`icon-3d-documentation.md`](icon-3d-documentation.md)). The shape stays vector, the component has no dependency and no WebGL context, and a recolor attribute drives the color.

## Alternatives considered

- three.js with `SVGLoader` and `ExtrudeGeometry`: real lighting, bevels and materials. Hypothesis: it adds several hundred KB and a WebGL context for one 34 px logo, and the edges are rasterized instead of vector. Not tried here.
- Pre-rendered frames or video: fixed colors and size, large for a crisp result, no recolor. Not tried.
- A flat `rotateY` of the SVG: no depth, the shape disappears edge-on.

## Evidence and limits

- Observation (headless Chromium, 160 px icon, depth 0.16): with 24 slices the icon showed stripes when seen edge-on; with 64 slices the side is nearly solid. `layers="auto"` therefore scales with the depth in px.
- Observation: at 34 px with depth 0.2 the auto count is 17 slices, and the logo reads as a solid body when tilted.
- Limit: the shading is a darkening of back slices plus one highlight, not real lighting; dark colors show little depth shading.
- Unknown: rendering in Safari and Firefox (`filter` on slices in a 3D context has browser quirks), and the cost of 64 slices on low-end phones. Only Chromium was tested.
