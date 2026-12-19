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

/** ⇧⌘S on Apple devices, Ctrl+Shift+S elsewhere (the label shown in the tooltip). */
export const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const SIDEBAR_SHORTCUT = () => (isApple() ? '⇧⌘S' : 'Strg+⇧+S');
