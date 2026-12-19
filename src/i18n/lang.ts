// The language of the tool: German or English. It is module state rather than a React context,
// because the rule engine (recognition, replies, labels) is plain functions called from everywhere;
// App.tsx re-renders on a change (useLang), and replies are derived again on every render anyway.
import { useSyncExternalStore } from 'react';

export type Lang = 'de' | 'en';

const isLang = (v: unknown): v is Lang => v === 'de' || v === 'en';

// Each language has its own page: …/en/ and …/de/ (see vite.config.ts). The folder decides.
const LANG_DIR = /\/(en|de)\/(index\.html)?$/;

/** The language folder of the address, or null outside one (tests). */
function fromPath(): Lang | null {
  const m = LANG_DIR.exec(location.pathname);
  return m ? (m[1] as Lang) : null;
}

/**
 * Moves the address to the page of `lang` without a reload or a history entry, so it can be copied.
 * Reloading it opens that page, which exists as a file. `?lang=` of an old link is dropped.
 */
function toPath(lang: Lang) {
  if (!fromPath()) return;
  const url = new URL(location.href);
  url.pathname = url.pathname.replace(LANG_DIR, `/${lang}/`);
  url.searchParams.delete('lang');
  history.replaceState(history.state, '', url);
}

function initial(): Lang {
  const lang = fromPath() ?? 'en';
  // An old link (…/?lang=de, before the folders) that names the other language opens that page.
  const linked = new URLSearchParams(location.search).get('lang')?.toLowerCase();
  if (isLang(linked) && fromPath()) toPath(linked);
  return isLang(linked) ? linked : lang;
}

let current: Lang = typeof window === 'undefined' ? 'de' : initial();
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

/** Changes the language and, unless `persist` is false (tests), the address to its page. */
export function setLang(lang: Lang, persist = false) {
  if (lang === current) return;
  current = lang;
  if (persist) toPath(lang);
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  for (const l of listeners) l();
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** The current language; re-renders the component when it changes. */
export const useLang = () => useSyncExternalStore(subscribe, getLang, getLang);

/**
 * The text in the current language: `L('Neue Reise', 'New trip')`. Both texts stay next to each
 * other in the code that uses them, so a change in one language is seen with the other.
 */
export const L = (de: string, en: string): string => (current === 'en' ? en : de);
