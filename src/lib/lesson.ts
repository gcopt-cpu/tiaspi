/**
 * Builds lessons (BRIEF.md 6, 7, 8). Pure functions; the only randomness is a seed from the lesson id.
 * Every exercise is generated from bundle content: letters (Unicode data or reviewer), words and sentences
 * (Coptic Scriptorium), meanings (Coptic Dictionary Online). Distractors follow fixed rules, never chance.
 */
import type { AudioClip, Bundle, ConvItem, ConvUnit, DictEntry, LetterItem, LiturgyLine, LiturgyUnit, MarkWord, SentenceItem, UnitItem, WordItem } from "./content-types";
import { graphemes, searchKey } from "./coptic";

export const LETTERS_PER_LESSON = 4;
export const ITEMS_PER_LESSON = 6;

interface Base { id: string; itemId: string }
export type Exercise = Base &
  (
    | { kind: "intro"; letter: LetterItem; word: WordItem | null }
    | { kind: "letter-name"; letter: LetterItem; options: string[]; answer: string }
    | { kind: "name-letter"; letter: LetterItem; options: string[]; answer: string }
    | { kind: "case-pair"; letter: LetterItem; options: string[]; answer: string }
    | { kind: "spot-letter"; letter: LetterItem; word: WordItem; answer: number[] }
    | { kind: "type-letter"; letter: LetterItem; answer: string }
    | { kind: "word-intro"; word: WordItem; sentence: SentenceItem | null }
    | { kind: "word-meaning"; word: WordItem; options: string[]; answer: string }
    | { kind: "meaning-word"; word: WordItem; options: string[]; answer: string }
    | { kind: "match-pairs"; pairs: { itemId: string; coptic: string; english: string }[]; answer: string }
    | { kind: "fill-gap"; word: WordItem; sentence: SentenceItem; gap: number; options: string[]; answer: string }
    | { kind: "build-sentence"; sentence: SentenceItem; bank: string[]; answer: string }
    | { kind: "mark-intro"; mark: MarkWord; sentence: SentenceItem | null }
    | { kind: "spot-mark"; mark: MarkWord; graphemes: string[]; answer: number[] }
    | { kind: "listen-pick"; clip: AudioClip; word: WordItem; options: string[]; answer: string }
    | { kind: "dict-meaning"; entry: DictEntry; options: string[]; answer: string }
    | { kind: "read-aloud"; clip: AudioClip; text: string }
    | { kind: "follow-along"; clip: AudioClip; groups: string[]; translation: string }
    | { kind: "line-intro"; line: LiturgyLine; clip: AudioClip | null }
    | { kind: "line-meaning"; line: LiturgyLine; options: string[]; answer: string }
    | { kind: "conv-tip"; unit: ConvUnit }
    | { kind: "conv-intro"; item: ConvItem }
    | { kind: "conv-meaning"; item: ConvItem; options: string[]; answer: string }
    | { kind: "conv-pick"; item: ConvItem; options: string[]; answer: string }
    | { kind: "conv-build"; item: ConvItem; bank: string[]; answer: string }
    | { kind: "conv-reply"; prompt: ConvItem; reply: ConvItem; why: string; options: string[]; answer: string }
    | { kind: "conv-type"; item: ConvItem; answer: string }
    | { kind: "conv-translate"; item: ConvItem; bank: string[]; answer: string }
  );
export type ExerciseKind = Exercise["kind"];
/** Shown with Continue and never graded: introductions, and speaking, which Tiaspi does not score (BRIEF 5.4). */
export const INTRO_KINDS: ReadonlySet<ExerciseKind> = new Set(["intro", "word-intro", "mark-intro", "read-aloud", "follow-along", "line-intro", "conv-tip", "conv-intro"]);

/** The normal-speed Greco-Bohairic clip for an item, preferring processed clips over local studio takes. */
export function clipOf(bundle: Bundle, targetId: string, timed = false): AudioClip | null {
  const xs = bundle.audio.filter((c) => c.target_id === targetId && c.speed === "normal" && c.system === "greco_bohairic" && (!timed || (c.timing?.starts.length ?? 0) > 0));
  return xs.find((c) => !c.local) ?? xs[xs.length - 1] ?? null;
}

