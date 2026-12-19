# sidebar
Whether the trips panel is folded in, kept across visits.
`sidebar.ts` stores the choice under the key `reiseplanung.sidebar.v1` in local storage (`collapsed`, or no entry for open); `loadSidebarCollapsed` falls back to open when storage is blocked, `saveSidebarCollapsed` silently keeps the choice for the visit only when it cannot save. `isSidebarShortcut` matches Ctrl+Shift+S on every system (by the physical key `KeyS`, which is S on QWERTY and QWERTZ keyboards); `SIDEBAR_SHORTCUT` is its label for the tooltip: ⌃⇧S on Apple devices (`isApple`, from `navigator.platform`), otherwise Strg+⇧+S. Observation (user, 2026-12-19): the first shortcut, ⇧⌘S, took a screenshot on the user's Mac; Control combinations are like the dictation's ⌃⇧D.
## Relevant product requirements
- [REQ-TRIP-23](../../requirements.md#req-trip-23-trips-panel).
