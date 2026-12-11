import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { encodeWav } from "../src/lib/audio";
import { processIncoming } from "./process-audio";

// A test tone stands in for a recording; it only exercises trimming and encoding and is never shipped.
describe("npm run audio", () => {
  it("trims, levels and encodes a take as Opus and AAC, and adds a draft clip", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "tiaspi-audio-"));
    const a = (p: string) => path.join(root, "content/audio", p);
    for (const d of ["incoming", "files"]) fs.mkdirSync(a(d), { recursive: true });
    fs.writeFileSync(a("speakers.json"), JSON.stringify({ speakers: [{ id: "spk-test" }] }));
    fs.writeFileSync(a("clips.json"), JSON.stringify({ note: "", clips: [] }));
    const sr = 48000;
    const x = new Float32Array(sr * 2);
    for (let i = sr / 2; i < sr * 1.5; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / sr);
    fs.writeFileSync(a("incoming/take_t1.wav"), Buffer.from(await encodeWav(x, sr).arrayBuffer()));
    const meta = { id: "take_t1", target_id: "word:test", target_kind: "word", speaker_id: "spk-test", system: "greco_bohairic", speed: "normal", created: "2026-12-11", origin: "studio" };
    fs.writeFileSync(a("incoming/take_t1.json"), JSON.stringify(meta));
    fs.writeFileSync(a("incoming/take_bad.json"), JSON.stringify({ ...meta, id: "take_bad", speaker_id: "nobody" }));
    fs.writeFileSync(a("incoming/take_bad.wav"), "x");
    const logs: string[] = [];
    expect(processIncoming((m) => logs.push(m), root)).toBe(1);
    const clips = JSON.parse(fs.readFileSync(a("clips.json"), "utf8")).clips;
    expect(clips[0]).toMatchObject({ id: "take_t1", review_status: "draft", files: { opus: "take_t1.opus", aac: "take_t1.m4a" } });
    expect(clips[0].duration).toBeGreaterThan(0.9);
    expect(clips[0].duration).toBeLessThan(1.5);
    expect(fs.statSync(a("files/take_t1.m4a")).size).toBeGreaterThan(1000);
    expect(logs.some((l) => l.includes("nobody"))).toBe(true);
    expect(processIncoming(() => {}, root)).toBe(0); // idempotent
  });
});