export interface LessonPlan {
  unitId: string;
  index: number;
  count: number;
  /** item ids introduced in this lesson */
  newItems: string[];
  exercises: Exercise[];
  /** short Coptic summary of what was practised, for the end screen */
  summary: string[];
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
export function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}
const uniqBy = <T>(xs: T[], key: (x: T) => string) => {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
};

/**
 * Letter distractors: the letters closest to the target in alphabet order among letters already met
 * (DECISIONS D-22). A reviewer can replace this with look-alike groups.
 */
export function distractors(target: LetterItem, pool: LetterItem[], n = 3): LetterItem[] {
  return pool
    .filter((l) => l.id !== target.id)
    .sort((a, b) => Math.abs(a.order - target.order) - Math.abs(b.order - target.order) || a.order - b.order)
    .slice(0, n);
}

/** Word distractors: other words from the same unit, nearest in corpus frequency (BRIEF 7: "words from the same unit"). */
export function wordDistractors(target: WordItem, pool: WordItem[], n = 3, key: (w: WordItem) => string | null = (w) => w.text): WordItem[] {
  const tk = key(target);
  return uniqBy(
    pool.filter((w) => w.id !== target.id && key(w) && key(w) !== tk),
    (w) => key(w)!,
  )
    .sort((a, b) => Math.abs(a.per_10k - target.per_10k) - Math.abs(b.per_10k - target.per_10k) || (a.id < b.id ? -1 : 1))
    .slice(0, n);
}

export function lessonCount(unit: UnitItem): number {
  const n = unit.kind === "letters" ? unit.letters.length : unit.items.length;
  const per = unit.kind === "letters" ? LETTERS_PER_LESSON : ITEMS_PER_LESSON;
  return n === 0 ? 0 : Math.ceil(n / per);
}

export function buildLesson(bundle: Bundle, unitId: string, index: number, dueIds: string[] = []): LessonPlan | null {
  const unit = bundle.units.find((u) => u.id === unitId);
  if (!unit) return null;
  const count = lessonCount(unit);
  if (count === 0) return null;
  const i = Math.min(Math.max(index, 0), count - 1);
  const r = rng(hash(`${unitId}:${i}`));
  if (unit.kind === "letters") return letterLesson(bundle, unit, i, count, dueIds, r);
  if (unit.kind === "words") return wordLesson(bundle, unit, i, count, dueIds, r);
  return markLesson(bundle, unit, i, count, dueIds, r);
}

function letterLesson(bundle: Bundle, unit: UnitItem, i: number, count: number, dueIds: string[], r: () => number): LessonPlan | null {
  const byId = new Map(bundle.letters.map((l) => [l.id, l]));
  const unitLetters = unit.letters.map((id) => byId.get(id)).filter((l): l is LetterItem => !!l);
  if (unitLetters.length === 0) return null;
  const newLetters = unitLetters.slice(i * LETTERS_PER_LESSON, (i + 1) * LETTERS_PER_LESSON);
  const earlier = bundle.units.filter((u) => u.number < unit.number).flatMap((u) => u.letters);
  const pool = [...earlier.map((id) => byId.get(id)).filter((l): l is LetterItem => !!l), ...unitLetters];
  const review = dueIds.map((id) => byId.get(id)).filter((l): l is LetterItem => !!l && !newLetters.includes(l)).slice(0, 4);
  const wordFor = (l: LetterItem) => bundle.words.find((w) => w.kind === "letter-word" && [...w.text].includes(l.small)) ?? null;

  const intro: Exercise[] = newLetters.map((l) => ({ kind: "intro", id: `intro:${l.id}`, itemId: l.id, letter: l, word: wordFor(l) }));
  const practice: Exercise[] = [];
  for (const l of newLetters) {
    const d = distractors(l, pool);
    practice.push({ kind: "letter-name", id: `ln:${l.id}`, itemId: l.id, letter: l, answer: l.name, options: shuffle([l, ...d], r).map((x) => x.name) });
    practice.push({ kind: "case-pair", id: `cp:${l.id}`, itemId: l.id, letter: l, answer: l.small, options: shuffle([l, ...d], r).map((x) => x.small) });
    practice.push({ kind: "name-letter", id: `nl:${l.id}`, itemId: l.id, letter: l, answer: l.small, options: shuffle([l, ...d], r).map((x) => x.small) });
    const w = wordFor(l);
    if (w) practice.push({ kind: "spot-letter", id: `sp:${l.id}:${w.id}`, itemId: l.id, letter: l, word: w, answer: [...w.text].flatMap((c, k) => (c === l.small ? [k] : [])) });
  }
  for (const l of review) {
    practice.push({ kind: "type-letter", id: `tl:${l.id}`, itemId: l.id, letter: l, answer: l.small });
    const d = distractors(l, pool);
    practice.push({ kind: "letter-name", id: `rln:${l.id}`, itemId: l.id, letter: l, answer: l.name, options: shuffle([l, ...d], r).map((x) => x.name) });
  }
  if (newLetters[0]) practice.push({ kind: "type-letter", id: `tl:${newLetters[0].id}`, itemId: newLetters[0].id, letter: newLetters[0], answer: newLetters[0].small });
  return { unitId: unit.id, index: i, count, newItems: newLetters.map((l) => l.id), exercises: [...intro, ...shuffle(practice, r)], summary: newLetters.map((l) => l.small) };
}

