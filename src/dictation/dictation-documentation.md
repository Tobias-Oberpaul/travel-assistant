# dictation
Speech input for the composer: recording, local Whisper transcription and station-name correction.

Speech-to-text is the only model in the app (see [REQ-TRIP-06](../../requirements.md#req-trip-06-no-ai-for-understanding)); its output is plain text that goes through the same rule-based recognition as typed text.

Why local Whisper: audio stays on the device and no API key is needed. Alternatives were the Web Speech API (sends audio to the browser vendor, uneven support) and a hosted Whisper API (needs a key and sends audio to a third party).

<!-- resource-bound:index:start -->
## Navigation

- Parent directory [src/](../src-documentation.md)
- Group [correct](correct-documentation.md) — Fixes misheard station names in dictated text.
- Group [useDictation](useDictation-documentation.md) — React hook for recording and transcribing.
- Group [whisper](whisper-documentation.md) — Web worker that runs Whisper with transformers.js.
<!-- resource-bound:index:end -->

## Relevant product requirements

- [REQ-TRIP-14](../../requirements.md#req-trip-14-dictation).
