# icon-3d
The `<icon-3d>` web component: an SVG as a small 3D icon that can turn.

`icon-3d.js` defines the element and `parseSvg`. It cleans the SVG (removes scripts, event attributes, `foreignObject`), optionally recolors every fill and stroke to `currentColor` (attribute `color`), puts the shape into one `<symbol>` and stacks slices of it that reference the symbol, spread in depth with CSS 3D transforms. Slices at the back are darkened (`brightness`), a highlight masked by the shape sweeps over the front slice while it turns. Motion runs in one `requestAnimationFrame` loop that stops when the icon rests, is off screen or the page is hidden. The attributes and their defaults are listed at the top of the file. `icon-3d.d.ts` types it for the app's strict TypeScript.

- Modes: `swing`, `spin`, `follow` (tilts towards the pointer, anywhere in the window), `static`. The attribute `loading` spins fast in any mode and is meant for loading placeholders. With `prefers-reduced-motion` the icon rests at `angle`.
- Slice count: `layers="auto"` uses about 2.5 slices per px of depth (12 to 64), because fewer show as stripes when seen edge-on.
- Change implications: a new attribute needs an entry in `observedAttributes` and either a rebuild (shape attributes) or a read in the loop (motion attributes); the playground [index](index-documentation.md) must offer it, and the header comment lists it.
- Colors of shapes that use gradients or several colors are only kept without `color`; dark colors show little depth shading, because darkening cannot make black darker.

`icon-3d.decision-rendering.md` records why the icon is built from slices instead of WebGL.

## Current decisions

- [Rendering by slices](icon-3d.decision-rendering.md) `proposed`: stacked SVG slices with CSS 3D instead of a WebGL scene; consult before changing the technique or adding lighting.
