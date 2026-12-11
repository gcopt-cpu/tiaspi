"use client";
/**
 * Listening and speaking pieces (BRIEF 5.3, 5.4): a player with normal and slow speed, a waveform,
 * read-aloud comparison with no score, and follow-along word highlighting.
 */
import { at } from "@/lib/base";
import { useEffect, useRef, useState } from "react";
import type { AudioClip, Bundle, LetterItem } from "@/lib/content-types";
import { clipsFor, spokenLabel } from "@/lib/content";
import { currentWord, decode, micMessage, peaks, startRecording } from "@/lib/audio";
import { AudioComing, StatusFlag } from "@/components/Status";

export const SLOW_RATE = 0.7;

function Speaker() {
  return (
    <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2 5h3l4-3v10L5 9H2z" fill="currentColor" />
    </svg>
  );
}

/** One <audio> element with Opus first and the AAC fallback after it. */
function useAudioEl(clip: AudioClip | undefined) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    let raf = 0;
    const tick = () => {
      setTime(a.currentTime);
      raf = requestAnimationFrame(tick);
    };
    const on = () => {
      setPlaying(true);
      raf = requestAnimationFrame(tick);
    };
    const off = () => {
      setPlaying(false);
      cancelAnimationFrame(raf);
      setTime(a.currentTime);
    };
    a.addEventListener("play", on);
    a.addEventListener("pause", off);
    a.addEventListener("ended", off);
    return () => {
      cancelAnimationFrame(raf);
      a.removeEventListener("play", on);
      a.removeEventListener("pause", off);
      a.removeEventListener("ended", off);
    };
  }, [clip]);
  const el = clip ? (
    <audio ref={ref} preload="auto">
      {clip.sources.map((s) => (
        <source key={s.src} src={at(s.src)} type={s.type} />
      ))}
    </audio>
  ) : null;
  return { ref, el, playing, time };
}

function play(a: HTMLAudioElement | null, rate: number) {
  if (!a) return;
  a.pause();
  a.currentTime = 0;
  a.playbackRate = rate;
  a.preservesPitch = true;
  void a.play().catch(() => {});
}

function Credit({ clip }: { clip: AudioClip }) {
  return (
    <p className="label mt-1">
      {clip.local ? "Studio take in this browser" : `Read by ${clip.credit}`} <StatusFlag status={clip.review_status} />
    </p>
  );
}

/** Play and Slow buttons. A recorded slow take is used when one exists; otherwise the normal take plays at 0.7. */
export function AudioPlayer({ normal, slow, label = "Play" }: { normal: AudioClip; slow?: AudioClip; label?: string }) {
  const n = useAudioEl(normal);
  const s = useAudioEl(slow);
  return (
    <div className="mt-3">
      {n.el}
      {s.el}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-quiet inline-flex items-center gap-2" onClick={() => play(n.ref.current, 1)} aria-label={`${label}, normal speed`}>
          <Speaker /> {label}
        </button>
        <button
          className="btn btn-quiet"
          onClick={() => (slow ? play(s.ref.current, 1) : play(n.ref.current, SLOW_RATE))}
          aria-label={`${label}, slow`}
        >
          Slow
        </button>
      </div>
      <Credit clip={normal} />
    </div>
  );
}

/** The player when a clip exists for this item, the honest "audio coming" note when not. */
export function Listen({ bundle, targetId }: { bundle: Bundle; targetId: string }) {
  const { normal, slow } = clipsFor(bundle, targetId);
  return normal ? <AudioPlayer normal={normal} slow={slow} /> : <AudioComing />;
}

/** Bars in red up to `progress` (0..1), or inside `range` [from, to] when given. */
export function Waveform({ data, progress = 0, range, label }: { data: number[]; progress?: number; range?: [number, number]; label: string }) {
  const w = data.length * 3;
  return (
    <svg viewBox={`0 0 ${w} 40`} className="h-12 w-full" role="img" aria-label={label} preserveAspectRatio="none">
      {data.map((p, i) => {
        const h = Math.max(1, p * 38);
        return <rect key={i} x={i * 3} y={20 - h / 2} width={2} height={h} fill={(range ? i / data.length >= range[0] && i / data.length <= range[1] : i / data.length < progress) ? "var(--rubric)" : "var(--ink-2)"} />;
      })}
    </svg>
  );
}

async function wave(src: Blob | string, buckets = 120): Promise<number[]> {
  const blob = typeof src === "string" ? await (await fetch(src)).blob() : src;
  const { samples } = await decode(blob);
  return peaks(samples, buckets);
}

