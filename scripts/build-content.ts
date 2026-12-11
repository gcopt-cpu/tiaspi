/**
 * Builds the app's content bundles from content/ (BRIEF.md section 13).
 *
 *   npx tsx scripts/build-content.ts
 *
 * - Applies reviewer decisions from content/reviews/*.json.
 * - Writes public/content/learner.json and dictionary-learner.json (approved items only) and, unless
 *   TIASPI_PREVIEW=0, preview.json and dictionary-preview.json (every item not rejected) for reviewer preview.
 * - Writes content/needs-review.json listing every gap that needs a reviewer or a source.
 * Nothing here creates Coptic text: every string is copied from content/ files. Selections (which words a
 * unit uses) are computed from frequency data and stay "draft" until a reviewer approves them.
 */
import fs from "node:fs";
import path from "node:path";
import { JINKIM, OVERLINE_MARKS, graphemes, isBohairicLetter, searchKey, sortCoptic, validateCoptic } from "../src/lib/coptic";
import type { StoredClip } from "./process-audio";
import type {
  AudioClip, ConversationTrack, ConvItem, ConvReply, ConvUnit, Hymn, HymnSummary, LiturgyLine, LiturgyTrack, LiturgyUnit, Speaker,
  Bundle, DictEntry, LetterItem, MarkWord, ReviewFile, ReviewStatus, SentenceItem, UnitItem, WordItem,
} from "../src/lib/content-types";

const root = path.resolve(__dirname, "..");
const read = <T>(p: string): T => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;

const VOCAB_UNIT_SIZE = 24;
const JINKIM_WORDS = 16;
const OVERLINE_WORDS = 8;
const BUILD_SENTENCES = 150;

interface RawLetter {
  id: string; order: number; small: string; capital: string; block: string; origin: string;
  unicode_name: string; name_draft: string; name_source_id: string; source_id: string; review_status: ReviewStatus;
  codepoint_small: string;
}
interface RawEntry {
  id: string; tla_id: string; lemma: string; pos: string; gender: string; greek_origin: boolean;
  forms: { text: string }[]; senses: { gloss: { en?: string } }[]; crum: string[]; url: string;
  source_id: string; review_status: ReviewStatus;
}
interface RawFreq { lemma: string; count: number; per_10k: number; upos: string }
interface RawSentence {
  id: string; corpus: string; doc: string; text: string; groups: string[]; lemmas: string[]; translation_en: string;
  has_jinkim: boolean; text_source: string; source_id: string; review_status: ReviewStatus;
}

// ---------- reviews ----------
const reviewDir = path.join(root, "content/reviews");
const reviewFiles = fs.existsSync(reviewDir) ? fs.readdirSync(reviewDir).filter((f) => f.endsWith(".json")).sort() : [];
const decisions = new Map<string, { status: ReviewStatus | "rejected"; reviewer: string; edits: Record<string, string> }>();
for (const f of reviewFiles) {
  const rf = read<ReviewFile>(`content/reviews/${f}`);
  if (rf.format !== "tiaspi-review-v1") throw new Error(`${f}: unknown review file format`);
  for (const d of rf.decisions) {
    const prev = decisions.get(d.item_id) ?? { status: "draft" as ReviewStatus, reviewer: rf.reviewer, edits: {} };
    const next = { ...prev, reviewer: rf.reviewer };
    if (d.decision === "approve") next.status = "approved";
    else if (d.decision === "reject") next.status = "rejected";
    else if (d.decision === "edit" && d.field && d.value !== undefined) {
      next.edits = { ...prev.edits, [d.field]: d.value };
      next.status = "in_review";
    }
    decisions.set(d.item_id, next);
  }
}
type Status = ReviewStatus | "rejected";
const statusOf = (id: string, base: ReviewStatus = "draft"): Status => decisions.get(id)?.status ?? base;

// ---------- letters ----------
const letters: (Omit<LetterItem, "review_status"> & { review_status: Status })[] = read<{ letters: RawLetter[] }>("content/letters.json").letters.map((l) => {
  const d = decisions.get(l.id);
  const name = d?.edits.name;
  const sound = d?.edits.sound;
  return {
    id: l.id, order: l.order, small: l.small, capital: l.capital, block: l.block, origin: l.origin,
    codepoint: l.codepoint_small, unicode_name: l.unicode_name,
    name: name ?? l.name_draft,
    name_source_id: name ? `reviewer:${d!.reviewer}` : l.name_source_id,
    sound: sound ?? null,
    sound_source_id: sound ? `reviewer:${d!.reviewer}` : null,
    source_id: l.source_id,
    review_status: statusOf(l.id, l.review_status),
  };
});

