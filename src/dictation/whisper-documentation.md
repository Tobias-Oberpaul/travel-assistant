# whisper
Web worker that runs Whisper with transformers.js.

`whisper.worker.ts` loads `onnx-community/whisper-base` once (WebGPU with fp32 encoder and q4 decoder, otherwise WASM q8), reports download progress, and transcribes 16 kHz mono audio with `language: 'german'`. Model files (about 100–200 MB) come from Hugging Face and are cached by the browser. Observation (test on this machine with WebGPU, synthetic German speech): first run including download about 140 s, later runs under 1 s. Message types `WorkerIn`/`WorkerOut` are shared with [`useDictation.ts`](useDictation.ts).
