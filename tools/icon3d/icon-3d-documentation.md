# icon-3d
The `<icon-3d>` web component: an SVG as a small 3D icon that can turn.

`icon-3d.js` defines the element and `parseSvg`. It cleans the SVG (removes scripts, event attributes, `foreignObject`), optionally recolors every fill and stroke to `currentColor` (attribute `color`), puts the shape into one `<symbol>` and stacks slices of it that reference the symbol, spread in depth with CSS 3D transforms. There are two profiles. `extrude` stacks identical slices for solid shapes: slices at the back are darkened (`brightness`), a highlight masked by the shape sweeps over the front slice while it turns. `tube` is for outline icons: `tubeify` rewrites every stroke width to `calc(var(--k) * width)` and each slice sets `--k` to the chord of a circle at its depth (`sqrt(1 - u²)`), so the line gets a round cross-section as deep as it is wide; brightness follows `|u|` (bright in the middle, darker at the edges, the same from behind) and round caps become round ends. `thickness` scales all stroke widths. Motion runs in one `requestAnimationFrame` loop that stops when the icon rests, is off screen or the page is hidden. The attributes and their defaults are listed at the top of the file. `icon-3d.d.ts` types it for the app's strict TypeScript.

- Modes (what it does on its own): `swing`, `spin`, `follow` (tilts towards the pointer, anywhere in the window), `static`. The attribute `interact` adds `hover` (spins while the pointer is over it) and `drag` (grab and turn freely with inertia; afterwards it eases back to its pose along the shortest way; the cursor is `grab`/`grabbing`, and `touch-action: none` keeps a touch drag from scrolling). The attribute `loading` spins fast in any mode and is meant for loading placeholders. With `prefers-reduced-motion` nothing moves by itself, the icon rests at `angle` and can still be turned by hand (it then stays where it is left).
- Slice count: `layers="auto"` uses about 2.5 slices per px of depth (12 to 64), because fewer show as stripes when seen edge-on.
- Change implications: a new attribute needs an entry in `observedAttributes` and either a rebuild (shape attributes) or a read in the loop (motion attributes); the playground [index](index-documentation.md) must offer it, and the header comment lists it.
- Colors of shapes that use gradients or several colors are only kept without `color`; dark colors show little depth shading, because darkening cannot make black darker. The tube profile expects outline icons (`fill="none"`); filled shapes inside stay flat. A dot is a zero-length line with round caps (`M16.5 29h.01`), which becomes a sphere.

`icon-3d.decision-rendering.md` records why the icon is built from slices instead of WebGL.

## Current decisions

- [Rendering by slices](icon-3d.decision-rendering.md) `proposed`: stacked SVG slices with CSS 3D instead of a WebGL scene; consult before changing the technique or adding lighting.