// ---------- sentences ----------
const rawSentences = read<{ sentences: RawSentence[] }>("content/corpus/sentences-bohairic.json").sentences;
const sentenceById = new Map(rawSentences.map((s) => [s.id, s]));
const byLemma = new Map<string, string[]>();
for (const s of rawSentences) for (const l of s.lemmas ?? []) {
  const k = searchKey(l);
  if (!byLemma.has(k)) byLemma.set(k, []);
  byLemma.get(k)!.push(s.id);
}
const usedSentences = new Set<string>();

// ---------- dictionary ----------
const rawEntries = read<{ entries: RawEntry[] }>("content/lexicon/cdo-bohairic.json").entries;
const droppedForms: { item_id: string; field: string; reason: string }[] = [];
for (const e of rawEntries) {
  e.forms = e.forms.filter((f) => {
    const issues = validateCoptic(f.text);
    if (issues.length) droppedForms.push({ item_id: e.id, field: "form", reason: `Form "${f.text}" left out: ${issues[0].message}` });
    return issues.length === 0;
  });
}
type Dict = Omit<DictEntry, "review_status"> & { review_status: Status };
const dict: Dict[] = sortCoptic(rawEntries.filter((e) => e.forms.length > 0), (e) => e.lemma).map((e) => {
  const formKeys = [...new Set(e.forms.map((f) => searchKey(f.text)))];
  // short cited examples: sentences whose Scriptorium lemma equals one of the entry's forms
  const ex = [...new Set(formKeys.flatMap((k) => byLemma.get(k) ?? []))]
    .map((id) => sentenceById.get(id)!)
    .sort((a, b) => a.groups.length - b.groups.length || (a.id < b.id ? -1 : 1))
    .slice(0, 2)
    .map((s) => s.id);
  ex.forEach((id) => usedSentences.add(id));
  return {
    id: e.id, tla_id: e.tla_id, lemma: e.forms.some((f) => f.text === e.lemma) ? e.lemma : e.forms[0].text, key: searchKey(e.lemma),
    forms: [...new Set(e.forms.map((f) => f.text))], form_keys: formKeys,
    pos: e.pos, gender: e.gender, greek_origin: e.greek_origin,
    gloss_en: e.senses.map((s) => s.gloss.en).filter((g): g is string => !!g),
    crum: e.crum, url: e.url, example_ids: ex, source_id: e.source_id,
    review_status: statusOf(e.id, e.review_status),
  };
});
const dictByKey = new Map<string, Dict[]>();
for (const e of dict) for (const k of e.form_keys) dictByKey.set(k, [...(dictByKey.get(k) ?? []), e]);
const POS: Record<string, RegExp> = { VERB: /^Vb/, NOUN: /^Subst/, ADJ: /^Adj/, ADV: /^Adv/ };
/**
 * Link a Scriptorium lemma to a CDO entry only when exactly one Bohairic entry has that form and a
 * matching part of speech (DECISIONS D-26). Homonyms and part-of-speech mismatches stay unlinked.
 */
function lookup(lemma: string, upos: string): Dict | undefined {
  const re = POS[upos];
  const hits = (dictByKey.get(searchKey(lemma)) ?? []).filter((e) => !re || re.test(e.pos));
  return hits.length === 1 ? hits[0] : undefined;
}

/**
 * Corpus check for a dictionary meaning (DECISIONS D-26): the share of sentences containing the lemma
 * whose English translation contains a word from the gloss (first four letters, so "multiply" matches
 * "multiplied"). Catches homonyms such as a form whose only Bohairic dictionary entry is a rare word.
 */
const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "unclear", "specific", "sense", "usage", "general", "something", "someone", "thing", "one"]);
function glossSupport(lemma: string, gloss: string): number {
  const stems = (gloss.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 4));
  const ids = (byLemma.get(searchKey(lemma)) ?? []).slice(0, 60);
  if (!stems.length || !ids.length) return 0;
  const hit = ids.filter((id) => {
    const t = sentenceById.get(id)!.translation_en.toLowerCase();
    return stems.some((st) => new RegExp(`\\b${st}`).test(t));
  }).length;
  return hit / ids.length;
}
const MIN_SUPPORT = 0.15;

// ---------- words ----------
const freq = read<{ items: RawFreq[] }>("content/corpus/frequency-bohairic.json").items;
const units = read<{ units: UnitItem[]; tracks: { id: string; title: string; note: string }[] }>("content/units/foundations.json");
type Word = Omit<WordItem, "review_status"> & { review_status: Status };
const words: Word[] = [];
const wordIds = new Set<string>();
const plainLetters = (t: string) => [...t].every(isBohairicLetter);
const gapSentences = (lemma: string) =>
  rawSentences.filter((s) => s.groups.length >= 3 && s.groups.length <= 8 && s.groups.includes(lemma)).slice(0, 3).map((s) => s.id);
