# useDictation
React hook for recording and transcribing.

`preload` loads the model in the background; `App.tsx` calls it once the page is idle (skipped with the browser's data-saver setting), and `ready` tells the mic tooltip whether it is done. A failed preload stays silent and is retried on the next recording. `useDictation.ts` asks for the microphone on `start`, records with `MediaRecorder` (max. 60 s), shows an input level and starts loading the model during recording. `stop` decodes and resamples to 16 kHz and sends the audio to the [worker](whisper.worker.ts); `cancel` discards. Statuses: `recording`, `loading-model` (first use), `transcribing`, `error`. `App.tsx` binds it to the mic button, Ctrl+Shift+D and Esc, and appends the corrected text to the composer and sends it.
