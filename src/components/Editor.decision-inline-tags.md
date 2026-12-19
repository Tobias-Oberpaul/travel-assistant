# Editor.decision-inline-tags
How recognised fragments become editable inline tags and when the editor commits them.

Status: accepted

Scope: the editing surface in [`Editor.tsx`](Editor.tsx) and the commit timing in [`recognize.ts`](../engine/recognize.ts). Chosen by the agent while building the prototype. Accepted on 2026-12-19 under the owner's delegation, after the editor had been used through all iterations of the prototype; this is not a team decision.

## Question

How should tags that replace words (REQ-TRIP-03) and open a searchable select (REQ-TRIP-04) be built in a text input, and when should a word turn into a tag without interrupting typing?

## Current direction

- Editing surface: a single-line `contentEditable` element. Plain text stays in text nodes; each entity is a `contenteditable="false"` span containing a real `<button>`. The model is a segment list (text | entity) with logical offsets where an entity counts as one character.
- Commit timing: a match becomes a tag only when it is finished. It must be followed by a space or punctuation, the caret must not be inside it, and a match that could still grow ("Berlin" → "Berlin Südkreuz", "um 15" → "um 15 Uhr") waits until the next word no longer extends it or the user pauses for 900 ms. Blur, Tab and Enter commit everything; after Tab the caret stays in the editor behind the tag.
- Roles are derived, not stored: start/destination/via and departure/arrival are recomputed from the surrounding words on every change, unless the user sets a role in the picker (`roleOverride`).

## Alternatives considered

- `<textarea>` with a highlighted mirror layer behind it. Simple and robust for typing, but highlighted words cannot contain real buttons, so a click target and keyboard access for the select would be faked. Rejected for REQ-TRIP-04.
- Rich-text framework (Lexical, ProseMirror, Slate). Solid decorator-node support, but a large dependency for a one-line exploration. Remains the natural choice if this moves towards production.
- Tag immediately on match. Observation: in manual testing this breaks multi-word stations and "um 15 Uhr", and moves the caret while typing. Replaced by the commit rules above.

## Consequences

- The DOM is re-rendered from segments whenever a tag is created, and the caret is restored from the logical offset ([`dom.ts`](../editor/dom.ts)). Browser-specific `contentEditable` quirks (IME, spellcheck, mobile keyboards) are a known risk. Unknown: behaviour on iOS/Android keyboards was not tested.
- "Als Text behalten" adds the spelling to an ignore list for the session so the same word is not tagged again.