/** Learner records and compares with the reference. Nothing is scored and nothing leaves the device. */
export function ReadAloud({ clip, text, letters }: { clip: AudioClip; text?: string; letters: LetterItem[] }) {
  const ref = useAudioEl(clip);
  const [refWave, setRefWave] = useState<number[] | null>(null);
  const [mine, setMine] = useState<{ url: string; wave: number[] } | null>(null);
  const [rec, setRec] = useState<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const [error, setError] = useState("");
  const mineEl = useRef<HTMLAudioElement | null>(null);
  const [mineTime, setMineTime] = useState(0);

  useEffect(() => {
    let live = true;
    const src = clip.sources.find((s) => s.type === "audio/wav") ?? clip.sources[0];
    wave(at(src.src)).then((w) => live && setRefWave(w)).catch(() => live && setRefWave([]));
    return () => {
      live = false;
    };
  }, [clip]);
  useEffect(() => () => rec?.cancel(), [rec]);
  useEffect(() => () => { if (mine) URL.revokeObjectURL(mine.url); }, [mine]);

  async function toggle() {
    setError("");
    if (rec) {
      const blob = await rec.stop();
      setRec(null);
      try {
        setMine({ url: URL.createObjectURL(blob), wave: await wave(blob) });
      } catch {
        setError("That recording could not be read. Please try again.");
      }
      return;
    }
    try {
      setRec(await startRecording());
    } catch (e) {
      setError(micMessage(e));
    }
  }
  const dur = clip.duration || 1;
  return (
    <div className="mt-4">
      {text && (
        <p lang="cop" className="cop-lesson" aria-label={spokenLabel(text, letters)}>
          {text}
        </p>
      )}
      {ref.el}
      <div className="mt-3 border border-rule p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="label">Reference</span>
          <div className="flex gap-2">
            <button className="btn btn-quiet" onClick={() => play(ref.ref.current, 1)}>
              Play
            </button>
            <button className="btn btn-quiet" onClick={() => play(ref.ref.current, SLOW_RATE)} aria-label="Play reference slowly">
              Slow
            </button>
          </div>
        </div>
        {refWave && <Waveform data={refWave} progress={ref.time / dur} label="Waveform of the reference recording" />}
        <Credit clip={clip} />
      </div>
      <div className="mt-3 border border-rule p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="label">You</span>
          <div className="flex gap-2">
            <button className={`btn ${rec ? "" : "btn-quiet"}`} onClick={toggle} aria-pressed={!!rec}>
              {rec ? "Stop" : mine ? "Record again" : "Record yourself"}
            </button>
            {mine && (
              <button className="btn btn-quiet" onClick={() => mineEl.current && play(mineEl.current, 1)}>
                Play mine
              </button>
            )}
          </div>
        </div>
        {rec && <p className="label mt-2" role="status">Recording. Say it, then press Stop.</p>}
        {mine && (
          <>
            <audio ref={mineEl} src={mine.url} onTimeUpdate={(e) => setMineTime(e.currentTarget.currentTime / (e.currentTarget.duration || 1))} />
            <Waveform data={mine.wave} progress={mineTime} label="Waveform of your recording" />
          </>
        )}
        {error && <p className="mt-2 rubric" role="alert">{error}</p>}
      </div>
      <p className="label mt-3">
        Tiaspi does not score your pronunciation. No speech recognition works reliably for Coptic yet, so listen to both and compare them yourself. Your recording stays on this device and is gone when you leave.
      </p>
    </div>
  );
}

/** Plays a line and highlights each word as it is said (timings from the follow-along tool). */
export function FollowAlong({ clip, groups, letters, translation }: { clip: AudioClip; groups: string[]; letters: LetterItem[]; translation?: string }) {
  const a = useAudioEl(clip);
  const starts = clip.timing?.starts ?? [];
  const k = a.playing || a.time > 0 ? currentWord(starts, a.time) : -1;
  return (
    <div className="mt-3">
      {a.el}
      <p lang="cop" className="cop-lesson leading-relaxed" aria-label={spokenLabel(groups.join(" "), letters)}>
        {groups.map((g, i) => (
          <span key={i}>
            {i > 0 && " "}
            <span className={i === k ? "follow-on" : ""} data-current={i === k || undefined}>
              {g}
            </span>
          </span>
        ))}
      </p>
      {translation && <p className="mt-2 italic">{translation}</p>}
      <div className="mt-3 flex gap-2">
        <button className="btn btn-quiet inline-flex items-center gap-2" onClick={() => play(a.ref.current, 1)}>
          <Speaker /> Play and follow
        </button>
        <button className="btn btn-quiet" onClick={() => play(a.ref.current, SLOW_RATE)} aria-label="Play and follow, slow">
          Slow
        </button>
      </div>
      <Credit clip={clip} />
      {clip.timing && <p className="label">Word timings <StatusFlag status={clip.timing.review_status} /></p>}
    </div>
  );
}