function wordLesson(bundle: Bundle, unit: UnitItem, i: number, count: number, dueIds: string[], r: () => number): LessonPlan | null {
  const byId = new Map(bundle.words.map((w) => [w.id, w]));
  const sentById = new Map(bundle.sentences.map((s) => [s.id, s]));
  const unitWords = unit.items.map((id) => byId.get(id)).filter((w): w is WordItem => !!w && !!w.gloss_short);
  const fresh = unitWords.slice(i * ITEMS_PER_LESSON, (i + 1) * ITEMS_PER_LESSON);
  if (fresh.length === 0) return null;
  const met = unitWords.slice(0, (i + 1) * ITEMS_PER_LESSON);
  const pool = unitWords;
  const review = dueIds.map((id) => byId.get(id)).filter((w): w is WordItem => !!w && met.includes(w) && !fresh.includes(w)).slice(0, 4);

  const intro: Exercise[] = fresh.map((w) => ({
    kind: "word-intro", id: `wi:${w.id}`, itemId: w.id, word: w,
    sentence: w.gap_sentence_ids.map((id) => sentById.get(id)).find((s): s is SentenceItem => !!s) ?? null,
  }));
  const practice: Exercise[] = [];
  for (const w of [...fresh, ...review]) {
    const dm = wordDistractors(w, pool, 3, (x) => x.gloss_short);
    practice.push({ kind: "word-meaning", id: `wm:${w.id}`, itemId: w.id, word: w, answer: w.gloss_short!, options: shuffle([w, ...dm], r).map((x) => x.gloss_short!) });
  }
  for (const w of fresh) {
    const dw = wordDistractors(w, pool);
    practice.push({ kind: "meaning-word", id: `mw:${w.id}`, itemId: w.id, word: w, answer: w.text, options: shuffle([w, ...dw], r).map((x) => x.text) });
    const s = w.gap_sentence_ids.map((id) => sentById.get(id)).find((x): x is SentenceItem => !!x);
    if (s) {
      const gap = s.groups.indexOf(w.text);
      const others = wordDistractors(w, pool).filter((x) => !s.groups.includes(x.text));
      if (gap >= 0 && others.length >= 2)
        practice.push({ kind: "fill-gap", id: `fg:${w.id}:${s.id}`, itemId: w.id, word: w, sentence: s, gap, answer: w.text, options: shuffle([w, ...others], r).map((x) => x.text) });
    }
    const clip = clipOf(bundle, w.id);
    if (clip) practice.push({ kind: "listen-pick", id: `lp:${w.id}`, itemId: w.id, word: w, clip, answer: w.text, options: shuffle([w, ...dw], r).map((x) => x.text) });
  }
  const speaking: Exercise[] = [];
  for (const w of fresh) {
    const clip = clipOf(bundle, w.id);
    if (clip) speaking.push({ kind: "read-aloud", id: `ra:${w.id}`, itemId: w.id, clip, text: w.text });
    const s = w.gap_sentence_ids.map((id) => sentById.get(id)).find((x): x is SentenceItem => !!x && !!clipOf(bundle, x.id, true));
    if (s) speaking.push({ kind: "follow-along", id: `fa:${s.id}`, itemId: s.id, clip: clipOf(bundle, s.id, true)!, groups: s.groups, translation: s.translation_en });
  }
  const pairWords = uniqBy(fresh.length >= 4 ? fresh.slice(0, 4) : [...fresh, ...met.filter((m) => !fresh.includes(m))].slice(0, 4), (w) => w.gloss_short!);
  if (pairWords.length >= 3) {
    practice.push({
      kind: "match-pairs", id: `mp:${unit.id}:${i}`, itemId: pairWords[0].id, answer: "all",
      pairs: pairWords.map((w) => ({ itemId: w.id, coptic: w.text, english: w.gloss_short! })),
    });
  }
  const builds = bundle.buildSentenceIds.map((id) => sentById.get(id)).filter((s): s is SentenceItem => !!s && new Set(s.groups).size === s.groups.length);
  if (builds.length) {
    const s = builds[(hash(unit.id) + i) % builds.length];
    practice.push({ kind: "build-sentence", id: `bs:${s.id}`, itemId: s.id, sentence: s, bank: shuffle(s.groups, r), answer: s.groups.join(" ") });
  }
  return { unitId: unit.id, index: i, count, newItems: fresh.map((w) => w.id), exercises: [...intro, ...shuffle(practice, r), ...speaking], summary: fresh.map((w) => w.text) };
}

