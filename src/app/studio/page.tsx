"use client";
/**
 * Recording studio (BRIEF 5.3): shows the next item, records in the browser, trims silence, normalises,
 * lets the speaker redo takes, and keeps them. It can also cut clips out of an existing recording
 * (archive recordings). Takes go to content/audio/incoming through the local server (npm run studio)
 * or as downloads; `npm run audio` then encodes them as Opus with an AAC fallback.
 */
import { at } from "@/lib/base";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBundle } from "@/lib/content";
import type { Speaker, TargetKind } from "@/lib/content-types";
import { db, type TakeRow } from "@/lib/db";
import { decode, encodeWav, micMessage, peaks, processTake, startRecording } from "@/lib/audio";
import { KIND_LABEL, download, hasStudioServer, studioTargets, takeId, type Target } from "@/lib/studio";
import { Waveform } from "@/components/Audio";
import { StatusFlag } from "@/components/Status";

type Mode = "mic" | "file";
interface Pending { samples: Float32Array; sampleRate: number; rawWave: number[]; trimmed: { start: number; end: number }; rawLength: number; archive?: TakeRow["archive"] }

export default function StudioPage() {
  const { bundle, preview, loading } = useBundle();
  const [speakers, setSpeakers] = useState<Speaker[] | null>(null);
  const [speakerId, setSpeakerId] = useState("");
  const [speed, setSpeed] = useState<"normal" | "slow">("normal");
  const [kind, setKind] = useState<TargetKind>("letter");
  const [pos, setPos] = useState(0);
  const [mode, setMode] = useState<Mode>("mic");
  const [server, setServer] = useState(false);
  const [notice, setNotice] = useState("");
  const takes = useLiveQuery(() => db().takes.toArray(), []);

  useEffect(() => {
    fetch(at("/content/studio.json")).then((r) => (r.ok ? r.json() : { speakers: [] })).then((d: { speakers: Speaker[] }) => {
      setSpeakers(d.speakers);
      setSpeakerId((s) => s || d.speakers[0]?.id || "");
    }).catch(() => setSpeakers([]));
    hasStudioServer().then(setServer);
  }, []);

  const all = useMemo(() => (bundle ? studioTargets(bundle) : []), [bundle]);
  // /studio/?target=<id> opens that item (links from review and tests)
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("target");
    const t = want ? all.find((x) => x.id === want) : undefined;
    if (!t) return;
    const k = t.kind;
    queueMicrotask(() => {
      setKind(k);
      setPos(all.filter((x) => x.kind === k).indexOf(t));
    });
  }, [all]);
  const list = useMemo(() => all.filter((t) => t.kind === kind), [all, kind]);
  const done = useMemo(() => {
    const s = new Set<string>();
    for (const t of takes ?? []) if (t.speaker_id === speakerId && t.speed === speed) s.add(t.target_id);
    for (const c of bundle?.audio ?? []) if (!c.local && c.speaker_id === speakerId && c.speed === speed) s.add(c.target_id);
    return s;
  }, [takes, bundle, speakerId, speed]);
  const target = list[Math.min(pos, list.length - 1)];
  const speaker = speakers?.find((s) => s.id === speakerId);

  if (loading) return <div className="page label">Loading</div>;
  if (!preview || !bundle)
    return (
      <div className="page">
        <h1 className="text-3xl">Recording studio</h1>
        <p className="mt-3">The studio is a reviewer tool. Turn on reviewer preview in <Link href="/settings/">Settings</Link>.</p>
      </div>
    );

  const nextOpen = () => {
    const k = list.findIndex((t, i) => i > pos && !done.has(t.id));
    const j = k >= 0 ? k : list.findIndex((t) => !done.has(t.id));
    if (j >= 0) setPos(j);
  };

  return (
    <div className="page">
      <p className="label">
        <Link href="/review/" className="underline">Review</Link> · Recording studio · <Link href="/studio/timing/" className="underline">Follow-along timing</Link>
      </p>
      <h1 className="mt-2 text-3xl">Recording studio</h1>
      <p className="mt-2 max-w-prose">
        Real voices only. Every take is trimmed and levelled here, then reviewed before anyone hears it. Nothing reaches learners until the speaker&apos;s signed consent is filed.
      </p>

      <fieldset className="mt-5 grid gap-3 sm:grid-cols-3">
        <legend className="sr-only">Session</legend>
        <label className="label flex flex-col gap-1">
          Speaker
          <select className="btn btn-quiet text-left" value={speakerId} onChange={(e) => setSpeakerId(e.target.value)}>
            {(speakers ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.credit.startsWith("TODO") ? `${s.id} (${s.role})` : s.credit}
              </option>
            ))}
          </select>
        </label>
        <label className="label flex flex-col gap-1">
          Speed
          <select className="btn btn-quiet text-left" value={speed} onChange={(e) => setSpeed(e.target.value as "normal" | "slow")}>
            <option value="normal">Normal</option>
            <option value="slow">Slow</option>
          </select>
        </label>
        <label className="label flex flex-col gap-1">
          What to record
          <select className="btn btn-quiet text-left" value={kind} onChange={(e) => { setKind(e.target.value as TargetKind); setPos(0); }}>
            {(Object.keys(KIND_LABEL) as TargetKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]} ({all.filter((t) => t.kind === k).length})
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      <p className="label mt-2">Pronunciation system: Greco-Bohairic. Old Bohairic recordings come later, separately (BRIEF 5.2).</p>

      {speaker && speaker.consent.status !== "signed" && (
        <p className="mt-4 border border-rubric p-3" role="note">
          Consent for this speaker is not filed yet. Takes are kept for review, but none will reach learners until signed consent and a licence are recorded in content/audio/speakers.json.
        </p>
      )}
      {(speakers?.length ?? 0) === 0 && <p className="mt-4 rubric">No speakers yet. Add one to content/audio/speakers.json and rebuild.</p>}

      {notice && <p className="label mt-4" role="status">{notice}</p>}
      {!target ? (
        <p className="mt-6">
          Nothing to record here yet.{kind === "liturgy" && " Liturgy lines arrive with the reviewed edition."}
        </p>
      ) : (
        <section className="mt-6 border border-rule p-4" aria-label="Item to record">
          <div className="flex items-center justify-between gap-2">
            <span className="label">
              {pos + 1} of {list.length} · {done.has(target.id) ? "has a take" : "no take yet"}
            </span>
            <span className="flex gap-2">
              <button className="btn btn-quiet" onClick={() => setPos(Math.max(0, pos - 1))} disabled={pos === 0}>
                Back
              </button>
              <button className="btn btn-quiet" onClick={nextOpen}>
                Next without a take
              </button>
            </span>
          </div>
          <p lang="cop" className={`${target.kind === "sentence" || target.kind === "liturgy" ? "cop-lesson" : "cop-hero"} mt-3`}>
            {target.text}
          </p>
          {target.english && <p className="mt-1 italic">{target.english}</p>}
          <div className="mt-4 flex gap-2" role="tablist" aria-label="Source of the take">
            <button role="tab" aria-selected={mode === "mic"} className={`btn ${mode === "mic" ? "" : "btn-quiet"}`} onClick={() => setMode("mic")}>
              Record now
            </button>
            <button role="tab" aria-selected={mode === "file"} className={`btn ${mode === "file" ? "" : "btn-quiet"}`} onClick={() => setMode("file")}>
              From a recording
            </button>
          </div>
          <TakeMaker key={`${target.id}:${mode}`} mode={mode} target={target} speakerId={speakerId} speed={speed} server={server} onKept={(m) => { setNotice(m); nextOpen(); }} />
        </section>
      )}

      <TakesList takes={takes ?? []} all={all} server={server} />
    </div>
  );
}

