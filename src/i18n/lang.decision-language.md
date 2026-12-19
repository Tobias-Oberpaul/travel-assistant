# lang.decision-language
How the tool works in German and in English, input included.
Status: accepted
Scope: [`lang.ts`](lang.ts), [`rules-en.ts`](../engine/rules-en.ts) and every visible text. Decided by the user on 2026-12-19: a DE/EN toggle, and "the complete input should also work in English".
## Question
How can free text be understood in two languages without a language model, and how are about 300 visible texts kept in two languages?
## Decision
- Input: a second, separate rule set (`RULES_EN`, `ROLES_EN`) beside the German one (`RULES_DE`, `ROLES_DE`), sharing the station table and the station rule (`rules-shared.ts`). The engine in `recognize.ts` picks the rules of the current language; role resolution uses the language the message was written in.
- Texts: inline `L(de, en)` at the place of use, the language as module state.
## Alternatives considered
- Translating English input to German and running the German rules: Hypothesis (not tried): word order and idioms ("two of us", "by 6 pm") do not map word by word, so the German rules would miss them; it would also need a translation table as large as a rule set.
- A language model for English only: rejected by REQ-TRIP-06 (no AI for understanding).
- Running both rule sets on every text: Hypothesis (not tried): German words that are English words or names ("ab", "an", "die", "Hof", "Lauf") would create tags in English sentences; one language at a time is predictable.
- A key-based message catalogue (`t('chip.alone')`): more indirection for a prototype with two languages; inline pairs keep both texts visible together. Revisit for a third language.
## Consequences
- Observation (2026-12-19, `npm run test:lang`): the 37 German corpus cases were unchanged after the refactor; 51 English cases (sentences and every answer-chip text) gave the intended tags and roles.
- Dates in English are read day first ("24/12", UK style), times are shown in 24-hour format in both languages and read with am/pm in English.
- Station names stay the official ones ("München Hbf", "Köln Hbf") in both languages, because trains, timetables and booking links use them; English city names are extra spellings (`CITY_EN` in [stations](../data/stations-documentation.md)).
- The imprint and the privacy page stay German (legal texts); in English their links are named "Imprint" and "Privacy".
- Unknown: dictation in English with real speech; Whisper gets `language: 'english'`, but only the text path was tested.
