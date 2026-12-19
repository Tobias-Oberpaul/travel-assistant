// Light or dark design. Without a choice it follows the system; a choice is kept in local storage.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

/** Same key as the boot script in vite.config.ts, which applies it before the first paint. */
export const THEME_KEY = 'reiseplanung.theme.v1';

const DARK = '(prefers-color-scheme: dark)';

function loadChoice(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function saveChoice(theme: Theme | null) {
  try {
    if (theme) localStorage.setItem(THEME_KEY, theme);
    else localStorage.removeItem(THEME_KEY);
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
}

const subscribeSystem = (cb: () => void) => {
  const mq = window.matchMedia(DARK);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/**
 * The design in use and a toggle. `data-theme` on <html> makes the CSS `light-dark()` colors follow
 * it; the meta theme-color follows too, for the browser's own bars.
 */
export function useTheme() {
  const [choice, setChoice] = useState<Theme | null>(loadChoice);
  const system = useSyncExternalStore(subscribeSystem, () => (window.matchMedia(DARK).matches ? 'dark' : 'light'));
  const theme: Theme = choice ?? system;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151517' : '#fbfbfb');
  }, [theme]);

  /** Switches to the other design; choosing the system's design again clears the choice. */
  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    const keep = next === system ? null : next;
    saveChoice(keep);
    setChoice(keep);
  }, [theme, system]);

  return { theme, toggle };
}