function markLesson(bundle: Bundle, unit: UnitItem, i: number, count: number, dueIds: string[], r: () => number): LessonPlan | null {
  const byId = new Map(bundle.markWords.map((m) => [m.id, m]));
  const sentById = new Map(bundle.sentences.map((s) => [s.id, s]));
  const items = unit.items.map((id) => byId.get(id)).filter((m): m is MarkWord => !!m);
  const fresh = items.slice(i * ITEMS_PER_LESSON, (i + 1) * ITEMS_PER_LESSON);
  if (fresh.length === 0) return null;
  const review = dueIds.map((id) => byId.get(id)).filter((m): m is MarkWord => !!m && !fresh.includes(m)).slice(0, 3);
  // one introduction per kind of mark met in this lesson, then every word is a "spot the mark" exercise
  const intro: Exercise[] = uniqBy(fresh, (m) => m.mark).map((m) => ({ kind: "mark-intro", id: `mi:${m.id}`, itemId: m.id, mark: m, sentence: sentById.get(m.sentence_id) ?? null }));
  const practice: Exercise[] = [...fresh, ...review].map((m) => ({ kind: "spot-mark", id: `sm:${m.id}`, itemId: m.id, mark: m, graphemes: graphemes(m.text), answer: m.mark_indices }));
  const speaking: Exercise[] = fresh.flatMap((m) => {
    const clip = clipOf(bundle, m.id);
    return clip ? [{ kind: "read-aloud" as const, id: `ra:${m.id}`, itemId: m.id, clip, text: m.text }] : [];
  });
  return { unitId: unit.id, index: i, count, newItems: fresh.map((m) => m.id), exercises: [...intro, ...shuffle(practice, r), ...speaking], summary: fresh.map((m) => m.text) };
}

/**
 * A practice session from due cards across all units, plus dictionary words the learner saved
 * (BRIEF.md 8 and 9). Returns null when nothing is due.
 */
// ---------- liturgy (BRIEF 9: congregation responses, most said first) ----------
export const LINES_PER_LESSON = 3;
export function liturgyLessonCount(unit: LiturgyUnit): number {
  return Math.ceil(unit.line_ids.length / LINES_PER_LESSON);
}
export function buildLiturgyLesson(bundle: Bundle, unitId: string, index: number): LessonPlan | null {
  const unit = bundle.liturgy.units.find((u) => u.id === unitId);
  if (!unit) return null;
  const count = liturgyLessonCount(unit);
  if (count === 0) return null;
  const i = Math.min(Math.max(index, 0), count - 1);
  const r = rng(hash(`${unitId}:${i}`));
  const byId = new Map(bundle.liturgy.lines.map((l) => [l.id, l]));
  const fresh = unit.line_ids.slice(i * LINES_PER_LESSON, (i + 1) * LINES_PER_LESSON).map((id) => byId.get(id)).filter((l): l is LiturgyLine => !!l);
  const others = bundle.liturgy.lines.filter((l) => l.speaker === "congregation");
  const intro: Exercise[] = fresh.map((l) => ({ kind: "line-intro", id: `li:${l.id}`, itemId: l.id, line: l, clip: clipOf(bundle, l.id) }));
  const practice: Exercise[] = [];
  for (const l of fresh) {
    const d = uniqBy(others.filter((o) => o.id !== l.id && o.meaning_en !== l.meaning_en), (o) => o.meaning_en).slice(0, 3);
    if (d.length >= 2) practice.push({ kind: "line-meaning", id: `lm:${l.id}`, itemId: l.id, line: l, answer: l.meaning_en, options: shuffle([l, ...d], r).map((x) => x.meaning_en) });
  }
  const speaking: Exercise[] = fresh.flatMap((l) => {
    const clip = clipOf(bundle, l.id);
    return clip ? [{ kind: "read-aloud" as const, id: `ra:${l.id}`, itemId: l.id, clip, text: l.text }] : [];
  });
  return { unitId, index: i, count, newItems: fresh.map((l) => l.id), exercises: [...intro, ...shuffle(practice, r), ...speaking], summary: [] };
}

