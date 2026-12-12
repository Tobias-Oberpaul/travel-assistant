# TagPicker
Popover select with search that changes the value or role of one tag.

`TagPicker.tsx` renders a fixed-position dialog next to a tag in the composer or in a sent message (the caller decides what a change does); it opens upwards when there is not enough room below (the composer sits at the bottom of the window). Options come from `pickerOptions` in [`presentation.ts`](../engine/presentation.ts); the search field appears for stations, dates and times, short option lists get a focusable listbox instead. Stations and times show a role switch (Start/Über/Ziel, Abfahrt/Ankunft) that sets `roleOverride`.

Keyboard: arrows move, Enter selects, Escape closes; outside pointer-down closes. "Als Text behalten" and "Entfernen" call back to the editor. Focus return is handled by `App.tsx`.

## Relevant product requirements

- [REQ-TRIP-04](../../requirements.md#req-trip-04-change-a-tag-through-a-searchable-select).
