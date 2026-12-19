# tube-3d
The three.js part of the tube profile: real tube geometry for an icon.

`tube-3d.js` exports `createTubeView({ lines, box, size, thickness, contrast, color })` and returns `{ canvas, render(rx, ry), dispose() }`. For each line (center line points in SVG user units, `closed`, stroke `width`, from `sampleStrokes` in [icon-3d](icon-3d-documentation.md)) it builds a `CatmullRomCurve3` (centripetal, so it does not overshoot) and a `TubeGeometry` of 14 radial segments whose radius is `width * thickness * scale / 2` (px); open lines get a `SphereGeometry` at both ends for round caps. Y is flipped (SVG down, three.js up) and the icon is centered on its viewBox. The camera is a perspective camera five icon sizes away, which is the slight perspective of the old CSS version, and the canvas is 1.3 times the icon so a turning icon is not cropped. `render(rx, ry)` takes CSS-style angles in degrees (the sign of x is flipped for three.js).

- Named imports from `three` keep the bundle to the used classes; the module is loaded with `import()` only when a tube icon is built. It throws when WebGL is unavailable (the caller keeps the flat icon).
- `dispose()` frees geometries, material and the WebGL context (`forceContextLoss`); every icon holds one context and browsers allow about 16.
- Change implications: a new look (more radial segments, other material, light) changes the file only; a new attribute still needs to be read in `icon-3d.js` and offered in the playground. The three.js version is pinned exactly in `package.json` (MIT).

Why it is real geometry and not CSS: [icon-3d.decision-rendering.md](icon-3d.decision-rendering.md).