function addWord(f: RawFreq, kind: WordItem["kind"]): string {
  const id = `${kind === "vocab" ? "vocab" : "freq"}:${f.lemma}`;
  if (wordIds.has(id)) return id;
  wordIds.add(id);
  const found = lookup(f.lemma, f.upos);
  const entry = found && found.gloss_en[0] && glossSupport(f.lemma, found.gloss_en[0]) >= MIN_SUPPORT ? found : undefined;
  const gaps = kind === "vocab" ? gapSentences(f.lemma) : [];
  gaps.forEach((s) => usedSentences.add(s));
  words.push({
    id, kind, text: f.lemma, per_10k: f.per_10k, upos: f.upos,
    dictionary_id: entry?.id ?? null, gloss_en: entry?.gloss_en[0] ?? null,
    gloss_short: entry?.gloss_en[0] ? entry.gloss_en[0].replace(/\s*\(.*$/, "").trim() : null,
    gap_sentence_ids: gaps,
    source_id: "src-scriptorium", review_status: statusOf(id),
  });
  return id;
}
// letter units: three frequent words per letter
for (const u of units.units.filter((x) => x.kind === "letters")) {
  for (const letterId of u.letters) {
    const letter = letters.find((l) => l.id === letterId)!;
    let picked = 0;
    for (const f of freq) {
      if (picked >= 3) break;
      const n = [...f.lemma].length;
      if (f.upos === "PROPN" || n < 3 || n > 7 || !plainLetters(f.lemma) || ![...f.lemma].includes(letter.small)) continue;
      addWord(f, "letter-word");
      picked++;
    }
  }
}
// words unit: most frequent content words with a dictionary meaning
const vocabUnit = units.units.find((u) => u.kind === "words");
if (vocabUnit) {
  vocabUnit.items = [];
  for (const f of freq) {
    if (vocabUnit.items.length >= VOCAB_UNIT_SIZE) break;
    const n = [...f.lemma].length;
    if (f.upos === "PROPN" || n < 2 || n > 8 || !plainLetters(f.lemma)) continue;
    const entry = lookup(f.lemma, f.upos);
    if (!entry || entry.gloss_en.length === 0) continue;
    if (glossSupport(f.lemma, entry.gloss_en[0]) < MIN_SUPPORT) continue;
    vocabUnit.items.push(addWord(f, "vocab"));
  }
}

// ---------- marked words (jinkim, overline) ----------
const markCounts = new Map<string, { count: number; sentence: string }>();
for (const s of rawSentences) {
  for (const g of s.groups) {
    const prev = markCounts.get(g);
    markCounts.set(g, { count: (prev?.count ?? 0) + 1, sentence: prev?.sentence ?? s.id });
  }
}
type Mark = Omit<MarkWord, "review_status"> & { review_status: Status };
function pickMarked(kind: MarkWord["mark"], n: number): Mark[] {
  const has = (gr: string) => (kind === "jinkim" ? gr.includes(JINKIM) : [...gr].some((c) => OVERLINE_MARKS.has(c)));
  return [...markCounts.entries()]
    .filter(([g]) => {
      const gs = graphemes(g);
      return gs.length >= 2 && gs.length <= 8 && gs.some(has) && validateCoptic(g, { strict: true }).length === 0;
    })
    .sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1))
    .slice(0, n)
    .map(([g, v]) => {
      usedSentences.add(v.sentence);
      const id = `mark:${g}`;
      return {
        id, text: g, mark: kind, mark_indices: graphemes(g).flatMap((x, i) => (has(x) ? [i] : [])),
        count: v.count, sentence_id: v.sentence, source_id: "src-scriptorium", review_status: statusOf(id),
      };
    });
}
const markWords = [...pickMarked("jinkim", JINKIM_WORDS), ...pickMarked("overline", OVERLINE_WORDS)];
const marksUnit = units.units.find((u) => u.kind === "marks");
if (marksUnit) marksUnit.items = markWords.map((m) => m.id);

// ---------- sentences for building (short, whole-sentence translations) ----------
const buildPool = rawSentences
  .filter((s) => s.groups.length >= 3 && s.groups.length <= 5 && s.translation_en.split(" ").length <= 14)
  .sort((a, b) => (a.corpus === "bohairic.nt" ? 0 : 1) - (b.corpus === "bohairic.nt" ? 0 : 1) || a.groups.length - b.groups.length || (a.id < b.id ? -1 : 1))
  .slice(0, BUILD_SENTENCES);
buildPool.forEach((s) => usedSentences.add(s.id));
type Sent = Omit<SentenceItem, "review_status"> & { review_status: Status };
const sentences: Sent[] = [...usedSentences].map((id) => {
  const s = sentenceById.get(id)!;
  return {
    id, text: s.text, groups: s.groups, translation_en: s.translation_en, credit: `${s.corpus}, ${s.doc.replace(/_/g, " ")}`,
    text_source: s.text_source, has_jinkim: s.has_jinkim, source_id: s.source_id, review_status: statusOf(id, s.review_status),
  };
});

