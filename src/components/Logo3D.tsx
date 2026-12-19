import { useEffect, useRef } from 'react';
import '../../tools/icon3d/icon-3d.js';
import logoSvg from '../assets/logo.svg?raw';

/** The app logo as a small 3D icon: it follows the pointer and spins while something loads. */
export function Logo3D({ loading = false, size = 34 }: { loading?: boolean; size?: number }) {
  const host = useRef<HTMLSpanElement>(null);
  const icon = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement('icon-3d');
    el.setAttribute('svg', logoSvg);
    el.setAttribute('size', String(size));
    el.setAttribute('color', '#1455c0');
    el.setAttribute('mode', 'follow');
    el.setAttribute('tilt', '28');
    el.setAttribute('depth', '0.2');
    host.current?.append(el);
    icon.current = el;
    return () => el.remove();
  }, [size]);

  useEffect(() => {
    icon.current?.toggleAttribute('loading', loading);
  });

  return <span ref={host} className="logo3d" aria-hidden="true" />;
}
