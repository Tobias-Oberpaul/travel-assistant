# useLocation
Browser geolocation with a labelled simulated fallback.

`useLocation.ts` asks for the position only when `request()` is called (first editor focus or a demo), not on page load. Denial, timeout (5 s) or a missing API switch to a simulated position in Munich, with a note shown in the panel footer and the assistant. The position stays in the browser and is only compared with the local catalogue.

## Relevant product requirements

- [REQ-TRIP-10](../../requirements.md#req-trip-10-start-from-the-nearest-station).
