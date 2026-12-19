# icon-3d.decision-rendering
How a turning 3D icon is rendered from an arbitrary SVG.

Status: proposed

Scope: [`icon-3d.js`](icon-3d.js). Chosen by the agent when building the tool on the user's request (a small isolated tool; a high-quality icon or logo in the header that also serves as a loading placeholder). Not confirmed by the user yet.

## Question

How can any SVG become a small 3D icon that turns, stays sharp at small sizes, needs no heavy dependency and works as a logo and as a loading placeholder?

## Decision

Stack slices of the same SVG in depth with CSS 3D transforms (see [`icon-3d-documentation.md`](icon-3d-documentation.md)). The shape stays vector, the component has no dependency and no WebGL context, and a recolor attribute drives the color. Outline icons become round tubes (profile `tube`): the stroke width of each slice follows the chord of a circle, so a line gets a real round cross-section; this was asked for after a first version with flat slices (the user wanted line icons with tube-like lines, kept very simple, that turn on hover and can be grabbed and turned freely).

## Alternatives considered

- three.js with `SVGLoader` and `ExtrudeGeometry`: real lighting, bevels and materials. Hypothesis: it adds several hundred KB and a WebGL context for one 34 px logo, and the edges are rasterized instead of vector. Not tried here.
- Pre-rendered frames or video: fixed colors and size, large for a crisp result, no recolor. Not tried.
- A flat `rotateY` of the SVG: no depth, the shape disappears edge-on.

## Evidence and limits

- Observation (headless Chromium, 160 px icon, depth 0.16): with 24 slices the icon showed stripes when seen edge-on; with 64 slices the side is nearly solid. `layers="auto"` therefore scales with the depth in px.
- Observation (2026-12-19, headless Chromium): the tube profile shows round, shaded lines, spherical dots and round ends at 160 px and still reads as a tube at 36 px with 12 slices. A first version darkened the back half of the tube; spinning then flickered between a bright and a dark side, so the shading is symmetric (`|u|`).
- Observation (2026-12-19): with shading off (`contrast="0"`) the tube profile turns like a flat logo: the line keeps its thickness, the shape narrows, and at rest it is the plain 2D icon. The user preferred this over the shaded look as cleaner (reference: a flat, thin, single-color logo rotating in space).
- Observation: hover spin, drag with inertia and the return to the pose work with simulated mouse input; 12 of 12 scripted pose changes (with rebuilds and screenshots) reached their target.
- Limit: the shading is a darkening of back slices plus one highlight, not real lighting; dark colors show little depth shading.
- Unknown: touch dragging on real devices (only mouse input was simulated).
- Unknown: rendering in Safari and Firefox (`filter` on slices in a 3D context has browser quirks), and the cost of 64 slices on low-end phones. Only Chromium was tested.
