// The language of the tool: German or English. It is module state rather than a React context,
// because the rule engine (recognition, replies, labels) is plain functions called from everywhere;
// App.tsx re-renders on a change (useLang), and replies are derived again on every render anyway.
import { useSyncExternalStore } from 'react';

export type Lang = 'de' | 'en';

export const LANG_KEY = 'reiseplanung.lang.v1';

const isLang = (v: unknown): v is Lang => v === 'de' || v === 'en';

/** The language named in the address (`?lang=en`), so a link can open the tool in a language. */
function fromUrl(): Lang | null {
  const v = new URLSearchParams(location.search).get('lang')?.toLowerCase();
  return isLang(v) ? v : null;
}

/** Writes the language into the address without a reload or a history entry, so it can be copied. */
function toUrl(lang: Lang) {
  const url = new URL(location.href);
  if (url.searchParams.get('lang') === lang) return;
  url.searchParams.set('lang', lang);
  history.replaceState(history.state, '', url);
}

function initial(): Lang {
  const linked = fromUrl();
  if (linked) {
    // A link that names a language counts as the visitor's choice.
    try {
      localStorage.setItem(LANG_KEY, linked);
    } catch {
      /* the choice lasts for this visit */
    }
    return linked;
  }
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (isLang(v)) return v;
  } catch {
    /* no storage (tests, blocked): fall through */
  }
  // Without a choice: German for German-speaking browsers, English for everyone else.
  const nav = typeof navigator === 'undefined' ? 'de' : (navigator.languages?.[0] ?? navigator.language ?? 'de');
  return /^de\b/i.test(nav) ? 'de' : 'en';
}

let current: Lang = typeof window === 'undefined' ? 'de' : initial();
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

/** Changes the language (and saves it unless `persist` is false, e.g. in tests). */
export function setLang(lang: Lang, persist = false) {
  if (lang === current) return;
  current = lang;
  if (persist) {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* the choice lasts for this visit */
    }
    toUrl(lang);
  }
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
