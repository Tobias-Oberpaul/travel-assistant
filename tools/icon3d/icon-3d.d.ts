// Types for icon-3d.js (a plain JavaScript module, so the app can import it under strict TypeScript).
export function parseSvg(markup: string, color?: string | null): { box: number[]; svg: SVGSVGElement };

export class Icon3D extends HTMLElement {
  /** Counts as hovered (needs `interact` with `hover`), e.g. while a label next to the icon is hovered. */
  hovering: boolean;
  /** Spins fast, for use as a loading placeholder. */
  loading: boolean;
  mode: 'swing' | 'spin' | 'follow' | 'static';
}

declare global {
  interface HTMLElementTagNameMap {
    'icon-3d': Icon3D;
  }
}
