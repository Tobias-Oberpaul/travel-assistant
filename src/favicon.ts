// The browser tab icon: the same logo as in the header (assets/logo.svg) in the logo's color.
import logoSvg from './assets/logo.svg?raw';
import { LOGO_SETTINGS } from './components/Logo3D.settings';

/** Light lines for dark tab bars, where the black logo would disappear. */
const DARK_COLOR = '#f2f2f3';

export function faviconSvg(svg = logoSvg, color = LOGO_SETTINGS.color): string {
  return svg
    .replace(/currentColor/g, color)
    .replace(/<svg([^>]*)>/, `<svg$1><style>@media (prefers-color-scheme: dark) { svg { stroke: ${DARK_COLOR}; } }</style>`);
}

/** Sets the logo as the page's favicon (replaces an existing one). */
export function installFavicon() {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]') ?? document.head.appendChild(document.createElement('link'));
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.href = `data:image/svg+xml,${encodeURIComponent(faviconSvg())}`;
}
