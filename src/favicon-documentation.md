# favicon
The browser tab icon, made from the app logo.
`favicon.ts` builds the favicon from [`logo.svg`](assets/assets-documentation.md) and the color in [`Logo3D.settings.ts`](components/Logo3D-documentation.md) (`faviconSvg`), so the tab icon and the header logo always match; `installFavicon` sets it as a `data:` URL on `<link rel="icon">` and is called once from [`main.tsx`](main.tsx). `currentColor` is replaced with the logo color, and a `prefers-color-scheme: dark` rule draws the lines light (`DARK_COLOR`), because a black icon disappears in dark tab bars. The stroke width is the one in `logo.svg` (2 on 24 units), not the thinner `strokeWidth` of the header logo, so the lines stay readable at 16 px.
- It is a flat SVG; the 3D logo is not used for the tab.
- The icon appears when the script runs, not with the HTML.
- Unknown: browsers without SVG favicon support show the default icon; there is no PNG or ICO fallback. Only Chromium was tested.
## Relevant product requirements
- [REQ-TRIP-20](../requirements.md#req-trip-20-logo-as-activity-indicator).
