# datenschutz
Privacy policy of the website (German "Datenschutzerklärung").
`datenschutz.html` is a static page like the [imprint](impressum-documentation.md). It describes what the app actually sends, as recorded on 2026-12-19: a page visit only loads the site's own files; planning sends station coordinates, day, time and options to Transitous; the first dictation downloads the Whisper model from Hugging Face; booking links carry the trip to bahn.de, SBB or ÖBB; trips and the panel state stay in local storage; the device position is used only locally.
- Change implications: any new request to another host, any new stored data or a change of the Content Security Policy in `vite.config.ts` must be reflected here.
- Hosting: GitHub Pages (GitHub, Inc., USA), deployed by `.github/workflows/pages.yml`. A different host needs this section changed.
- It is a draft written from the app's behaviour, not legal advice.
## Relevant product requirements
- [REQ-TRIP-24](requirements.md#req-trip-24-legal-notice-and-privacy-policy).
