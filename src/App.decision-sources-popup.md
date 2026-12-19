# App.decision-sources-popup
Where the required data attribution and the source link are shown.

Status: accepted

Scope: the "Open Source" button and popup in [`App.tsx`](App.tsx). Decided by the user over several messages on 2026-12-19: the hint line under the input was too noisy, so it moved behind a button, and the button became a text button that also links the repository.

## Question

Transitous requires visible attribution and the station data is under ODbL. How can the interface show them without a permanent line of small print under the input?

## Decision

A ghost text button "Open Source" sits in the footer row below the composer, next to "Impressum" and "Datenschutz" (first fixed in the bottom-right corner of the window; moved on 2026-12-19 because it covered the composer in narrower layouts). It opens a popup with the link to the source repository (`REPO_URL`), the timetable source (Transitous), the station source (Trainline, ODbL) and, when a position is in use, the position source (GPS or simulated). The popup closes on a click outside, Esc or a second click. The keyboard hints ("Enter sendet", "Tab übernimmt den Vorschlag") are no longer visible; they remain as screen-reader text.

## Alternatives considered

- The permanent hint line under the input (first version). Rejected by the user as unnecessary information.
- An icon button: first an "i", then a database icon. Replaced: an "i" says "info" while the popup shows sources, and neither icon says "open source". The text button also links the repository.

## Consequences

- Unknown: whether Transitous accepts a popup behind one click as "visible attribution". Revisit this before the repository or the app becomes public, and see the usage terms linked in [`transitous-documentation.md`](data/transitous-documentation.md).
- Observation: the repository is private, so the link shows a 404 page to everyone without access until the first release.
- New data sources need an entry in the popup.