function TakeMaker({ mode, target, speakerId, speed, server, onKept }: { mode: Mode; target: Target; speakerId: string; speed: "normal" | "slow"; server: boolean; onKept: (message: string) => void }) {
  const [rec, setRec] = useState<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState<{ name: string; samples: Float32Array; sampleRate: number; wave: number[] } | null>(null);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useMemo(() => (pending ? URL.createObjectURL(encodeWav(pending.samples, pending.sampleRate)) : ""), [pending]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => rec?.cancel(), [rec]);

  function prepare(samples: Float32Array, sampleRate: number, archive?: TakeRow["archive"]) {
    const p = processTake(samples, sampleRate);
    if (p.samples.length === 0) {
      setError("No speech was heard in that take. Check the microphone and try again.");
      return;
    }
    setPending({ samples: p.samples, sampleRate, rawWave: peaks(samples, 160), trimmed: p.trimmed, rawLength: samples.length, archive });
  }
  async function toggle() {
    setError("");
    if (rec) {
      const blob = await rec.stop();
      setRec(null);
      try {
        const d = await decode(blob);
        prepare(d.samples, d.sampleRate);
      } catch {
        setError("That take could not be read. Please record it again.");
      }
      return;
    }
    try {
      setPending(null);
      setRec(await startRecording());
    } catch (e) {
      setError(micMessage(e));
    }
  }
  async function loadFile(f: File) {
    setError("");
    try {
      const d = await decode(f);
      setFile({ name: f.name, ...d, wave: peaks(d.samples, 240) });
      setRange([0, Math.min(d.samples.length / d.sampleRate, 5)]);
      setPending(null);
    } catch {
      setError("That file could not be read as audio.");
    }
  }
  function useSelection() {
    if (!file) return;
    const [a, b] = range;
    prepare(file.samples.subarray(Math.floor(a * file.sampleRate), Math.floor(b * file.sampleRate)), file.sampleRate, { file: file.name, start: a, end: b });
  }
  function playSelection() {
    if (!file) return;
    const [a, b] = range;
    const blob = encodeWav(file.samples.subarray(Math.floor(a * file.sampleRate), Math.floor(b * file.sampleRate)), file.sampleRate);
    const el = new Audio(URL.createObjectURL(blob));
    void el.play().catch(() => {});
  }
  async function keep() {
    if (!pending) return;
    const id = takeId(target.id, speakerId, speed);
    const wav = encodeWav(pending.samples, pending.sampleRate);
    const row: TakeRow = {
      id, target_id: target.id, target_kind: target.kind, speaker_id: speakerId, system: "greco_bohairic", speed,
      origin: pending.archive ? "archive" : "studio", archive: pending.archive, wav, duration: pending.samples.length / pending.sampleRate,
      created: new Date().toISOString(), sent: "no",
    };
    if (server) {
      const { wav: _w, sent: _s, starts: _t, ...meta } = row;
      void _w; void _s; void _t;
      const r = await fetch(`/api/studio/take?meta=${encodeURIComponent(JSON.stringify(meta))}`, { method: "PUT", body: wav }).catch(() => null);
      if (r?.ok) row.sent = "server";
    }
    await db().takes.put(row);
    setPending(null);
    onKept(row.sent === "server" ? "Kept and saved to content/audio/incoming." : "Kept in this browser. Download it from the list below.");
  }

  const dur = file ? file.samples.length / file.sampleRate : 0;
  return (
    <div className="mt-4">
      {mode === "mic" ? (
        <button className={`btn ${rec ? "" : "btn-quiet"}`} onClick={toggle} aria-pressed={!!rec}>
          {rec ? "Stop" : pending ? "Redo take" : "Record"}
        </button>
      ) : (
        <div>
          <label className="label flex flex-col gap-1">
            Audio file (an existing recording)
            <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
          </label>
          {file && (
            <div className="mt-3">
              <Waveform data={file.wave} range={dur ? [range[0] / dur, range[1] / dur] : undefined} label={`Waveform of ${file.name}`} />
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <label className="label flex flex-col">
                  Start: {range[0].toFixed(2)} s
                  <input type="range" min={0} max={dur} step={0.01} value={range[0]} onChange={(e) => setRange([Math.min(Number(e.target.value), range[1] - 0.05), range[1]])} />
                </label>
                <label className="label flex flex-col">
                  End: {range[1].toFixed(2)} s
                  <input type="range" min={0} max={dur} step={0.01} value={range[1]} onChange={(e) => setRange([range[0], Math.max(Number(e.target.value), range[0] + 0.05)])} />
                </label>
              </div>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-quiet" onClick={playSelection}>
                  Play selection
                </button>
                <button className="btn btn-quiet" onClick={useSelection}>
                  Use selection
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {rec && <p className="label mt-2" role="status">Recording. Say the item once, then press Stop.</p>}
      {error && <p className="mt-2 rubric" role="alert">{error}</p>}
      {pending && (
        <div className="mt-4">
          <p className="label">Before: the red part is kept</p>
          <Waveform data={pending.rawWave} range={[pending.trimmed.start / pending.rawLength, pending.trimmed.end / pending.rawLength]} label="Waveform before trimming" />
          <p className="label">
            Trimmed {(pending.trimmed.start / pending.sampleRate).toFixed(2)} s from the start and {((pending.rawLength - pending.trimmed.end) / pending.sampleRate).toFixed(2)} s from the end, levelled to -1 dB peak.
          </p>
          <p className="label mt-2">After</p>
          <Waveform data={peaks(pending.samples, 160)} progress={1} label="Waveform after trimming and levelling" />
          <audio ref={audio} src={url} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-quiet" onClick={() => audio.current && (audio.current.currentTime = 0, void audio.current.play().catch(() => {}))}>
              Play take
            </button>
            <button className="btn" onClick={keep}>
              Keep take
            </button>
            <button className="btn btn-quiet" onClick={() => setPending(null)}>
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TakesList({ takes, all, server }: { takes: TakeRow[]; all: Target[]; server: boolean }) {
  const [confirm, setConfirm] = useState("");
  const byId = new Map(all.map((t) => [t.id, t]));
  const unsent = takes.filter((t) => t.sent === "no");
  async function downloadUnsent() {
    for (const t of unsent) {
      const { wav, sent: _s, starts: _t, ...meta } = t;
      void _s; void _t;
      download(`${t.id}.wav`, wav);
      download(`${t.id}.json`, new Blob([JSON.stringify(meta, null, 1)], { type: "application/json" }));
      await db().takes.update(t.id, { sent: "download" });
    }
  }
  if (takes.length === 0) return <p className="label mt-8">No takes kept yet.</p>;
  return (
    <section className="mt-8" aria-labelledby="takes-h">
      <h2 id="takes-h" className="text-2xl">
        Kept takes ({takes.length})
      </h2>
      <p className="label mt-1">
        {server ? "The local server saves takes into content/audio/incoming." : "The local server is not in studio mode, so takes stay in this browser until downloaded."} Then run <code>npm run audio</code> and <code>npm run build</code>.
      </p>
      {unsent.length > 0 && (
        <button className="btn btn-quiet mt-2" onClick={downloadUnsent}>
          Download {unsent.length} take{unsent.length > 1 ? "s" : ""} not yet saved
        </button>
      )}
      <ul className="mt-3 divide-y divide-rule border-y border-rule">
        {[...takes].reverse().map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <span lang="cop" className="text-xl">
                {byId.get(t.target_id)?.text ?? t.target_id}
              </span>{" "}
              <span className="label">
                {t.speed} · {t.duration.toFixed(2)} s · {t.origin === "archive" ? "cut from a recording" : "recorded"} · {t.sent === "server" ? "saved to disk" : t.sent === "download" ? "downloaded" : "in this browser"}
                {t.starts ? " · timed" : ""}
              </span>{" "}
              <StatusFlag status="draft" />
            </span>
            <span className="flex gap-2">
              <button className="btn btn-quiet" onClick={() => void new Audio(URL.createObjectURL(t.wav)).play().catch(() => {})} aria-label={`Play take ${t.id}`}>
                Play
              </button>
              {confirm === t.id ? (
                <button className="btn" onClick={() => db().takes.delete(t.id)} aria-label={`Confirm delete take ${t.id}`}>
                  Confirm delete
                </button>
              ) : (
                <button className="btn btn-quiet" onClick={() => setConfirm(t.id)} aria-label={`Delete take ${t.id}`}>
                  Delete
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
