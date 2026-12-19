# Agent instructions
Shared policy for agents working on the rule-based travel-input exploration (React + Vite).

## Language

Write all repository content and project documentation in English, regardless of the conversation language. UI copy is German and English: every visible text is written as `L('Deutsch', 'English')` (see `src/i18n/lang-documentation.md`), and English input has its own rules (`src/engine/rules-en.ts`). Run `npm run test:lang` after changes to recognition or answer chips.

## Choose context by question

| Need | Start here |
| --- | --- |
| Intended behaviour | [requirements.md](requirements.md) (IDs `REQ-TRIP-*`). |
| Where to change something | [Project navigation](Reiseplanung%20-%20Exploration-documentation.md), then the owning directory document. |
| Why the editor works this way | [Editor documentation](src/components/Editor-documentation.md) and its linked decision record. |

Do not load all history. Requirements change only for intentional behaviour changes, never to match a defect. Decision statuses: `exploring`, `proposed`, `accepted`, `superseded`, `abandoned`; requirement statuses: `active`, `proposed`, `retired`.

## Documentation

Implementation documentation lives beside resources: each file group (`name` before the first dot) has `<group>-documentation.md`; each directory with multiple files has `<directory>-documentation.md`. Line 1 is `# name`, line 2 a short description. Navigation between `resource-bound:index` markers is generated. Keep statements true when files change; do not make cosmetic edits.

Skills: `.kiro/skills/` (product-requirements, resource-bound-documentation, decision-records).

## Finish

After a prompt that changed files, run once:

```sh
npm run build
npm run --silent docs:finish
```
