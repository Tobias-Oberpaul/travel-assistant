# icon3d
Tool that turns an SVG into a small turning 3D icon, with a playground page and the web component the app uses for its logo.

Start the playground with `npm run tool:icon3d` (port 5180). It needs a dev server because the page loads a module. The component [icon-3d](icon-3d-documentation.md) is also imported by the app ([Logo3D](../../src/components/Logo3D-documentation.md)), so changes to its attributes or behaviour affect the logo in the header. The tool has no dependencies of its own.
<!-- resource-bound:index:start -->
## Navigation

- Parent directory [tools/](../tools-documentation.md)
- Group [icon-3d](icon-3d-documentation.md) — The icon-3d web component: an SVG as a small 3D icon that can turn.
- Group [index](index-documentation.md) — Playground page of the icon tool: paste or open an SVG, tune the 3D icon, copy the code.
<!-- resource-bound:index:end -->