// ---------- conversation (DECISIONS D-47): words and phrases from tasbeha.org Learn Coptic ----------
export const CONV_PER_LESSON = 6;
export function convLessonCount(unit: ConvUnit): number {
  return Math.ceil(unit.item_ids.length / CONV_PER_LESSON);
}
/** Items per lesson in a unit: at most six, spread evenly so that no lesson is left with one or two items. */
export function convLessonSize(unit: ConvUnit): number {
  const n = convLessonCount(unit);
  return n === 0 ? 0 : Math.ceil(unit.item_ids.length / n);
}
export const CONV_REPLIES_PER_LESSON = 3;
/**
 * Distractors for a conversation item: other items with a different meaning and a different spelling,
 * nearest in course order (the same lesson first, then the lessons around it). No chance involved.
 */
export function convDistractors(target: ConvItem, pool: ConvItem[], n = 3, sameKind = true): ConvItem[] {
  const pos = new Map(pool.map((c, k) => [c.id, k]));
  const at = pos.get(target.id) ?? 0;
  return uniqBy(
    uniqBy(
      pool.filter((c) => c.id !== target.id && c.en !== target.en && c.text !== target.text && (!sameKind || c.kind === target.kind)),
      (c) => c.en,
    ),
    (c) => c.text,
  )
    .sort((a, b) => Math.abs(pos.get(a.id)! - at) - Math.abs(pos.get(b.id)! - at) || pos.get(a.id)! - pos.get(b.id)!)
    .slice(0, n);
}
const convMeaning = (c: ConvItem, pool: ConvItem[], r: () => number, prefix = ""): Exercise | null => {
  const d = convDistractors(c, pool);
  return d.length < 2 ? null : { kind: "conv-meaning", id: `${prefix}cm:${c.id}`, itemId: c.id, item: c, answer: c.en, options: shuffle([c, ...d], r).map((x) => x.en) };
};

/** English meaning without the source's notes in brackets, for translation tiles: "Thank you. (to a man)" gives "Thank you." */
export function plainMeaning(en: string): string {
  return en.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
}
const tileWords = (en: string) => plainMeaning(en).split(" ").map((w) => w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "")).filter(Boolean);
const tilesKey = (s: string) => tileWords(s).map((w) => w.toLowerCase()).join(" ");
/** Short enough to type on the on-screen keyboard: at most three words and fourteen letters. */
const typable = (c: ConvItem) => c.text.split(" ").length <= 3 && graphemes(c.text.replace(/ /g, "")).length <= 14;
function convType(c: ConvItem, prefix = ""): Exercise {
  return { kind: "conv-type", id: `${prefix}ty:${c.id}`, itemId: c.id, item: c, answer: c.text };
}
/** Coptic to English with word tiles: the meaning's own words plus up to three words from nearby meanings. */
function convTranslate(c: ConvItem, all: ConvItem[], r: () => number, prefix = ""): Exercise | null {
  const words = tileWords(c.en);
  if (c.kind !== "phrase" || words.length < 2 || words.length > 8 || new Set(words.map((w) => w.toLowerCase())).size !== words.length) return null;
  const lower = new Set(words.map((w) => w.toLowerCase()));
  const extra = uniqBy(convDistractors(c, all, 8, false).flatMap((x) => tileWords(x.en)).filter((w) => !lower.has(w.toLowerCase())).map((w) => ({ w })), (x) => x.w.toLowerCase()).slice(0, 3).map((x) => x.w);
  return { kind: "conv-translate", id: `${prefix}tr:${c.id}`, itemId: c.id, item: c, answer: words.join(" "), bank: shuffle([...words, ...extra], r) };
}