// ---------- audio (BRIEF 5.3) ----------
const speakers = read<{ speakers: Speaker[] }>("content/audio/speakers.json").speakers;
const speakerById = new Map(speakers.map((sp) => [sp.id, sp]));
const consented = (sp: Speaker | undefined) =>
  !!sp && sp.consent.status === "signed" && !!sp.consent.document && !sp.license.startsWith("TODO") && !sp.credit.startsWith("TODO");
const storedClips = read<{ clips: StoredClip[] }>("content/audio/clips.json").clips;
const timingDir = path.join(root, "content/audio/timings");
const timingFor = (clipId: string): { id: string; starts: number[]; review_status: Status } | null => {
  const f = path.join(timingDir, `${clipId.replace(/:/g, "_")}.json`);
  if (!fs.existsSync(f)) return null;
  const t = JSON.parse(fs.readFileSync(f, "utf8")) as { starts: number[] };
  const id = `timing:${clipId}`;
  return { id, starts: t.starts, review_status: statusOf(id) };
};
type Clip = Omit<AudioClip, "review_status" | "timing"> & { review_status: Status; timing: ReturnType<typeof timingFor> };
const clips: Clip[] = storedClips.map((c) => {
  const sp = speakerById.get(c.speaker_id);
  return {
    id: c.id, target_id: c.target_id, target_kind: c.target_kind as AudioClip["target_kind"], speaker_id: c.speaker_id,
    system: c.system, speed: c.speed, duration: c.duration,
    sources: [
      { src: `/audio/${c.files.opus}`, type: 'audio/ogg; codecs="opus"' },
      { src: `/audio/${c.files.aac}`, type: "audio/mp4" },
    ],
    timing: timingFor(c.id), license: sp?.license ?? "", credit: sp?.credit ?? "", source_id: `speaker:${c.speaker_id}`,
    review_status: statusOf(c.id, c.review_status),
  };
});
function audioFor(mode: "learner" | "preview"): { clips: AudioClip[]; speakers: Speaker[] } {
  const ok = (c: Clip) => (mode === "learner" ? c.review_status === "approved" && consented(speakerById.get(c.speaker_id)) : c.review_status !== "rejected");
  const out = clips.filter(ok).map((c) => ({
    ...c,
    timing: c.timing && (mode === "learner" ? c.timing.review_status === "approved" : c.timing.review_status !== "rejected") ? c.timing : null,
  })) as AudioClip[];
  const used = new Set(out.map((c) => c.speaker_id));
  return { clips: out, speakers: speakers.filter((sp) => used.has(sp.id) && (mode === "preview" || consented(sp))) };
}

// ---------- liturgy (BRIEF 3.7) ----------
const liturgyRaw = read<LiturgyTrack & { placeholder_units: number }>("content/liturgy/track.json");
function liturgyFor(mode: "learner" | "preview"): LiturgyTrack {
  if (liturgyRaw.edition_status === "awaiting") {
    // placeholder structure only, no Coptic text
    const units: LiturgyUnit[] = mode === "preview"
      ? Array.from({ length: liturgyRaw.placeholder_units }, (_, k) => ({ id: `liturgy-${k + 1}`, number: k + 1, title: `Responses, part ${k + 1}`, line_ids: [], review_status: "draft" }))
      : [];
    return { edition_status: "awaiting", edition_title: mode === "preview" ? liturgyRaw.edition_title : "", units, lines: [] };
  }
  const st = (id: string, base: ReviewStatus) => statusOf(id, base);
  const keep = (x: Status) => (mode === "learner" ? x === "approved" : x !== "rejected");
  const lines = liturgyRaw.lines.map((l) => ({ ...l, review_status: st(l.id, l.review_status) })).filter((l) => keep(l.review_status)) as LiturgyLine[];
  const ids = new Set(lines.map((l) => l.id));
  const units = liturgyRaw.units
    .map((u) => ({ ...u, line_ids: u.line_ids.filter((i) => ids.has(i)), review_status: st(u.id, u.review_status) }))
    .filter((u) => keep(u.review_status) && u.line_ids.length > 0) as LiturgyUnit[];
  return { edition_status: "imported", edition_title: liturgyRaw.edition_title, units, lines };
}

