// Runs Whisper locally in the browser (transformers.js, ONNX). Audio never leaves the device;
// only the model files are downloaded once from Hugging Face and then cached by the browser.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import ortMjsPlain from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import ortWasmPlain from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

export const MODEL = 'onnx-community/whisper-base';

/**
 * The ONNX runtime comes from our own build, not from a CDN. Observation (2026-12-19, all requests of
 * a first dictation recorded): without `wasmPaths`, transformers.js loaded it from cdn.jsdelivr.net,
 * a third party that neither the privacy policy nor the Content Security Policy named (a worker does
 * not inherit the page's CSP meta tag). The variant follows transformers.js: asyncify, except in
 * Safari below 26 without WebGPU.
 */
const oldSafari = (() => {
  const ua = navigator.userAgent;
  const v = /Version\/(\d+)/.exec(ua);
  return /Safari/.test(ua) && !/Chrome|Chromium|Edg|Android/.test(ua) && !!v && Number(v[1]) < 26 && !('gpu' in navigator);
})();
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) onnx.wasm.wasmPaths = oldSafari ? { mjs: ortMjsPlain, wasm: ortWasmPlain } : { mjs: ortMjs, wasm: ortWasm };

export type WorkerIn = { type: 'load' } | { type: 'load-if-cached' } | { type: 'transcribe'; id: number; audio: Float32Array; language: 'german' | 'english' };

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

// fp32 encoder for quality, quantized decoder for size; wasm uses the quantized model throughout.
const DTYPE = { webgpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, wasm: 'q8' } as const;
/** The model files of each device, as transformers.js names them (q8 = "_quantized"). */
const FILES = {
  webgpu: ['onnx/encoder_model.onnx', 'onnx/decoder_model_merged_q4.onnx'],
  wasm: ['onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'],
};

/**
 * Whether the model of this device is already in the browser: transformers.js keeps downloaded files
 * in the Cache API (`env.cacheKey`, "transformers-cache") and reads them from there without asking
 * Hugging Face again.
 */
async function cached(device: 'webgpu' | 'wasm'): Promise<boolean> {
  try {
    if (!('caches' in self) || !(await caches.has(env.cacheKey))) return false;
    const cache = await caches.open(env.cacheKey);
    const base = `${env.remoteHost.replace(/\/$/, '')}/${MODEL}/resolve/main/`;
    const hits = await Promise.all(['config.json', ...FILES[device]].map((f) => cache.match(base + f)));
    return hits.every(Boolean);
  } catch {
    return false;
  }
}

function create(device: 'webgpu' | 'wasm'): Promise<AutomaticSpeechRecognitionPipeline> {
  return pipeline('automatic-speech-recognition', MODEL, {
    device,
    dtype: DTYPE[device],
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
  if (msg.type === 'load-if-cached') {
    // Only a model that was downloaded on an earlier dictation is prepared in advance; otherwise
    // nothing is fetched until the user dictates.
    if (await cached((await hasWebGpu()) ? 'webgpu' : 'wasm')) load().catch(() => undefined);
    return;
  }
  try {
    const asr = await load();
    const out = await asr(msg.audio, { language: msg.language, task: 'transcribe', chunk_length_s: 30 });
    const text = (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text).trim();
    post({ type: 'result', id: msg.id, text });
  } catch (err) {
    post({ type: 'error', id: msg.id, message: String((err as Error)?.message ?? err) });
  }
};