export function buildConversationLesson(bundle: Bundle, unitId: string, index: number, dueIds: string[] = []): LessonPlan | null {
  const conv = bundle.conversation;
  const unit = conv?.units.find((u) => u.id === unitId);
  if (!conv || !unit) return null;
  const count = convLessonCount(unit);
  if (count === 0) return null;
  const i = Math.min(Math.max(index, 0), count - 1);
  const r = rng(hash(`${unitId}:${i}`));
  const byId = new Map(conv.items.map((c) => [c.id, c]));
  const upTo = conv.units.filter((u) => u.number <= unit.number);
  const pool = upTo.flatMap((u) => u.item_ids).map((id) => byId.get(id)).filter((c): c is ConvItem => !!c);
  const all = conv.units.flatMap((u) => u.item_ids).map((id) => byId.get(id)).filter((c): c is ConvItem => !!c);
  const size = convLessonSize(unit);
  const fresh = unit.item_ids.slice(i * size, (i + 1) * size).map((id) => byId.get(id)).filter((c): c is ConvItem => !!c);
  const met = new Set([...upTo.filter((u) => u.number < unit.number).flatMap((u) => u.item_ids), ...unit.item_ids.slice(0, (i + 1) * size)]);
  const review = dueIds.filter((id) => met.has(id) && !fresh.some((f) => f.id === id)).map((id) => byId.get(id)).filter((c): c is ConvItem => !!c).slice(0, 4);

  const intro: Exercise[] = [
    ...(i === 0 ? [{ kind: "conv-tip" as const, id: `ct:${unit.id}`, itemId: unit.id, unit }] : []),
    ...fresh.map((c) => ({ kind: "conv-intro" as const, id: `ci:${c.id}`, itemId: c.id, item: c })),
  ];
  const practice: Exercise[] = [];
  for (const c of [...fresh, ...review]) {
    const e = convMeaning(c, pool.length >= 4 ? pool : all, r);
    if (e) practice.push(e);
  }
  for (const c of fresh) {
    const d = convDistractors(c, pool.length >= 4 ? pool : all);
    if (d.length >= 2) practice.push({ kind: "conv-pick", id: `cp:${c.id}`, itemId: c.id, item: c, answer: c.text, options: shuffle([c, ...d], r).map((x) => x.text) });
    const words = c.text.split(" ");
    if (c.kind === "phrase" && words.length >= 3 && new Set(words).size === words.length) {
      // the word bank holds the phrase's own words plus two words from nearby phrases that are not in it
      const extra = uniqBy(convDistractors(c, all, 6).flatMap((x) => x.text.split(" ")).filter((w) => !words.includes(w)).map((w) => ({ w })), (x) => x.w).slice(0, 2).map((x) => x.w);
      practice.push({ kind: "conv-build", id: `cb:${c.id}`, itemId: c.id, item: c, answer: c.text, bank: shuffle([...words, ...extra], r) });
    }
  }
  // Duolingo's two translation directions: write it in Coptic (two per lesson) and translate it into English
  for (const c of fresh.filter(typable).slice(-2)) practice.push(convType(c));
  for (const c of fresh) {
    const t = convTranslate(c, all, r);
    if (t) practice.push(t);
  }
  const freshIds = new Set(fresh.map((c) => c.id));
  const lessonReplies = conv.replies.filter((x) => (freshIds.has(x.prompt_id) || freshIds.has(x.reply_id)) && met.has(x.prompt_id) && met.has(x.reply_id));
  for (const rp of lessonReplies.slice(0, CONV_REPLIES_PER_LESSON)) {
    const prompt = byId.get(rp.prompt_id)!;
    const reply = byId.get(rp.reply_id)!;
    const good = new Set(conv.replies.filter((x) => x.prompt_id === prompt.id).map((x) => byId.get(x.reply_id)?.text));
    const fits = (c: ConvItem) => !good.has(c.text) && c.text !== prompt.text && c.en !== prompt.en;
    // wrong options are first the replies to other lines (each a real answer, just not to this one), then nearby phrases
    const otherReplies = uniqBy(conv.replies.map((x) => byId.get(x.reply_id)!).filter((c) => c && fits(c) && met.has(c.id)), (c) => c.text);
    const phrases = all.filter((c) => c.kind === "phrase" && fits(c));
    const d = uniqBy([...convDistractors(reply, [reply, ...otherReplies], 2), ...convDistractors(reply, [reply, ...phrases], 4)], (c) => c.text)
      .filter((c) => c.en !== reply.en)
      .slice(0, 2);
    if (d.length === 2) practice.push({ kind: "conv-reply", id: `cr:${rp.id}`, itemId: rp.id, prompt, reply, why: rp.why, answer: reply.text, options: shuffle([reply, ...d], r).map((x) => x.text) });
  }
  const pairItems = uniqBy(uniqBy(fresh, (c) => c.en), (c) => c.text).slice(0, 4);
  if (pairItems.length >= 3) {
    practice.push({ kind: "match-pairs", id: `mp:${unit.id}:${i}`, itemId: pairItems[0].id, answer: "all", pairs: pairItems.map((c) => ({ itemId: c.id, coptic: c.text, english: c.en })) });
  }
  const speaking: Exercise[] = fresh.flatMap((c) => {
    const clip = clipOf(bundle, c.id);
    return clip ? [{ kind: "read-aloud" as const, id: `ra:${c.id}`, itemId: c.id, clip, text: c.text }] : [];
  });
  return { unitId, index: i, count, newItems: fresh.map((c) => c.id), exercises: [...intro, ...shuffle(practice, r), ...speaking], summary: fresh.filter((c) => c.kind === "phrase").map((c) => c.text) };
}