// ---------- hymns from tasbeha.org (DECISIONS D-42) ----------
interface RawHymn { id: string; url: string; title_en: string; title_cop: string; categories: string[]; provenance?: string; lines: { para: number; coptic_words: string[]; translit: string; english: string }[] }
const hymnRawFile = path.join(root, "content/hymns/tasbeha-raw.json");
const PUNCT_ONLY = /^[.:,;·+*()\[\]-]+$/;
const knownKeys = new Set<string>([
  ...dict.flatMap((e) => e.forms.map((f) => searchKey(f))),
  ...rawSentences.flatMap((x) => x.groups.map((g) => searchKey(g))),
]);
const hymnFlags: { item_id: string; field: string; reason: string }[] = [];
type HymnS = Omit<Hymn, "review_status"> & { review_status: Status };
const hymns: HymnS[] = [];
if (fs.existsSync(hymnRawFile)) {
  for (const h of read<{ hymns: RawHymn[] }>("content/hymns/tasbeha-raw.json").hymns) {
    const flags: string[] = [];
    const lines = h.lines
      .filter((l) => l.coptic_words.length > 0)
      .map((l) => ({
        para: l.para,
        coptic: l.coptic_words.join(" "),
        // word groups for highlighting and lookups: edge punctuation and the brackets that mark optional parts are left out
        groups: l.coptic_words.map((w) => w.replace(/^[(*[]+/, "").replace(/[.:,;·+*)\]]+$/, "")).filter((w) => w && !PUNCT_ONLY.test(w)),
        translit: l.translit,
        english: l.english,
      }));
    let bad = 0;
    for (const l of lines) {
      const issues = [...validateCoptic(l.coptic), ...l.groups.flatMap((g) => validateCoptic(g, { strict: true }))];
      if (issues.length) bad++;
    }
    if (bad) flags.push(`${bad} line(s) with characters outside Bohairic Coptic`);
    if (h.title_cop && validateCoptic(h.title_cop).length) flags.push("Coptic title has characters outside Bohairic Coptic");
    const words = lines.flatMap((l) => l.groups).filter((g) => !/[\u0305\uFE24-\uFE26]/.test(g)); // numerals and abbreviations aside
    const coverage = words.length ? words.filter((g) => knownKeys.has(searchKey(g))).length / words.length : 0;
    if (lines.length === 0) flags.push("no Coptic text");
    else if (coverage < 0.5) flags.push(`only ${Math.round(coverage * 100)}% of words found in the Bohairic sources: check dialect and spelling`);
    if (lines.some((l) => !l.english)) flags.push("some lines have no English");
    const titleKey = searchKey(h.title_cop);
    if (h.title_cop && lines.length && !lines.some((l) => l.groups.some((g) => searchKey(g) === titleKey)) && !h.title_cop.includes(" ")) flags.push("Coptic title spelled differently from the text");
    if (flags.length) hymnFlags.push({ item_id: h.id, field: "text", reason: flags.join("; ") });
    hymns.push({
      id: h.id, url: h.url, title_en: h.title_en, title_cop: h.title_cop, categories: h.categories, provenance: h.provenance ?? "", line_count: lines.length,
      coverage: Math.round(coverage * 100) / 100, flags, lines, source_id: "src-tasbeha", review_status: statusOf(h.id),
    });
  }
}
if (hymns.length) {
  const kinds = new Map<string, number>();
  for (const h of hymns) for (const f of h.flags) { const k = f.replace(/^\d+ line\(s\)/, "N lines").replace(/only \d+%/, "under 50%"); kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  const cats = new Map<string, number>();
  for (const h of hymns) cats.set(h.categories[0] ?? "(none)", (cats.get(h.categories[0] ?? "(none)") ?? 0) + 1);
  const shown = hymns.filter((h) => h.lines.length > 0 && !h.flags.some((f) => f.includes("outside Bohairic")));
  const md = [
    "# tasbeha.org hymn import report",
    "",
    `Generated by npm run content on ${new Date().toISOString().slice(0, 10)}. Source: tasbeha.org, St. Mark Coptic Orthodox Church, Jersey City (DECISIONS D-42). All hymns are draft.`,
    "",
    `- Hymns with Coptic text: ${hymns.length}`,
    `- Shown in reviewer preview (every line valid Bohairic Coptic): ${shown.length}`,
    `- Held back (a line has characters outside Bohairic Coptic): ${hymns.length - shown.length}`,
    `- Lines: ${hymns.reduce((n, h) => n + h.lines.length, 0)}; words: ${hymns.reduce((n, h) => n + h.lines.reduce((m, l) => m + l.groups.length, 0), 0)}`,
    `- Median share of words also found in the CDO lexicon or Scriptorium: ${Math.round([...hymns].map((h) => h.coverage).sort((a, b) => a - b)[Math.floor(hymns.length / 2)] * 100)}%`,
    "",
    "## Flags",
    "",
    "Low word coverage often means a hymn sung in Greek (written in Coptic letters), which the Church uses in the liturgy, rather than a spelling problem. A reviewer decides (DECISIONS D-44).",
    "",
    ...[...kinds].sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${v} hymns: ${k}`),
    "",
    "## Hymns by first category",
    "",
    ...[...cats].sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`),
    "",
    "## Flagged hymns",
    "",
    ...hymns.filter((h) => h.flags.length).map((h) => `- [${h.title_en || h.id}](${h.url}): ${h.flags.join("; ")}`),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(root, "content/hymns/REPORT.md"), md);
}
/** a hymn is shown (even in preview) only when every line is valid Coptic */
const hymnShowable = (h: HymnS) => h.lines.length > 0 && !h.flags.some((f) => f.includes("outside Bohairic") || f === "no Coptic text");
function hymnsFor(mode: "learner" | "preview"): Hymn[] {
  return hymns.filter((h) => hymnShowable(h) && (mode === "learner" ? h.review_status === "approved" : h.review_status !== "rejected")) as Hymn[];
}


