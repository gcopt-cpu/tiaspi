/** What the recording studio offers to record, in lesson order (BRIEF 5.3). */
import type { Bundle, TargetKind } from "./content-types";

export interface Target { id: string; kind: TargetKind; text: string; english: string; groups?: string[] }

export const KIND_LABEL: Record<TargetKind, string> = {
  letter: "Letters", word: "Words", mark: "Words with marks", sentence: "Sentences", liturgy: "Liturgy lines", conversation: "Conversation",
};

export function studioTargets(b: Bundle): Target[] {
  const byLetter = new Map(b.letters.map((l) => [l.id, l]));
  const unitLetters = b.units.filter((u) => u.kind === "letters").flatMap((u) => u.letters);
  const letters = [...new Set(unitLetters)].map((id) => byLetter.get(id)).filter((l) => !!l).map((l) => ({ id: l.id, kind: "letter" as const, text: l.small, english: l.name }));
  const unitItems = new Set(b.units.flatMap((u) => u.items));
  const words = b.words.filter((w) => unitItems.has(w.id)).map((w) => ({ id: w.id, kind: "word" as const, text: w.text, english: w.gloss_short ?? "" }));
  const marks = b.markWords.filter((m) => unitItems.has(m.id)).map((m) => ({ id: m.id, kind: "mark" as const, text: m.text, english: "" }));
  const used = new Set([...b.words.flatMap((w) => w.gap_sentence_ids), ...b.buildSentenceIds]);
  const sentences = b.sentences.filter((s) => used.has(s.id)).map((s) => ({ id: s.id, kind: "sentence" as const, text: s.text, english: s.translation_en, groups: s.groups }));
  const lines = b.liturgy.lines.map((l) => ({ id: l.id, kind: "liturgy" as const, text: l.text, english: l.meaning_en, groups: l.groups }));
  const conv = (b.conversation?.items ?? []).map((c) => ({ id: c.id, kind: "conversation" as const, text: c.text, english: c.en, groups: c.kind === "phrase" ? c.text.split(" ") : undefined }));
  return [...letters, ...words, ...marks, ...sentences, ...lines, ...conv];
}

/** File-safe take id: target, speaker, speed and time. */
export function takeId(targetId: string, speakerId: string, speed: string, now = new Date()): string {
  const t = now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `take_${targetId}_${speakerId}_${speed}_${t}`.replace(/[^A-Za-z0-9_.-]/g, "_");
}

export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

let studioServer: Promise<boolean> | null = null;
/** True when the local server runs with --studio and can write files into content/audio. */
export function hasStudioServer(): Promise<boolean> {
  if (!studioServer) studioServer = fetch("/api/studio").then((r) => r.ok).catch(() => false);
  return studioServer;
}
