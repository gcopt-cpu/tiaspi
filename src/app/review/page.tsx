"use client";
/**
 * Review tool (BRIEF.md 13). Local only (DECISIONS D-15): decisions are kept in this browser and
 * exported as a JSON file, which goes into content/reviews/ and is applied by `npm run content`.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useBundle, useDictionary, useHymns } from "@/lib/content";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import type { AudioClip, ReviewFile } from "@/lib/content-types";
import Link from "next/link";
import { AudioPlayer, FollowAlong } from "@/components/Audio";

type Kind = "units" | "letters" | "words" | "marks" | "sentences" | "dictionary" | "audio" | "timings" | "liturgy" | "hymns" | "conversation" | "replies";
interface Row { id: string; coptic: string; english: string; detail: string; source: string; status: string; editable?: { field: string; label: string; value: string }[]; clip?: AudioClip; groups?: string[] }

export default function ReviewPage() {
  const { bundle } = useBundle();
  const dict = useDictionary();
  const hymns = useHymns();
  const [settings, save] = useSettings();
  const [kind, setKind] = useState<Kind>("units");
  const decisionsQ = useLiveQuery(() => db().reviews.toArray(), []);
  const decisions = useMemo(() => decisionsQ ?? [], [decisionsQ]);
  const latest = useMemo(() => {
    const m = new Map<string, (typeof decisions)[number]>();
    for (const d of decisions) m.set(d.item_id, d);
    return m;
  }, [decisions]);

  const rows: Row[] = useMemo(() => {
    if (!bundle) return [];
    const credit = (id: string) => bundle.sources.find((s) => s.id === id)?.short_credit ?? id;
    if (kind === "letters")
      return bundle.letters.map((l) => ({
        id: l.id, coptic: `${l.capital} ${l.small}`, english: l.name, status: l.review_status,
        detail: `${l.codepoint} · ${l.unicode_name} · sound: ${l.sound ?? "not supplied"}`,
        source: `name: ${credit(l.name_source_id)}`,
        editable: [
          { field: "name", label: "Church name of the letter", value: l.name },
          { field: "sound", label: "Greco-Bohairic sound (as you would teach it)", value: l.sound ?? "" },
        ],
      }));
    if (kind === "units")
      return bundle.units.map((u) => ({ id: u.id, coptic: u.kind === "letters" ? u.letters.map((id) => bundle.letters.find((l) => l.id === id)?.small ?? "").join(" ") : u.items.map((id) => id.replace(/^\w+:/, "")).join(" "), english: `${u.number}. ${u.title}`, status: u.review_status, detail: u.note, source: "lesson order (teacher reviewer)" }));
    if (kind === "words")
      return bundle.words.map((w) => ({ id: w.id, coptic: w.text, english: w.gloss_en ?? "(no meaning linked)", status: w.review_status, detail: `${w.kind === "vocab" ? "unit 5 word" : "letter example"} · ${w.upos}, ${w.per_10k} per 10,000 words`, source: `${credit(w.source_id)}${w.dictionary_id ? `; meaning: ${credit("src-cdo")} ${w.dictionary_id}` : ""}` }));
    if (kind === "marks")
      return bundle.markWords.map((m) => ({ id: m.id, coptic: m.text, english: m.mark, status: m.review_status, detail: `${m.count} times in the texts`, source: credit(m.source_id) }));
    if (kind === "sentences")
      return bundle.sentences.map((s) => ({ id: s.id, coptic: s.text, english: s.translation_en, status: s.review_status, detail: s.credit, source: `${credit(s.source_id)}; text: ${s.text_source}` }));
    if (kind === "audio" || kind === "timings") {
      const texts = new Map<string, { text: string; english: string; groups?: string[] }>([
        ...bundle.letters.map((l) => [l.id, { text: l.small, english: l.name }] as const),
        ...bundle.words.map((w) => [w.id, { text: w.text, english: w.gloss_short ?? "" }] as const),
        ...bundle.markWords.map((m) => [m.id, { text: m.text, english: m.mark }] as const),
        ...bundle.sentences.map((x) => [x.id, { text: x.text, english: x.translation_en, groups: x.groups }] as const),
        ...bundle.liturgy.lines.map((x) => [x.id, { text: x.text, english: x.meaning_en, groups: x.groups }] as const),
        ...bundle.conversation.items.map((x) => [x.id, { text: x.text, english: x.en, groups: x.text.split(" ") }] as const),
      ]);
      const speaker = (id: string) => bundle.speakers.find((sp) => sp.id === id);
      const processed = bundle.audio.filter((c) => !c.local && (kind === "audio" || c.timing));
      return processed.map((c) => {
        const t = texts.get(c.target_id);
        const sp = speaker(c.speaker_id);
        return kind === "audio"
          ? { id: c.id, coptic: t?.text ?? c.target_id, english: t?.english ?? "", status: c.review_status, clip: c,
              detail: `${c.speed} · ${c.duration.toFixed(2)} s · ${c.system.replace("_", "-")}`,
              source: `${sp?.role ?? c.speaker_id}; consent: ${sp?.consent.status ?? "unknown"}` }
          : { id: c.timing!.id, coptic: t?.text ?? c.target_id, english: t?.english ?? "", status: c.timing!.review_status, clip: c, groups: t?.groups,
              detail: `word starts: ${c.timing!.starts.map((x) => x.toFixed(2)).join(", ")}`, source: "follow-along timing tool" };
      });
    }
    if (kind === "hymns")
      return (hymns ?? []).slice(0, 300).map((h) => ({ id: h.id, coptic: h.title_cop, english: h.title_en, status: h.review_status, detail: `${h.categories.join(" · ")} · ${h.line_count} lines · ${Math.round(h.coverage * 100)}% of words in the Bohairic sources${h.flags.length ? ` · check: ${h.flags.join("; ")}` : ""}`, source: `${credit(h.source_id)}; ${h.url}; check every line against a printed book before approving` }));
    if (kind === "conversation")
      return [
        ...bundle.conversation.units.map((u) => ({ id: u.id, coptic: "", english: `Conversation ${u.number}. ${u.title} (tasbeha.org lesson ${u.lesson})`, status: u.review_status, detail: `${u.item_ids.length} items · ${u.goal}`, source: `${credit(u.source_id)}; ${u.url}` })),
        ...bundle.conversation.items.map((c) => ({ id: c.id, coptic: c.text, english: c.en, status: c.review_status, detail: `${c.kind} · lesson ${c.lesson} · reading on tasbeha.org: ${c.read}${c.note ? ` · note: ${c.note}` : ""}`, source: `${credit(c.source_id)}; ${c.url}` })),
      ];
    if (kind === "replies") {
      const byId = new Map(bundle.conversation.items.map((c) => [c.id, c]));
      return bundle.conversation.replies.map((r) => ({ id: r.id, coptic: `${byId.get(r.prompt_id)?.text} → ${byId.get(r.reply_id)?.text}`, english: `${byId.get(r.prompt_id)?.en} → ${byId.get(r.reply_id)?.en}`, status: r.review_status, detail: r.why, source: `${credit("src-tasbeha")}; content/conversation/replies.json` }));
    }
    if (kind === "liturgy")
      return bundle.liturgy.lines.map((l) => ({ id: l.id, coptic: l.text, english: l.meaning_en, status: l.review_status, detail: `${l.speaker} · ${l.section_en} · said ${l.times_said}x · ${l.unit_id || "not in a unit"}`, source: credit(l.source_id) }));
    return (dict ?? []).slice(0, 300).map((e) => ({ id: e.id, coptic: e.lemma, english: e.gloss_en.join("; "), status: e.review_status, detail: `${e.pos} ${e.gender} ${e.crum.join(", ")}`, source: credit(e.source_id) }));
  }, [bundle, dict, hymns, kind]);

  async function decide(item_id: string, decision: "approve" | "reject" | "edit", extra: { field?: string; value?: string; note?: string } = {}) {
    if (!settings.reviewer.trim()) return;
    await db().reviews.add({ item_id, decision, ...extra, at: new Date().toISOString(), reviewer: settings.reviewer.trim() });
  }

  function exportFile() {
    const mine = decisions.filter((d) => d.reviewer === settings.reviewer.trim());
    const file: ReviewFile = {
      format: "tiaspi-review-v1",
      reviewer: settings.reviewer.trim(),
      exported_at: new Date().toISOString(),
      decisions: mine.map(({ item_id, decision, field, value, note, at }) => ({ item_id, decision, field, value, note, at })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `review-${file.reviewer.replace(/\W+/g, "-").toLowerCase()}-${file.exported_at.slice(0, 19).replace(/[:T]/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page review max-w-[60rem]">
      <h1 className="text-3xl">Review</h1>
      <p className="label mt-1">
        Tools: <Link href="/studio/" className="underline">Recording studio</Link> · <Link href="/studio/timing/" className="underline">Follow-along timing</Link>
      </p>
      <p className="mt-1 max-w-prose text-ink-2">
        Nothing reaches learners until a named reviewer approves it. Your decisions are saved in this browser. When you finish, export them and send the file to Gabriel.
      </p>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <label className="flex flex-col">
          <span className="label">Your name (recorded with every decision)</span>
          <input className="min-h-12 border-[1.5px] border-ink bg-paper px-3" value={settings.reviewer} onChange={(e) => save({ reviewer: e.target.value })} />
        </label>
        <button className="btn" onClick={exportFile} disabled={!settings.reviewer.trim() || decisions.length === 0}>
          Export decisions ({decisions.filter((d) => d.reviewer === settings.reviewer.trim()).length})
        </button>
      </div>
      {!settings.preview && <p className="mt-4 rubric">Switch on reviewer preview in Settings to see unreviewed items.</p>}
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Item type">
        {(["units", "letters", "words", "marks", "sentences", "dictionary", "audio", "timings", "liturgy", "hymns", "conversation", "replies"] as Kind[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={`btn ${kind === k ? "" : "btn-quiet"}`} onClick={() => setKind(k)}>
            {k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      <ul className="mt-4">
        {rows.length === 0 && <li className="label py-4">Nothing to review here yet.</li>}
        {rows.map((r) => (
          <ReviewRow key={r.id} row={r} latest={latest.get(r.id)} onDecide={decide} disabled={!settings.reviewer.trim()} />
        ))}
      </ul>
    </div>
  );
}

function ReviewRow({ row, latest, onDecide, disabled }: { row: Row; latest?: { decision: string; field?: string; value?: string; reviewer: string }; onDecide: (id: string, d: "approve" | "reject" | "edit", x?: { field?: string; value?: string; note?: string }) => void; disabled: boolean }) {
  const [note, setNote] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});
  return (
    <li className="grid gap-2 border-b border-rule py-4 md:grid-cols-[1fr_16rem]">
      <div>
        <p lang="cop" className="text-2xl">
          {row.coptic}
        </p>
        <p>{row.english}</p>
        {row.clip && (row.groups ? <FollowAlong clip={row.clip} groups={row.groups} letters={[]} /> : <AudioPlayer normal={row.clip} />)}
        <p className="label">{row.detail}</p>
        <p className="label">Source: {row.source}</p>
        <p className="label">
          Status: {row.status}
          {latest && ` · your last decision: ${latest.decision}${latest.field ? ` ${latest.field}` : ""} (${latest.reviewer})`}
        </p>
        {row.editable?.map((f) => (
          <label key={f.field} className="mt-2 flex flex-col">
            <span className="label">{f.label}</span>
            <span className="flex gap-2">
              <input className="min-h-10 flex-1 border border-rule bg-paper px-2" defaultValue={f.value} onChange={(e) => setEdits({ ...edits, [f.field]: e.target.value })} />
              <button className="btn btn-quiet" disabled={disabled || edits[f.field] === undefined} onClick={() => onDecide(row.id, "edit", { field: f.field, value: edits[f.field], note })}>
                Save
              </button>
            </span>
          </label>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <input className="min-h-10 border border-rule bg-paper px-2" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label={`Note for ${row.id}`} />
        <div className="flex gap-2">
          <button className="btn flex-1" disabled={disabled} onClick={() => onDecide(row.id, "approve", { note })}>
            Approve
          </button>
          <button className="btn btn-quiet flex-1" disabled={disabled} onClick={() => onDecide(row.id, "reject", { note })}>
            Reject
          </button>
        </div>
      </div>
    </li>
  );
}
