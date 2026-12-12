// Runs Whisper locally in the browser (transformers.js, ONNX). Audio never leaves the device;
// only the model files are downloaded once from Hugging Face and then cached by the browser.
import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

export const MODEL = 'onnx-community/whisper-base';

export type WorkerIn = { type: 'load' } | { type: 'transcribe'; id: number; audio: Float32Array };

export type WorkerOut =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; device: 'webgpu' | 'wasm' }
  | { type: 'result'; id: number; text: string }
  | { type: 'error'; id?: number; message: string };

const post = (m: WorkerOut) => self.postMessage(m);

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

/** Sum of bytes over all model files, for one progress bar. */
const files = new Map<string, { loaded: number; total: number }>();

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (loading) return loading;
  const webgpu = 'gpu' in navigator;
  const device = webgpu ? 'webgpu' : 'wasm';
  loading = (
    pipeline('automatic-speech-recognition', MODEL, {
      device,
      // fp32 encoder for quality, quantized decoder for size; wasm uses the quantized model throughout.
      dtype: webgpu ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status !== 'progress' || !p.file) return;
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        post({ type: 'progress', loaded, total });
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>
  ).then((p) => {
    post({ type: 'ready', device });
    return p;
  });
  loading.catch((e: unknown) => {
    loading = null;
    post({ type: 'error', message: String((e as Error)?.message ?? e) });
  });
  return loading;
}

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const msg = e.data;
  if (msg.type === 'load') {
    load().catch(() => undefined);
    return;
  }
  try {
    const asr = await load();
    const out = await asr(msg.audio, { language: 'german', task: 'transcribe', chunk_length_s: 30 });
    const text = (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text).trim();
    post({ type: 'result', id: msg.id, text });
  } catch (err) {
    post({ type: 'error', id: msg.id, message: String((err as Error)?.message ?? err) });
  }
};