// ---------- section review: a checkpoint at the end of each tasbeha.org unit ----------
export const REVIEW_ITEMS = 12;
export function convSections(bundle: Bundle): { id: string; title: string; units: ConvUnit[] }[] {
  const out: { id: string; title: string; units: ConvUnit[] }[] = [];
  for (const u of bundle.conversation?.units ?? []) {
    let s = out.find((x) => x.title === u.section);
    if (!s) out.push((s = { id: `conversation-review-${out.length + 1}`, title: u.section, units: [] }));
    s.units.push(u);
  }
  return out;
}
export function buildConversationReview(bundle: Bundle, reviewId: string, dueIds: string[] = []): LessonPlan | null {
  const conv = bundle.conversation;
  const sec = convSections(bundle).find((s) => s.id === reviewId);
  if (!conv || !sec) return null;
  const r = rng(hash(reviewId));
  const byId = new Map(conv.items.map((c) => [c.id, c]));
  const items = uniqBy(sec.units.flatMap((u) => u.item_ids).map((id) => byId.get(id)).filter((c): c is ConvItem => !!c), (c) => c.text);
  if (items.length === 0) return null;
  // due items first, then phrases spread evenly through the section, then words
  const due = items.filter((c) => dueIds.includes(c.id));
  const spread = (xs: ConvItem[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, k) => xs[Math.floor((k * xs.length) / n)]));
  const picked = uniqBy([...due, ...spread(items.filter((c) => c.kind === "phrase"), REVIEW_ITEMS / 2), ...spread(items.filter((c) => c.kind === "word"), REVIEW_ITEMS)], (c) => c.id).slice(0, REVIEW_ITEMS);
  const ex: Exercise[] = [];
  picked.forEach((c, k) => {
    const e = k % 3 === 0 && typable(c) ? convType(c, "rv-") : k % 3 === 1 ? convTranslate(c, items, r, "rv-") : null;
    if (e) return void ex.push(e);
    const m = convMeaning(c, items, r, "rv-");
    if (m) ex.push(m);
  });
  const ids = new Set(items.map((c) => c.id));
  for (const rp of conv.replies.filter((x) => ids.has(x.prompt_id) && ids.has(x.reply_id)).slice(0, 3)) {
    const prompt = byId.get(rp.prompt_id)!;
    const reply = byId.get(rp.reply_id)!;
    const good = new Set(conv.replies.filter((x) => x.prompt_id === prompt.id).map((x) => byId.get(x.reply_id)?.text));
    const d = convDistractors(reply, [reply, ...items.filter((c) => c.kind === "phrase" && !good.has(c.text) && c.text !== prompt.text && c.en !== prompt.en)], 2);
    if (d.length === 2) ex.push({ kind: "conv-reply", id: `rv-cr:${rp.id}`, itemId: rp.id, prompt, reply, why: rp.why, answer: reply.text, options: shuffle([reply, ...d], r).map((x) => x.text) });
  }
  return { unitId: reviewId, index: 0, count: 1, newItems: [], exercises: shuffle(ex, r), summary: [] };
}

