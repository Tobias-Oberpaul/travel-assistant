# lang
Current language, its switch and the `L(de, en)` text helper.
`lang.ts` keeps the language as module state (`getLang`, `setLang`, `useLang` for React), because the rule engine is plain functions called from everywhere. Without a stored choice (local storage `reiseplanung.lang.v1`) it is German for German browsers and English otherwise. `setLang(lang, true)` saves it, sets `<html lang>` and notifies `useLang`; [App](../App-documentation.md) reads `useLang()` and lists `lang` in the memo dependencies of the thread and the trip, so every reply is derived again in the new language (replies are never stored). `L('Neue Reise', 'New trip')` returns the text of the current language; both texts stay together where they are used.
- A text function or a getter must be used for texts built at module load (labels in `AGE_GROUPS`, `STATION_ROLES`, `CARDS`, `PLATFORMS`): a plain string there would freeze in the language at load time.
- What a message means does not depend on the current language: each stored user message keeps the language it was written in (`StoredUserMessage.lang` in [thread](../engine/thread-documentation.md)), and `resolveRoles` reads its direction words in that language. Entities are language neutral; `who` of companions stays the German noun and is shown through `whoLabel` ([travellers](../engine/travellers-documentation.md)).
- Change implications: a new visible text needs both languages; a new answer chip needs a `send` text that the rules of its language recognise (checked by `npm run test:lang`, see [lang-corpus](../../scripts/lang-corpus-documentation.md)).

`lang.decision-language.md` records why the input is understood by a second rule set instead of translation or a model, and why the texts sit inline.
## Current decisions
- [Language support](lang.decision-language.md) `accepted`: a separate English rule set and inline `L(de, en)` texts; consult before adding a language or moving texts into a catalogue.
## Relevant product requirements
- [REQ-TRIP-26](../../requirements.md#req-trip-26-german-and-english).
