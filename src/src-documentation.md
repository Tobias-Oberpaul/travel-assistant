# src
Application source: React shell, UI components, editor bridge, recognition engine, the open-data station catalogue and the timetable client.

Data flows one way: [data](data/data-documentation.md) → [engine](engine/engine-documentation.md) (pure functions, no DOM) → [editor](editor/editor-documentation.md) (DOM ↔ segment model) → [components](components/components-documentation.md) → `App.tsx`. The location comes from [hooks](hooks/hooks-documentation.md), speech input from [dictation](dictation/dictation-documentation.md).

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [Reiseplanung - Exploration/](../Reiseplanung%20-%20Exploration-documentation.md)
- Group [App](App-documentation.md) — Chat shell: message history, trip bar, composer, tag picker and tooltip.
- Group [favicon](favicon-documentation.md) — The browser tab icon, made from the app logo.
- Group [legal](legal-documentation.md) — Stylesheet of the static legal pages.
- Group [main](main-documentation.md) — React entry point.
- Group [styles](styles-documentation.md) — Global stylesheet with design tokens and all component styles.
- Directory [assets/](assets/assets-documentation.md) — Static assets bundled into the app.
- Directory [components/](components/components-documentation.md) — React UI components: the tag editor used as chat composer, its searchable picker, chat messages, the trip bar and icons.
- Directory [data/](data/data-documentation.md) — Station catalogue (all German stations from open data) and the open-data timetable client.
- Directory [dictation/](dictation/dictation-documentation.md) — Speech input for the composer: recording, local Whisper transcription and station-name correction.
- Directory [editor/](editor/editor-documentation.md) — Bridge between the contentEditable DOM and the segment model used by the engine.
- Directory [engine/](engine/engine-documentation.md) — Rule-based language layer: recognition, role resolution, completion, dates and display labels. No DOM, no network, no model.
- Directory [hooks/](hooks/hooks-documentation.md) — React hooks for browser capabilities.
- Directory [i18n/](i18n/i18n-documentation.md) — The tool's language (German or English) and the helper for texts in both.
- Directory [store/](store/store-documentation.md) — Browser-side state that outlives a page load.
<!-- resource-bound:index:end -->
