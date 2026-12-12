# dom
DOM read/write, tag elements and caret mapping for the editor.

`dom.ts` reads segments from the editor DOM, renders segments back (tags as `contenteditable="false"` spans with a button; time tags carry a departure or arrival icon), syncs labels and roles in place, and converts between DOM selection and logical caret offsets. `caretRect` positions the ghost completion.

Contract: `readSegments` identifies tags only by `data-entity-id`; `isNormalized` tells the editor when browser-inserted wrappers require a re-render. A caret inside a tag counts as after it.
