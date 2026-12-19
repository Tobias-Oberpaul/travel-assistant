/** Look of the header logo. Change the values here; `Logo3D.tsx` derives everything else from them. */
export const LOGO_SETTINGS = {
  /** Edge length of the logo in px. */
  size: 22,
  /** Line thickness in px as drawn on screen (the 24-unit icon scales with `size`). */
  strokeWidth: 1.5,
  /** Color of the lines. */
  color: '#101012',
  /** Degrees by which the slices of the tube are fanned out so the logo stays visible edge-on (see `fan` in icon-3d). */
  fan: 10,
  /** Number of slices of the tube. Few slices keep the front view as thin as the plain icon: with many, the antialiased edges of nearly equal slices add up and the line looks too bold and jagged. */
  layers: 5,
};
