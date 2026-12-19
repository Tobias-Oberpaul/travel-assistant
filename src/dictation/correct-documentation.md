# correct
Fixes misheard station names in dictated text.

`correct.ts` looks at up to three words after a direction word of the current language ("von", "nach", … / "from", "to", …) and replaces an unknown phrase with the closest station spelling (edit distance 1 from 5 letters, 2 from 9; same first letter), e.g. "Weihlheim" → "Weilheim". `KEEP_DE` and `KEEP_EN` protect ordinary words ("nach Hause", "to the station"). Only used for dictation; typed text is not changed.
