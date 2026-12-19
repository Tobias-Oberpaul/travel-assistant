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

/**
 * WebGPU only when the browser can actually hand out a GPU adapter. Observation (2026-12-19): a
 * browser that offers `navigator.gpu` but has no usable adapter (blocked or missing GPU) failed with
 * "no available backend found", because only WebGPU was tried; such browsers now use WASM.
 */
async function hasWebGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    return !!(gpu && (await gpu.requestAdapter()));
  } catch {
    return false;
  }
}

function create(device: 'webgpu' | 'wasm'): Promise<AutomaticSpeechRecognitionPipeline> {
  return pipeline('automatic-speech-recognition', MODEL, {
    device,
    // fp32 encoder for quality, quantized decoder for size; wasm uses the quantized model throughout.
    dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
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
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
}

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (loading) return loading;
  loading = (async () => {
    let device: 'webgpu' | 'wasm' = (await hasWebGpu()) ? 'webgpu' : 'wasm';
    let asr: AutomaticSpeechRecognitionPipeline;
    try {
      asr = await create(device);
    } catch (err) {
      if (device !== 'webgpu') throw err;
      // WebGPU can still fail while the model starts; WASM is slower but works everywhere.
      device = 'wasm';
      files.clear();
      asr = await create(device);
    }
    post({ type: 'ready', device });
    return asr;
  })();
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
