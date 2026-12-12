# model
Pure helpers on segment lists.

`model.ts` provides `docLength`, `replaceRange` (used to insert accepted completions) and `plainText`. Ranges use logical offsets; entities inside a replaced range are dropped.
