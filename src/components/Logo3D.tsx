import { useEffect, useRef } from 'react';
import '../../tools/icon3d/icon-3d.js';
import logoSvg from '../assets/logo.svg?raw';

/** The app logo as a small 3D icon of round tubes: it spins while hovered, can be grabbed and turned, and spins fast while something loads. */
export function Logo3D({ loading = false, size = 36 }: { loading?: boolean; size?: number }) {
  const host = useRef<HTMLSpanElement>(null);
  const icon = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement('icon-3d');
    el.setAttribute('svg', logoSvg);
    el.setAttribute('size', String(size));
    el.setAttribute('color', '#1455c0');
    el.setAttribute('profile', 'tube');
    el.setAttribute('thickness', '1.5');
    el.setAttribute('contrast', '0.85');
    el.setAttribute('elevation', '-10');
    el.setAttribute('mode', 'static');
    el.setAttribute('interact', 'hover drag');
    el.setAttribute('hover-speed', '3');
    host.current?.append(el);
    icon.current = el;
    return () => el.remove();
  }, [size]);

  useEffect(() => {
    icon.current?.toggleAttribute('loading', loading);
  });

  return <span ref={host} className="logo3d" aria-hidden="true" />;
}
