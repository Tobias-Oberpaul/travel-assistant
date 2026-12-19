# sidebar
Whether the trips panel is folded in, kept across visits.
`sidebar.ts` stores the choice under the key `reiseplanung.sidebar.v1` in local storage (`collapsed`, or no entry for open); `loadSidebarCollapsed` falls back to open when storage is blocked, `saveSidebarCollapsed` silently keeps the choice for the visit only when it cannot save. `SIDEBAR_SHORTCUT` is the label of the shortcut for the tooltip: ⇧⌘S on Apple devices (`isApple`, from `navigator.platform`), otherwise Strg+⇧+S.
## Relevant product requirements
- [REQ-TRIP-23](../../requirements.md#req-trip-23-trips-panel).
