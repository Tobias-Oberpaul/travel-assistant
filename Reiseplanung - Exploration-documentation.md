# Reiseplanung - Exploration
Project root of a React prototype that turns German or English free-text trip descriptions into editable inline tags without any AI model.

The app is a Vite single-page app. Start at [src](src/src-documentation.md) for implementation; intended behaviour lives in [requirements.md](requirements.md).

## Task routes

- Recognition misses or mislabels a phrase: [engine](src/engine/engine-documentation.md), rules in `recognize.ts`.
- Typing, caret or tag behaviour in the text field: [editor](src/editor/editor-documentation.md) and [Editor](src/components/Editor-documentation.md).
- Add or rename stations, or change how connections are requested: [data](src/data/data-documentation.md).
- The recommended connection or the list of connections looks wrong: [offers](src/engine/offers-documentation.md) and [trip](src/engine/trip-documentation.md).
- Colours, focus ring or shadows: [styles](src/styles-documentation.md).
- Why something is built the way it is: the `Current decisions` section of the owning group document.

Commands: `npm run dev` (local server), `npm run build` (type check + bundle), `npm run --silent docs:finish` (documentation index and check).

<!-- resource-bound:index:start -->
## Navigation

- Group [AGENTS](AGENTS-documentation.md) — Shared agent policy, loaded natively by Kiro and other agents.
- Group [LICENSE](LICENSE-documentation.md) — License of the repository.
- Group [README](README-documentation.md) — Entry point for people opening the repository.
- Group [datenschutz](datenschutz-documentation.md) — Privacy policy of the website (German "Datenschutzerklärung").
- Group [impressum](impressum-documentation.md) — Legal notice of the website (German "Impressum").
- Group [index](index-documentation.md) — Site root: sends visitors to the English page.
- Group [package-lock](package-lock-documentation.md) — npm lockfile pinning the exact dependency tree.
- Group [requirements](requirements-documentation.md) — Central product requirements with stable REQ-TRIP- IDs.
- Directory [de/](de/de-documentation.md) — German app page, served under …/de/.
- Directory [en/](en/en-documentation.md) — English app page, served under …/en/.
- Directory [scripts/](scripts/scripts-documentation.md) — Local documentation tooling copied from the Product Assistant resource-bound-documentation skill.
- Directory [src/](src/src-documentation.md) — Application source: React shell, UI components, editor bridge, recognition engine, the open-data station catalogue and the timetable client.
- Directory [tools/](tools/tools-documentation.md) — Stand-alone helper tools of the project; nothing here is part of the app bundle unless the app imports it.
<!-- resource-bound:index:end -->
