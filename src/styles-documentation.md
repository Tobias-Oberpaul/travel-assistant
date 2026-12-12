# styles
Global stylesheet with design tokens and all component styles.

`styles.css` defines colour tokens per tag tone (`station`, `date`, `time`, `people`, `option`) shared by inline tags and pickers. Tag classes (`tag`, `tag--<tone>`, `tag--fresh`, `tag--open`) are set imperatively in [`editor/dom.ts`](editor/dom.ts), so renaming them needs changes there. Animations are disabled under `prefers-reduced-motion`.