// ---------- conversation, from tasbeha.org Learn Coptic (DECISIONS D-47) ----------
interface RawConvEntry { read: string; cop: string; en: string; note: string }
interface RawConvLesson {
  lesson: string; url: string; title: string; subtitle: string; goal: string; learn: string[]; church: string[];
  letters: ConvUnit["letters"]; words: RawConvEntry[]; phrases: RawConvEntry[];
}
const CONV_CREDIT = "Learn Coptic course, tasbeha.org, St. Mark Coptic Orthodox Church, Jersey City, NJ";
const convFile = "content/conversation/tasbeha-learn-raw.json";
const convFlags: { item_id: string; field: string; reason: string }[] = [];
type ConvItemS = Omit<ConvItem, "review_status"> & { review_status: Status };
const convItems: ConvItemS[] = [];
const convUnitsRaw: (Omit<ConvUnit, "review_status"> & { review_status: Status })[] = [];
const convReplies: (Omit<ConvReply, "review_status"> & { review_status: Status })[] = [];
if (fs.existsSync(path.join(root, convFile))) {
  const raw = read<{ source_id: string; units: Record<string, string>; lessons: RawConvLesson[] }>(convFile);
  const sectionOf = (lesson: string) => raw.units[lesson.split("-")[0]] ?? "";
  for (const [n, l] of raw.lessons.entries()) {
    if (!l.url.startsWith("https://tasbeha.org/learn-coptic/")) throw new Error(`${l.lesson}: unexpected URL ${l.url}`);
    const ids: string[] = [];
    const add = (e: RawConvEntry, kind: "word" | "phrase", k: number) => {
      const id = `conv:${l.lesson}:${kind === "word" ? "w" : "p"}${k}`;
      const text = e.cop.normalize("NFC");
      const issues = [...validateCoptic(text), ...text.split(" ").flatMap((g) => validateCoptic(g))];
      if (!text || !e.en || issues.length) {
        convFlags.push({ item_id: id, field: "text", reason: `Left out: ${!text ? "no Coptic" : !e.en ? "no English" : issues[0].message}.` });
        return;
      }
      convItems.push({ id, lesson: l.lesson, kind, text, read: e.read, en: e.en, note: e.note, url: l.url, source_id: raw.source_id, review_status: statusOf(id) });
      ids.push(id);
    };
    l.words.forEach((e, k) => add(e, "word", k));
    l.phrases.forEach((e, k) => add(e, "phrase", k));
    const id = `conversation-${n + 1}`;
    convUnitsRaw.push({
      id, number: n + 1, lesson: l.lesson, section: sectionOf(l.lesson), title: l.title, subtitle: l.subtitle,
      goal: l.goal.replace(/^By the end:\s*/, ""), learn: l.learn, church: l.church.map((c) => c.replace(/^In church\.\s*/, "")),
      letters: l.letters, item_ids: ids, url: l.url, source_id: raw.source_id, review_status: statusOf(id),
    });
    for (const t of [...l.learn, ...l.church, ...l.letters.map((x) => x.shape)]) {
      // Coptic inside the notes is copied as written; check its letters too
      const cop = t.match(/[Ⲁ-⳿Ϣ-ϯ][Ⲁ-⳿Ϣ-ϯ̀-ͯ︠-︯]*/g) ?? [];
      for (const w of cop) if (validateCoptic(w).length) convFlags.push({ item_id: id, field: "notes", reason: `Note word "${w}" has characters outside Bohairic Coptic.` });
    }
  }
  const byId = new Map(convItems.map((c) => [c.id, c]));
  const replies = read<{ pairs: { prompt: string; prompt_en: string; reply: string; reply_en: string; why: string; review_status: ReviewStatus }[] }>("content/conversation/replies.json").pairs;
  for (const p of replies) {
    const ref = (r: string) => { const [lesson, k] = r.split(":"); return `conv:${lesson}:${k}`; };
    const pr = byId.get(ref(p.prompt));
    const re = byId.get(ref(p.reply));
    // the pair names the English it expects, so a changed source page cannot silently pair other lines
    if (!pr || !re || pr.en !== p.prompt_en.normalize("NFC") || re.en !== p.reply_en.normalize("NFC")) {
      throw new Error(`replies.json: ${p.prompt} -> ${p.reply} no longer matches the source`);
    }
    const id = `reply:${pr.id}>${re.id}`;
    convReplies.push({ id, prompt_id: pr.id, reply_id: re.id, why: p.why, review_status: statusOf(id, p.review_status) });
  }
}
function conversationFor(mode: "learner" | "preview"): ConversationTrack {
  const keep = (x: Status) => (mode === "learner" ? x === "approved" : x !== "rejected");
  const items = convItems.filter((c) => keep(c.review_status)) as ConvItem[];
  const ok = new Set(items.map((c) => c.id));
  const units = convUnitsRaw
    .filter((u) => keep(u.review_status))
    .map((u) => ({ ...u, item_ids: u.item_ids.filter((id) => ok.has(id)) }))
    .filter((u) => u.item_ids.length > 0) as ConvUnit[];
  const replies = convReplies.filter((r) => keep(r.review_status) && ok.has(r.prompt_id) && ok.has(r.reply_id)) as ConvReply[];
  return { credit: CONV_CREDIT, units, items, replies };
}

