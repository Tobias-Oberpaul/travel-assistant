# index
Site root: sends visitors to the English page.
`index.html` holds no app. In the build, `root-redirect.js` (emitted by `vite.config.ts`, a file because the Content Security Policy forbids inline scripts) replaces the address with `en/`, or with `de/` for an old `?lang=de` link, keeping the hash; a meta refresh to `en/` and two plain links cover browsers without JavaScript. The page is `noindex` and names `en/` as canonical. English is the main language, so the root never follows the browser's language ([language in the address](src/i18n/lang.decision-language-address.md)). The app itself is [`en/index.html`](en/index-documentation.md) and [`de/index.html`](de/index-documentation.md).
## Relevant product requirements
- [REQ-TRIP-26](requirements.md#req-trip-26-german-and-english).
