# icon-3d.decision-rendering
How a turning 3D icon is rendered from an arbitrary SVG.

Status: accepted

Scope: [`icon-3d.js`](icon-3d.js) and [`tube-3d.js`](tube-3d.js). The tube part was decided by the user on 2026-12-19 ("a real 3D tube, with three.js if it does not work with HTML/CSS"). The CSS slices for solid shapes (`extrude`) are the agent's choice and not confirmed by the user.

## Question

How can an outline icon become a small 3D icon with round lines that turns, stays sharp at small sizes, is as thin as the plain icon at rest, and works as a logo and as a loading placeholder?

## Decision

- Profile `tube`: real geometry with three.js. Every stroke is sampled along its center line and becomes a `TubeGeometry` with a circular cross section; open ends get a sphere. The module `tube-3d.js` imports only the parts of three.js it uses and is loaded on demand. Without WebGL the flat icon is shown.
- Profile `extrude` (solid shapes): stacked slices of the same SVG with CSS 3D transforms (see [`icon-3d-documentation.md`](icon-3d-documentation.md)), no dependency and no WebGL context.

## Alternatives considered

- CSS slices for tubes (used first, replaced): every slice had the stroke width of a circle's chord at its depth. It does not give a real tube. Observation (2026-12-19): the antialiased edge pixels of several almost equally wide slices add up in alpha, so at 22 px the line was clearly bolder than the plain icon and the edges were stair-stepped, and fewer slices (3 to 5) only reduced that. Seen edge-on a stack of flat slices has no width and the logo disappeared; a small fan of the slices (`fan`) kept a striped band visible. The user asked for a real tube instead.
- A custom WebGL shader without three.js: Hypothesis: smaller, but more code to write and maintain for the same result. Not tried; the user named three.js as the fallback.
- Pre-rendered frames or video: fixed colors and size, large for a crisp result, no recolor. Not tried.
- A flat `rotateY` of the SVG: no depth, the shape disappears edge-on.

## Evidence and limits

- Observation (2026-12-19, headless Chromium with software WebGL, 22 px logo, device pixel ratio 4): the flat tube at rest matches the plain SVG in thickness and edges; turned by simulated mouse drag to 45°, 90° and 135° it stays a round line with a visible cross section, and at 90° it is visible from the side instead of vanishing.
- Observation: the three.js code is a separate chunk of about 544 kB (135 kB gzipped) that loads only when a tube icon is created; the main bundle is not affected.
- Observation: hover spin, drag with inertia and the return to the pose work with simulated mouse input.
- Limit: filled shapes without a stroke are not drawn in the tube profile; the center line is a polyline of 0.25-unit steps smoothed by a Catmull-Rom curve, so very sharp corners are slightly rounded.
- Unknown: touch dragging on real devices (only mouse input was simulated), and rendering on real GPUs and in Safari and Firefox (only Chromium with software WebGL was tested).
- Unknown: cost of loading three.js on slow connections; until it loads the flat icon is shown.
