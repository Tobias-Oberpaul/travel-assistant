import { getLang, L } from '../i18n/lang';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkerIn, WorkerOut } from './whisper.worker';

export type DictationStatus = 'idle' | 'recording' | 'loading-model' | 'transcribing' | 'error';

export interface DictationState {
  status: DictationStatus;
  /** Seconds since recording started. */
  seconds: number;
  /** Input level 0–1 for the recording indicator. */
  level: number;
  /** Model download progress 0–1 (first use only). */
  progress: number | null;
  error?: string;
}

const SAMPLE_RATE = 16_000; // what Whisper expects
const MAX_SECONDS = 60;

/** Decodes the recording and resamples it to 16 kHz mono. */
async function toPcm(blob: Blob): Promise<Float32Array> {
  const data = await blob.arrayBuffer();
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  try {
    const buffer = await ctx.decodeAudioData(data);
    if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
    const a = buffer.getChannelData(0);
    const b = buffer.getChannelData(1);
    return a.map((v, i) => (v + b[i]) / 2);
  } finally {
    void ctx.close();
  }
}

/**
 * Dictation with Whisper running locally in a worker. `start` asks for the microphone, `stop`
 * transcribes and calls `onText`. The model is downloaded on first use only.
 */
export function useDictation(onText: (text: string) => void) {
  const [state, setState] = useState<DictationState>({ status: 'idle', seconds: 0, level: 0, progress: null });
  const worker = useRef<Worker | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef(0);
  const raf = useRef(0);
  const audioCtx = useRef<AudioContext | null>(null);
  const modelReady = useRef(false);
  /** Download progress, also tracked while preloading in the background. */
  const progress = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const requestId = useRef(0);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const getWorker = useCallback(() => {
    if (worker.current) return worker.current;
    const w = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === 'progress') {
        progress.current = m.total ? m.loaded / m.total : null;
        setState((s) => (s.status === 'loading-model' ? { ...s, progress: progress.current } : s));
      } else if (m.type === 'ready') {
        modelReady.current = true;
        setReady(true);
        setState((s) => (s.status === 'loading-model' ? { ...s, status: 'transcribing', progress: null } : s));
      } else if (m.type === 'result') {
        if (m.id !== requestId.current) return;
        setState({ status: 'idle', seconds: 0, level: 0, progress: null });
        if (m.text) onTextRef.current(m.text);
      } else if (m.type === 'error') {
        // A failed background preload stays silent; it is retried on the next recording.
        if (m.id === undefined && !recorder.current) return setState((s) => (s.status === 'loading-model' ? { ...s, status: 'error', error: m.message } : s));
        setState({ status: 'error', seconds: 0, level: 0, progress: null, error: m.message });
      }
    };
    worker.current = w;
    return w;
  }, []);

  const cleanupAudio = () => {
    window.clearInterval(timer.current);
    cancelAnimationFrame(raf.current);
    void audioCtx.current?.close();
    audioCtx.current = null;
  };

  const start = useCallback(async () => {
    if (recorder.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      // Start loading the model while the user speaks.
      if (!modelReady.current) getWorker().postMessage({ type: 'load' } satisfies WorkerIn);

      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        cleanupAudio();
        recorder.current = null;
        const blob = new Blob(chunks.current, { type: rec.mimeType });
        if (blob.size < 2000) return setState({ status: 'idle', seconds: 0, level: 0, progress: null });
        setState((s) => ({ ...s, status: modelReady.current ? 'transcribing' : 'loading-model', level: 0, progress: progress.current }));
        try {
          const audio = await toPcm(blob);
          const id = ++requestId.current;
          getWorker().postMessage({ type: 'transcribe', id, audio, language: getLang() === 'en' ? 'english' : 'german' } satisfies WorkerIn, [audio.buffer]);
        } catch (e) {
          setState({ status: 'error', seconds: 0, level: 0, progress: null, error: String((e as Error).message ?? e) });
        }
      };
      rec.start();
      recorder.current = rec;

      // Level meter for visual feedback.
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audioCtx.current = ctx;
      const buf = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        setState((s) => (s.status === 'recording' ? { ...s, level: Math.min(1, peak / 64) } : s));
        raf.current = requestAnimationFrame(tick);
      };
      tick();

      const started = Date.now();
      timer.current = window.setInterval(() => {
        const seconds = Math.floor((Date.now() - started) / 1000);
        setState((s) => ({ ...s, seconds }));
        if (seconds >= MAX_SECONDS) rec.stop();
      }, 250);
      setState({ status: 'recording', seconds: 0, level: 0, progress: null });
    } catch (e) {
      const denied = (e as DOMException)?.name === 'NotAllowedError';
      setState({ status: 'error', seconds: 0, level: 0, progress: null, error: denied ? L('Mikrofon nicht freigegeben', 'Microphone not allowed') : String((e as Error).message ?? e) });
    }
  }, [getWorker]);

  const stop = useCallback(() => recorder.current?.state === 'recording' && recorder.current.stop(), []);

  /** Stops without transcribing. */
  const cancel = useCallback(() => {
    const rec = recorder.current;
    if (!rec) return;
    rec.onstop = () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      cleanupAudio();
      recorder.current = null;
      setState({ status: 'idle', seconds: 0, level: 0, progress: null });
    };
    rec.stop();
  }, []);

  /**
   * Prepares the model in the background, but only if it is already in the browser from an earlier
   * dictation; a visit never downloads it by itself.
   */
  const preload = useCallback(() => {
    if (!modelReady.current) getWorker().postMessage({ type: 'load-if-cached' } satisfies WorkerIn);
  }, [getWorker]);

  const toggle = useCallback(() => (recorder.current ? stop() : void start()), [start, stop]);

  useEffect(
    () => () => {
      cleanupAudio();
      worker.current?.terminate();
    },
    [],
  );

  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  return { ...state, supported, ready, preload, start, stop, cancel, toggle, dismissError: () => setState({ status: 'idle', seconds: 0, level: 0, progress: null }) };
}
