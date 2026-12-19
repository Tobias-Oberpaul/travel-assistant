import { L } from '../i18n/lang';
// Whether the user folded the trips panel in; kept across visits like the trips themselves.
const KEY = 'reiseplanung.sidebar.v1';

export function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(KEY) === 'collapsed';
  } catch {
    return false; // storage blocked: the panel starts open
  }
}

export function saveSidebarCollapsed(collapsed: boolean) {
  try {
    if (collapsed) localStorage.setItem(KEY, 'collapsed');
    else localStorage.removeItem(KEY);
  } catch {
    /* storage full or blocked: the choice only lasts for this visit */
  }
}

/**
 * Ctrl+Shift+S on every system (⌃⇧S on a Mac), like the dictation's ⌃⇧D. Observation (user,
 * 2026-12-19): ⇧⌘S took a screenshot on the user's Mac instead of folding the panel; the Command key
 * combinations belong to the system and the browser.
 */
export const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const SIDEBAR_SHORTCUT = () => (isApple() ? '⌃⇧S' : L('Strg+⇧+S', 'Ctrl+⇧+S'));
export const isSidebarShortcut = (e: KeyboardEvent) => e.ctrlKey && e.shiftKey && !e.metaKey && !e.altKey && e.code === 'KeyS';
