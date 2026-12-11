"use client";
/**
 * Follow-along timing tool (BRIEF 5.3): play a sentence or liturgy line and tap at the start of each
 * word. The start times are saved with the clip and reviewed before learners see the highlighting.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBundle } from "@/lib/content";
import type { AudioClip } from "@/lib/content-types";
import { db } from "@/lib/db";
import { currentWord } from "@/lib/audio";
import { download, hasStudioServer, studioTargets } from "@/lib/studio";
import { FollowAlong } from "@/components/Audio";
import { StatusFlag } from "@/components/Status";

export default function TimingPage() {
  const { bundle, preview, loading } = useBundle();
  const [clipId, setClipId] = useState("");
  const targets = useMemo(() => (bundle ? studioTargets(bundle).filter((t) => t.groups && t.groups.length > 0) : []), [bundle]);
  const clips = useMemo(() => {
    const ids = new Set(targets.map((t) => t.id));
    return (bundle?.audio ?? []).filter((c) => ids.has(c.target_id));
  }, [bundle, targets]);
  const clip = clips.find((c) => c.id === clipId) ?? clips[0];
  const target = targets.find((t) => t.id === clip?.target_id);

  if (loading) return <div className="page label">Loading</div>;
  if (!preview || !bundle)
    return (
      <div className="page">
        <h1 className="text-3xl">Follow-along timing</h1>
        <p className="mt-3">This is a reviewer tool. Turn on reviewer preview in <Link href="/settings/">Settings</Link>.</p>
      </div>
    );
  return (
    <div className="page">
      <p className="label">
        <Link href="/review/" className="underline">Review</Link> · <Link href="/studio/" className="underline">Recording studio</Link> · Follow-along timing
      </p>
      <h1 className="mt-2 text-3xl">Follow-along timing</h1>
      <p className="mt-2 max-w-prose">Play a recording and tap at the start of each word. Slow playback makes tapping easier; the times are kept in the recording&apos;s own time.</p>
      {clips.length === 0 ? (
        <p className="mt-6">No recordings of sentences or liturgy lines yet. Record one in the <Link href="/studio/" className="underline">studio</Link> first.</p>
      ) : (
        <>
          <label className="label mt-5 flex flex-col gap-1">
            Recording
            <select className="btn btn-quiet text-left" value={clip?.id} onChange={(e) => setClipId(e.target.value)}>
              {clips.map((c) => (
                <option key={c.id} value={c.id}>
                  {targets.find((t) => t.id === c.target_id)?.english.slice(0, 60) || c.target_id} ({c.speed}{c.local ? ", studio take" : ""}{c.timing ? ", timed" : ""})
                </option>
              ))}
            </select>
          </label>
          {clip && target?.groups && <Tapper key={clip.id} clip={clip} groups={target.groups} />}
        </>
      )}
    </div>
  );
}

function Tapper({ clip, groups }: { clip: AudioClip; groups: string[] }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [starts, setStarts] = useState<number[]>(clip.timing?.starts ?? []);
  const [tapping, setTapping] = useState(false);
  const [rate, setRate] = useState(0.7);
  const [msg, setMsg] = useState("");
  const [t, setT] = useState(0);
  const complete = starts.length === groups.length;

  function begin() {
    const a = audio.current;
    if (!a) return;
    setStarts([]);
    setMsg("");
    a.currentTime = 0;
    a.playbackRate = rate;
    a.preservesPitch = true;
    setTapping(true);
    void a.play().catch(() => {});
  }
  function tap() {
    const a = audio.current;
    if (!a || !tapping) return;
    setStarts((s) => {
      const next = s.length < groups.length ? [...s, Math.round(a.currentTime * 1000) / 1000] : s;
      if (next.length === groups.length) setTapping(false);
      return next;
    });
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && tapping) {
        e.preventDefault();
        tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  function nudge(k: number, d: number) {
    setStarts((s) => s.map((v, i) => (i === k ? Math.max(i > 0 ? s[i - 1] + 0.01 : 0, Math.round((v + d) * 1000) / 1000) : v)));
  }
  async function save() {
    if (clip.local) await db().takes.update(clip.id, { starts });
    const server = await hasStudioServer();
    const r = server ? await fetch("/api/studio/timing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clip_id: clip.id, starts }) }).catch(() => null) : null;
    if (r?.ok) setMsg("Saved to content/audio/timings. Rebuild to see it in lessons.");
    else {
      download(`${clip.id.replace(/:/g, "_")}.json`, new Blob([JSON.stringify({ clip_id: clip.id, starts }, null, 1)], { type: "application/json" }));
      setMsg(clip.local ? "Saved with the take in this browser, and downloaded for content/audio/timings." : "Downloaded. Put the file in content/audio/timings and rebuild.");
    }
  }
  const k = tapping ? currentWord(starts, t) : starts.length - 1;
  const preview: AudioClip = { ...clip, timing: { id: `timing:${clip.id}`, starts, review_status: "draft" } };

  return (
    <div className="mt-5">
      <audio ref={audio} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onEnded={() => setTapping(false)}>
        {clip.sources.map((s) => (
          <source key={s.src} src={s.src} type={s.type} />
        ))}
      </audio>
      <p lang="cop" className="cop-lesson leading-relaxed">
        {groups.map((g, i) => (
          <span key={i}>
            {i > 0 && " "}
            <span className={i < starts.length ? (i === k ? "follow-on" : "") : "text-ink-2"}>{g}</span>
          </span>
        ))}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="label flex items-center gap-2">
          Speed
          <select className="btn btn-quiet" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            <option value={1}>Normal</option>
            <option value={0.7}>Slow (0.7)</option>
            <option value={0.5}>Very slow (0.5)</option>
          </select>
        </label>
        <button className="btn btn-quiet" onClick={begin}>
          {starts.length ? "Start again" : "Start"}
        </button>
      </div>
      <button className="btn mt-3 w-full py-6 text-xl" onClick={tap} disabled={!tapping}>
        {tapping ? `Tap: word ${starts.length + 1} of ${groups.length}` : complete ? "All words marked" : "Press Start, then tap here (or Space) as each word begins"}
      </button>
      {complete && (
        <div className="mt-5">
          <p className="label">Check it, adjust any word, then save</p>
          <ol className="mt-2 grid gap-1">
            {groups.map((g, i) => (
              <li key={i} className="flex items-center justify-between gap-2">
                <span lang="cop" className="text-xl">
                  {g}
                </span>
                <span className="flex items-center gap-1">
                  <span className="label tabular-nums">{starts[i].toFixed(2)} s</span>
                  <button className="btn btn-quiet px-2" onClick={() => nudge(i, -0.05)} aria-label={`Word ${i + 1} earlier`}>
                    −
                  </button>
                  <button className="btn btn-quiet px-2" onClick={() => nudge(i, 0.05)} aria-label={`Word ${i + 1} later`}>
                    +
                  </button>
                </span>
              </li>
            ))}
          </ol>
          <FollowAlong clip={preview} groups={groups} letters={[]} />
          <button className="btn mt-4" onClick={save}>
            Save timings
          </button>
          {msg && <p className="label mt-2" role="status">{msg}</p>}
        </div>
      )}
      <p className="label mt-4">
        Timings are reviewed on their own <StatusFlag status="draft" />
      </p>
    </div>
  );
}