// ---------- needs-review ----------
const needs = [
  ...letters.filter((l) => !l.sound).map((l) => ({ item_id: l.id, field: "sound", reason: "Greco-Bohairic sound value: no open source; pronunciation reviewer to supply (DECISIONS D-19)." })),
  { item_id: "foundations-4", field: "explanation", reason: "TODO-SOURCE: how the jinkim changes syllables, from the pronunciation reviewer." },
  ...units.tracks.filter((t) => t.note.startsWith("TODO-SOURCE")).map((t) => ({ item_id: `track:${t.id}`, field: "content", reason: t.note })),
  { item_id: "pronunciation:rules", field: "rules", reason: "No approved Greco-Bohairic rules yet (BRIEF 5.1)." },
  { item_id: "transliteration:scheme", field: "scheme", reason: "TODO-SOURCE: no sourced Latin transliteration scheme; blocks exercise type 7 and transliteration search (DECISIONS D-27)." },
  { item_id: "liturgy:tag", field: "appears_in_liturgy", reason: "TODO-SOURCE: needs the reviewed liturgy text (BRIEF 3.7)." },
  ...words.filter((w) => w.kind === "vocab" && w.gap_sentence_ids.length === 0).map((w) => ({ item_id: w.id, field: "gap_sentence", reason: "No short sentence with this word standing alone; no fill-the-gap exercise." })),
  ...droppedForms,
  ...(clips.length === 0 ? [{ item_id: "audio:all", field: "audio", reason: "No recordings yet (DECISIONS D-14)." }] : []),
  ...speakers.filter((sp) => !consented(sp)).map((sp) => ({ item_id: `speaker:${sp.id}`, field: "consent", reason: "Consent, licence and credit name needed before any of this speaker's clips can reach learners (BRIEF 5.3)." })),
  ...clips.filter((c) => c.review_status !== "approved").map((c) => ({ item_id: c.id, field: "audio", reason: `Recording of ${c.target_id} needs review.` })),
  ...hymnFlags,
  ...convFlags,
  ...(convItems.length ? [{ item_id: "conversation:readings", field: "read", reason: "The readings in English letters come from tasbeha.org and wait for the pronunciation reviewer (DECISIONS D-48)." }] : []),
  ...(liturgyRaw.edition_status === "awaiting" ? [{ item_id: "liturgy:edition", field: "text", reason: "TODO-SOURCE: the Liturgy track waits for Gabriel's reviewed edition (BRIEF 3.7); import with npm run liturgy:import." }] : []),
];
fs.writeFileSync(path.join(root, "content/needs-review.json"), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), items: needs }, null, 1));

// ---------- bundles ----------
const sources = read<{ sources: Bundle["sources"] }>("content/sources.json").sources;
type Approved<T> = Omit<T, "review_status"> & { review_status: ReviewStatus };
const approved = <T extends { review_status: Status }>(xs: T[]) => xs.filter((x) => x.review_status === "approved") as Approved<T>[];
const notRejected = <T extends { review_status: Status }>(xs: T[]) => xs.filter((x) => x.review_status !== "rejected") as Approved<T>[];

