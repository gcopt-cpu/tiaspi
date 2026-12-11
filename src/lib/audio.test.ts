import { describe, expect, it } from "vitest";
import { currentWord, encodeWav, findSpeech, normalizePeak, peaks, processTake, toDb } from "./audio";

const sr = 8000;
function signal(silenceA: number, tone: number, silenceB: number, amp = 0.3) {
  const x = new Float32Array(Math.round((silenceA + tone + silenceB) * sr));
  const a = Math.round(silenceA * sr);
  const b = a + Math.round(tone * sr);
  for (let i = a; i < b; i++) x[i] = amp * Math.sin((2 * Math.PI * 220 * i) / sr);
  return x;
}

describe("studio audio processing", () => {
  it("finds speech and keeps a pad on each side", () => {
    const x = signal(0.5, 1, 0.5);
    const { start, end } = findSpeech(x, sr, -45, 0.08);
    expect(start / sr).toBeCloseTo(0.5 - 0.08, 1);
    expect(end / sr).toBeCloseTo(1.5 + 0.08, 1);
  });
  it("returns an empty take for silence", () => {
    expect(processTake(new Float32Array(sr), sr).samples.length).toBe(0);
  });
  it("normalises the peak to -1 dBFS", () => {
    const y = normalizePeak(signal(0, 0.2, 0, 0.05));
    expect(toDb(Math.max(...y.map(Math.abs)))).toBeCloseTo(-1, 1);
  });
  it("trims, fades and normalises a take", () => {
    const { samples } = processTake(signal(1, 0.5, 1), sr);
    expect(samples.length / sr).toBeLessThan(0.8);
    expect(Math.abs(samples[0])).toBeLessThan(0.01);
  });
  it("packs a valid WAV header", async () => {
    const w = encodeWav(new Float32Array(100), sr);
    const b = new Uint8Array(await w.arrayBuffer());
    expect(String.fromCharCode(...b.slice(0, 4))).toBe("RIFF");
    expect(b.length).toBe(244);
  });
  it("draws peaks", () => {
    const p = peaks(signal(0.5, 0.5, 0), 10);
    expect(p.slice(0, 4).every((v) => v === 0)).toBe(true);
    expect(p[9]).toBeGreaterThan(0.2);
  });
  it("finds the current word for follow-along", () => {
    expect(currentWord([0.1, 0.6, 1.2], 0)).toBe(-1);
    expect(currentWord([0.1, 0.6, 1.2], 0.7)).toBe(1);
    expect(currentWord([0.1, 0.6, 1.2], 9)).toBe(2);
  });
});
