# lang.decision-language-address
How the address names the language of the tool.

Status: accepted
Scope: [`lang.ts`](lang.ts), [`vite.config.ts`](../../vite.config.ts), the pages [`index.html`](../../index.html), [`en/index.html`](../../en/index.html) and [`de/index.html`](../../de/index.html). Decided by the user on 2026-12-20: `/travel-assistant/en/` and `/travel-assistant/de/` "to be consistent", and "main language always English".

## Question
How can a link open the tool in a given language, and what does the bare address show?

## Decision
One HTML page per language in its own folder (`en/`, `de/`), both loading the same JavaScript and CSS. Each carries `lang`, title, description, `canonical` and `hreflang` links to the other. The site root only redirects to `en/` (to `de/` for an old `?lang=de` link). The folder decides the language; nothing about the language is stored.

## Alternatives
- `?lang=de|en` on one page (shipped on 2026-12-19, replaced the next day): simple, but every language shares one HTML document. Hypothesis (not measured): search engines and link previews treat it as one page and read the German or English text only after JavaScript runs.
- English at the root and German under `/de/`, as on the user's other site (`tobias-oberpaul.github.io/aic/`). Observation (2026-12-20, fetched): there `/aic/en/` answers 404, so a guessed English address fails. Rejected by the user in favour of a folder for each language.
- Redirecting the root by the browser's language or an earlier choice: rejected by the user ("main language always English"); a shared bare link then shows the same page to everyone.

## Consequences
- Switching moves the address to the other folder with `history.replaceState`; a reload opens that page, which exists as a file on the static host.
- Links from the app to files at the site root start with `../`; `theme-boot.js` is referenced relative to each page (`toRoot` in `vite.config.ts`).
- The legal pages link back to `./`, the root, so they lead to English. Unknown: whether German visitors mind; the browser's back button keeps their page.
- Observation (2026-12-20, built site served under `/travel-assistant/`, headless Chromium): the root, `?lang=de`, `?lang=EN#x`, `en/`, `de/` and `en/?lang=de` each opened the expected page; switching added no history entry and survived a reload; imprint, privacy, licenses and robots.txt answered 200; a trip started on `de/` appeared on `en/` and got 4 connections.