function bundle(mode: "learner" | "preview"): Bundle {
  const pick = mode === "learner" ? approved : notRejected;
  const sents = pick(sentences);
  const sentIds = new Set(sents.map((s) => s.id));
  const ws = pick(words).map((w) => ({ ...w, gap_sentence_ids: w.gap_sentence_ids.filter((id) => sentIds.has(id)) }));
  const mws = pick(markWords).filter((m) => sentIds.has(m.sentence_id));
  const allowed = new Set([...ws.map((w) => w.id), ...mws.map((m) => m.id)]);
  const us = units.units
    .map((u) => ({ ...u, items: u.items.filter((i) => allowed.has(i)), review_status: statusOf(u.id, u.review_status) }))
    .filter((u) => (mode === "preview" ? u.review_status !== "rejected" : u.review_status === "approved")) as UnitItem[];
  return {
    mode, generated: new Date().toISOString(), sources,
    letters: pick(letters), words: ws, markWords: mws, sentences: sents,
    buildSentenceIds: buildPool.map((s) => s.id).filter((id) => sentIds.has(id)),
    audio: audioFor(mode).clips,
    speakers: audioFor(mode).speakers,
    liturgy: liturgyFor(mode),
    conversation: conversationFor(mode),
    units: us,
    tracks: mode === "preview" ? units.tracks : units.tracks.map((t) => ({ ...t, note: "" })),
  };
}
function dictionary(mode: "learner" | "preview", b: Bundle): DictEntry[] {
  const sentIds = new Set(b.sentences.map((s) => s.id));
  return (mode === "learner" ? approved(dict) : notRejected(dict)).map((e) => ({ ...e, example_ids: e.example_ids.filter((id) => sentIds.has(id)) }));
}
const outDir = path.join(root, "public/content");
fs.mkdirSync(outDir, { recursive: true });
const write = (name: string, data: unknown) => fs.writeFileSync(path.join(outDir, name), JSON.stringify(data));
// clips that may be shown go to public/audio; nothing else (learner build: approved, consented only)
const audioOut = path.join(root, "public/audio");
fs.rmSync(audioOut, { recursive: true, force: true });
fs.mkdirSync(audioOut, { recursive: true });
const shipAudio = audioFor(process.env.TIASPI_PREVIEW === "0" ? "learner" : "preview").clips;
for (const c of shipAudio) for (const src of c.sources) fs.copyFileSync(path.join(root, "content/audio/files", path.basename(src.src)), path.join(audioOut, path.basename(src.src)));
// hymns: an index per mode plus one file per hymn (fetched when opened)
const hymnDir = path.join(outDir, "hymns");
fs.rmSync(hymnDir, { recursive: true, force: true });
fs.mkdirSync(hymnDir, { recursive: true });
const shipHymns = hymnsFor(process.env.TIASPI_PREVIEW === "0" ? "learner" : "preview");
for (const h of shipHymns) fs.writeFileSync(path.join(hymnDir, `${h.id.replace(/\W/g, "_")}.json`), JSON.stringify(h));
const summary = (xs: Hymn[]): HymnSummary[] => xs.map(({ lines: _l, ...rest }) => (void _l, rest));
write("hymns-learner.json", summary(hymnsFor("learner")));
if (process.env.TIASPI_PREVIEW !== "0") write("hymns-preview.json", summary(hymnsFor("preview")));
else fs.rmSync(path.join(outDir, "hymns-preview.json"), { force: true });
const learner = bundle("learner");
write("learner.json", learner);
write("dictionary-learner.json", dictionary("learner", learner));
const preview = process.env.TIASPI_PREVIEW !== "0";
if (preview) {
  const pv = bundle("preview");
  write("preview.json", pv);
  write("dictionary-preview.json", dictionary("preview", pv));
  write("studio.json", { speakers }); // recording studio: every speaker, consent shown (preview builds only)
} else {
  for (const f of ["preview.json", "dictionary-preview.json", "studio.json"]) fs.rmSync(path.join(outDir, f), { force: true });
}
console.log(
  `letters ${letters.length}, words ${words.length} (vocab ${vocabUnit?.items.length ?? 0}), marked words ${markWords.length}, ` +
    `sentences ${sentences.length}, dictionary ${dict.length} (${dict.filter((e) => e.example_ids.length).length} with examples); ` +
    `approved items in learner bundle: ${learner.letters.length + learner.words.length + learner.markWords.length + learner.sentences.length}; ` +
    `hymns ${hymns.length} (${hymns.filter(hymnShowable).length} valid, ${hymnFlags.length} flagged); clips ${clips.length} (${learner.audio.length} for learners); liturgy ${liturgyRaw.edition_status}; conversation ${convUnitsRaw.length} units, ${convItems.length} items, ${convReplies.length} replies (${convFlags.length} flagged); reviews applied: ${decisions.size} from ${reviewFiles.length} file(s); preview bundle: ${preview ? "yes" : "no"}`,
);
