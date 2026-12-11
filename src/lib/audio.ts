/**
 * Audio helpers for the recording studio and read-aloud (BRIEF 5.3, 5.4). Pure sample maths plus thin
 * browser wrappers. Nothing here makes sound: it only measures, trims, scales and packs real recordings.
 */

export const SAMPLE_RATE = 48000;

/** dBFS of a linear amplitude */
export const toDb = (a: number) => 20 * Math.log10(Math.max(a, 1e-9));
export const fromDb = (db: number) => 10 ** (db / 20);

/** RMS of each window of `win` samples */
export function windowRms(x: Float32Array, win: number): Float32Array {
  const n = Math.ceil(x.length / win);
  const out = new Float32Array(n);
  for (let w = 0; w < n; w++) {
    let s = 0;
    const end = Math.min(x.length, (w + 1) * win);
    for (let i = w * win; i < end; i++) s += x[i] * x[i];
    out[w] = Math.sqrt(s / Math.max(1, end - w * win));
  }
  return out;
}

/**
 * Finds where speech starts and ends: the first and last 10 ms window louder than `thresholdDb`,
 * widened by `padSec` so consonants at the edges are kept. Returns sample indices [start, end).
 */
export function findSpeech(x: Float32Array, sampleRate: number, thresholdDb = -45, padSec = 0.08): { start: number; end: number } {
  const win = Math.max(1, Math.round(sampleRate * 0.01));
  const rms = windowRms(x, win);
  const th = fromDb(thresholdDb);
  let first = -1;
  let last = -1;
  rms.forEach((v, k) => {
    if (v >= th) {
      if (first < 0) first = k;
      last = k;
    }
  });
  if (first < 0) return { start: 0, end: 0 };
  const pad = Math.round(sampleRate * padSec);
  return { start: Math.max(0, first * win - pad), end: Math.min(x.length, (last + 1) * win + pad) };
}

/** Scales so the loudest sample sits at `peakDb` dBFS (the pipeline later sets loudness with ffmpeg). */
export function normalizePeak(x: Float32Array, peakDb = -1): Float32Array {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak === 0) return x.slice();
  const g = fromDb(peakDb) / peak;
  return x.map((v) => v * g);
}

/** Short fades at the cut points so trimming does not click. */
export function fadeEdges(x: Float32Array, sampleRate: number, sec = 0.01): Float32Array {
  const y = x.slice();
  const n = Math.min(Math.round(sampleRate * sec), Math.floor(y.length / 2));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    y[i] *= g;
    y[y.length - 1 - i] *= g;
  }
  return y;
}

/** Trim silence, fade, peak-normalise: what the studio does to every take before it is kept. */
export function processTake(x: Float32Array, sampleRate: number): { samples: Float32Array; trimmed: { start: number; end: number } } {
  const t = findSpeech(x, sampleRate);
  if (t.end <= t.start) return { samples: new Float32Array(0), trimmed: t };
  return { samples: normalizePeak(fadeEdges(x.subarray(t.start, t.end), sampleRate)), trimmed: t };
}

/** Peak per bucket, 0..1, for drawing a waveform. */
export function peaks(x: Float32Array, buckets: number): number[] {
  const out: number[] = [];
  if (x.length === 0) return Array(buckets).fill(0);
  const size = x.length / buckets;
  for (let b = 0; b < buckets; b++) {
    let p = 0;
    const end = Math.min(x.length, Math.floor((b + 1) * size));
    for (let i = Math.floor(b * size); i < end; i++) p = Math.max(p, Math.abs(x[i]));
    out.push(Math.min(1, p));
  }
  return out;
}

/** 16-bit PCM mono WAV */
export function encodeWav(x: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + x.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + x.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, x.length * 2, true);
  x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([buf], { type: "audio/wav" });
}

/** Mixes all channels of a decoded buffer to mono. */
export function toMono(b: { numberOfChannels: number; length: number; getChannelData(c: number): Float32Array }): Float32Array {
  if (b.numberOfChannels === 1) return b.getChannelData(0).slice();
  const out = new Float32Array(b.length);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < b.length; i++) out[i] += d[i] / b.numberOfChannels;
  }
  return out;
}

/** Index of the word being spoken at time t, given each word's start time (follow-along). */
export function currentWord(starts: number[], t: number): number {
  let k = -1;
  for (let i = 0; i < starts.length; i++) if (t >= starts[i]) k = i;
  return k;
}

// ---------- browser only ----------

let ctx: AudioContext | null = null;
export function audioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

export async function decode(blob: Blob): Promise<{ samples: Float32Array; sampleRate: number }> {
  const b = await audioContext().decodeAudioData(await blob.arrayBuffer());
  return { samples: toMono(b), sampleRate: b.sampleRate };
}

export type MicError = "denied" | "missing" | "unsupported";

/** Records from the microphone until stop() is called. */
export async function startRecording(): Promise<{ stop: () => Promise<Blob>; cancel: () => void }> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("unsupported");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    throw new Error((e as DOMException).name === "NotFoundError" ? "missing" : "denied");
  }
  const rec = new MediaRecorder(stream);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.start();
  const end = () => stream.getTracks().forEach((t) => t.stop());
  return {
    stop: () =>
      new Promise<Blob>((resolve) => {
        rec.onstop = () => {
          end();
          resolve(new Blob(parts, { type: rec.mimeType }));
        };
        rec.stop();
      }),
    cancel: () => {
      rec.onstop = end;
      if (rec.state !== "inactive") rec.stop();
      else end();
    },
  };
}

export function micMessage(e: unknown): string {
  const m = (e as Error)?.message as MicError;
  if (m === "denied") return "The microphone is blocked. Allow it in your browser's site settings, then try again.";
  if (m === "missing") return "No microphone was found.";
  return "This browser cannot record audio.";
}
