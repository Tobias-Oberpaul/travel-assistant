import { useEffect, useRef } from 'react';
import '../../tools/icon3d/icon-3d.js';
import logoSvg from '../assets/logo.svg?raw';
import { LOGO_SETTINGS as S } from './Logo3D.settings';

/** The icon's strokes are 2 units wide in a 24-unit box; `thickness` multiplies that. */
const THICKNESS = S.strokeWidth / (2 * (S.size / 24));

/** The app logo as a flat, single-color icon of round lines that turns in space: it spins while hovered, can be grabbed and turned, and spins fast while something loads. */
export function Logo3D({ loading = false, hovering = false }: { loading?: boolean; hovering?: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const icon = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement('icon-3d');
    el.setAttribute('svg', logoSvg);
    el.setAttribute('size', String(S.size));
    el.setAttribute('color', S.color);
    el.setAttribute('profile', 'tube');
    el.setAttribute('thickness', THICKNESS.toFixed(3));
    el.setAttribute('contrast', '0'); // flat: no shading, so it looks like the clean 2D icon
    el.setAttribute('gloss', '0');
    el.setAttribute('fan', String(S.fan));
    el.setAttribute('layers', String(S.layers));
    el.setAttribute('angle', '0');
    el.setAttribute('elevation', '0');
    el.setAttribute('mode', 'static');
    el.setAttribute('interact', 'hover drag');
    el.setAttribute('hover-speed', '3');
    host.current?.append(el);
    icon.current = el;
    return () => el.remove();
  }, []);

  useEffect(() => {
    icon.current?.toggleAttribute('loading', loading);
    icon.current?.toggleAttribute('hovering', hovering);
  });

  return <span ref={host} className="logo3d" style={{ width: S.size, height: S.size }} aria-hidden="true" />;
}
