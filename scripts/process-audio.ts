/**
 * npm run audio: turns studio takes into clips (BRIEF 5.3).
 *
 * For each content/audio/incoming/<id>.wav with its <id>.json sidecar that is not yet in clips.json:
 * trims leading and trailing silence, normalises loudness to -16 LUFS (EBU R128), encodes Opus with an
 * AAC fallback into content/audio/files/, and adds a draft clip to content/audio/clips.json.
 * Needs ffmpeg and ffprobe on the PATH. Never creates audio: it only processes recordings a person made.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const defaultRoot = path.resolve(__dirname, "..");
export interface TakeMeta {
  id: string; target_id: string; target_kind: string; speaker_id: string;
  system: "greco_bohairic" | "old_bohairic"; speed: "normal" | "slow"; created: string;
  origin: "studio" | "archive"; archive?: { file: string; start: number; end: number };
}
export interface StoredClip extends Omit<TakeMeta, "created"> {
  files: { opus: string; aac: string }; duration: number; created: string; review_status: "draft";
}

const SAFE_ID = /^[A-Za-z0-9_.:-]+$/;
const SAFE_TARGET = /^[^/\\\u0000-\u001f]{1,200}$/u;
const fileId = (id: string) => id.replace(/[:]/g, "_");

export function processIncoming(log: (m: string) => void = console.log, root = defaultRoot): number {
  const dir = (p: string) => path.join(root, "content/audio", p);
  const clipsFile = dir("clips.json");
  const data = JSON.parse(fs.readFileSync(clipsFile, "utf8")) as { note: string; clips: StoredClip[] };
  const have = new Set(data.clips.map((c) => c.id));
  const speakers = new Set((JSON.parse(fs.readFileSync(dir("speakers.json"), "utf8")) as { speakers: { id: string }[] }).speakers.map((s) => s.id));
  let added = 0;
  for (const f of fs.readdirSync(dir("incoming")).filter((f) => f.endsWith(".json")).sort()) {
    const meta = JSON.parse(fs.readFileSync(dir(`incoming/${f}`), "utf8")) as TakeMeta;
    if (!SAFE_ID.test(meta.id) || !SAFE_TARGET.test(meta.target_id)) { log(`skip ${f}: bad id`); continue; }
    if (have.has(meta.id)) continue;
    if (!speakers.has(meta.speaker_id)) { log(`skip ${f}: speaker ${meta.speaker_id} is not in speakers.json`); continue; }
    const wav = dir(`incoming/${f.replace(/\.json$/, ".wav")}`);
    if (!fs.existsSync(wav)) { log(`skip ${f}: no .wav`); continue; }
    const base = fileId(meta.id);
    const filters = [
      "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08",
      "areverse",
      "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12",
      "areverse",
      "loudnorm=I=-16:TP=-1.5:LRA=11",
    ].join(",");
    const opus = dir(`files/${base}.opus`);
    const aac = dir(`files/${base}.m4a`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-af", filters, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "48k", opus]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", opus, "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", aac]);
    const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", opus]).toString().trim());
    data.clips.push({ ...meta, files: { opus: `${base}.opus`, aac: `${base}.m4a` }, duration: Math.round(duration * 1000) / 1000, review_status: "draft" });
    have.add(meta.id);
    added++;
    log(`added ${meta.id} (${meta.target_id}, ${duration.toFixed(2)} s)`);
  }
  fs.writeFileSync(clipsFile, JSON.stringify(data, null, 1));
  return added;
}

if (require.main === module) {
  const n = processIncoming();
  console.log(`${n} new clip(s). Run npm run content to include them.`);
}