export function buildPractice(bundle: Bundle, dueIds: string[], saved: DictEntry[], now = new Date()): LessonPlan | null {
  const r = rng(hash(`practice:${now.toISOString().slice(0, 10)}`));
  const letters = new Map(bundle.letters.map((l) => [l.id, l]));
  const words = new Map(bundle.words.map((w) => [w.id, w]));
  const marks = new Map(bundle.markWords.map((m) => [m.id, m]));
  const convById = new Map((bundle.conversation?.items ?? []).map((c) => [c.id, c]));
  const convAll = bundle.conversation?.units.flatMap((u) => u.item_ids).map((id) => convById.get(id)).filter((c): c is ConvItem => !!c) ?? [];
  const ex: Exercise[] = [];
  for (const id of dueIds.slice(0, 15)) {
    const l = letters.get(id);
    if (l) {
      const d = distractors(l, bundle.letters);
      ex.push({ kind: "letter-name", id: `p-ln:${id}`, itemId: id, letter: l, answer: l.name, options: shuffle([l, ...d], r).map((x) => x.name) });
      continue;
    }
    const w = words.get(id);
    if (w && w.gloss_short) {
      const pool = bundle.words.filter((x) => x.kind === w.kind);
      const dm = wordDistractors(w, pool, 3, (x) => x.gloss_short);
      if (dm.length === 3) ex.push({ kind: "word-meaning", id: `p-wm:${id}`, itemId: id, word: w, answer: w.gloss_short, options: shuffle([w, ...dm], r).map((x) => x.gloss_short!) });
      continue;
    }
    const c = convById.get(id);
    if (c) {
      const e = convMeaning(c, convAll, r, "p-");
      if (e) ex.push(e);
      continue;
    }
    const m = marks.get(id);
    if (m) ex.push({ kind: "spot-mark", id: `p-sm:${id}`, itemId: id, mark: m, graphemes: graphemes(m.text), answer: m.mark_indices });
  }
  const glossOf = (e: DictEntry) => e.gloss_en[0]?.replace(/\s*\(.*$/, "").trim() ?? "";
  for (const e of saved.slice(0, 10)) {
    const others = uniqBy(saved.filter((x) => x.id !== e.id && glossOf(x) && glossOf(x) !== glossOf(e)), glossOf).slice(0, 3);
    if (others.length < 3 || !glossOf(e)) continue;
    ex.push({ kind: "dict-meaning", id: `p-dm:${e.id}`, itemId: `dict:${e.tla_id}`, entry: e, answer: glossOf(e), options: shuffle([e, ...others], r).map(glossOf) });
  }
  if (ex.length === 0) return null;
  return { unitId: "practice", index: 0, count: 1, newItems: [], exercises: shuffle(ex, r), summary: [] };
}

export function checkAnswer(ex: Exercise, given: string | number[]): boolean {
  switch (ex.kind) {
    case "intro":
    case "word-intro":
    case "mark-intro":
    case "read-aloud":
    case "follow-along":
    case "line-intro":
    case "conv-tip":
    case "conv-intro":
      return true;
    case "spot-letter":
    case "spot-mark": {
      const g = [...(given as number[])].sort((a, b) => a - b);
      return g.length === ex.answer.length && g.every((v, k) => v === ex.answer[k]);
    }
    case "type-letter":
      return (given as string).normalize("NFC").trim().toLowerCase() === ex.answer;
    case "match-pairs":
      return given === "all";
    case "conv-type":
      // case, jinkim and overlines are not marked wrong here; feedback shows the exact spelling (DECISIONS D-52)
      return typeof given === "string" && searchKey(given) !== "" && searchKey(given) === searchKey(ex.answer);
    case "conv-translate":
      return typeof given === "string" && tilesKey(given) === tilesKey(ex.answer);
    default:
      return given === ex.answer;
  }
}
