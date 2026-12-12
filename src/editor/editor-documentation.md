# editor
Bridge between the contentEditable DOM and the segment model used by the engine.

A document is a list of segments (`text` | `entity`). Logical offsets count characters for text and 1 per entity; caret handling, recognition and replacements all use them.

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
- Group [dom](dom-documentation.md) — DOM read/write, tag elements and caret mapping for the editor.
- Group [model](model-documentation.md) — Pure helpers on segment lists.
<!-- resource-bound:index:end -->
