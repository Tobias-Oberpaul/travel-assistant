# ThemeButton
Button that switches between the light and the dark design.
`ThemeButton.tsx` is a toggle button (`aria-pressed` = dark) labelled "Dunkles Design". In the header it is a square icon button (`icon-button`: sun in the light design, moon in the dark one) with a tooltip that names the design it switches to, opening below and ending at the button (`tip--below-end`), because it sits at the right edge. With `labelled` it is a full-width row with icon, label and state ("An"/"Aus") for the phone menu (`setting`). The state comes from [theme](../store/theme-documentation.md).
## Relevant product requirements
- [REQ-TRIP-25](../../requirements.md#req-trip-25-light-and-dark-design).
