import { useEffect, useRef } from 'react';
import '../../tools/icon3d/icon-3d.js';
import logoSvg from '../assets/logo.svg?raw';
import { LOGO_SETTINGS as S } from './Logo3D.settings';

/** The icon's strokes are 2 units wide in a 24-unit box; `thickness` multiplies that. */
const THICKNESS = S.strokeWidth / (2 * (S.size / 24));

/** The app logo as a flat, single-color icon of round lines that turns in space: it spins while hovered, can be grabbed and turned, and spins fast while something loads. */
export function Logo3D({ loading = false, hovering = false, dark = false }: { loading?: boolean; hovering?: boolean; dark?: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const icon = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement('icon-3d');
    el.setAttribute('svg', logoSvg);
    el.setAttribute('size', String(S.size));
    el.setAttribute('profile', 'tube');
    el.setAttribute('thickness', THICKNESS.toFixed(3));
    el.setAttribute('contrast', '0'); // flat: no shading, so it looks like the clean 2D icon
    el.setAttribute('angle', '0');
    el.setAttribute('elevation', '0');
    el.setAttribute('mode', 'static');
    el.setAttribute('interact', 'hover drag');
    el.setAttribute('hover-speed', '3');
    el.setAttribute('color', dark ? S.darkColor : S.color); // later changes: the effect below
    host.current?.append(el);
    icon.current = el;
    return () => el.remove();
  }, []);

  useEffect(() => {
    // Changing the color rebuilds the 3D icon, so it is only set when it differs.
    const color = dark ? S.darkColor : S.color;
    if (icon.current && icon.current.getAttribute('color') !== color) icon.current.setAttribute('color', color);
    icon.current?.toggleAttribute('loading', loading);
    icon.current?.toggleAttribute('hovering', hovering);
  });

  return <span ref={host} className="logo3d" style={{ width: S.size, height: S.size }} aria-hidden="true" />;
}
