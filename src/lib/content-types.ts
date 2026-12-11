export type ReviewStatus = "draft" | "in_review" | "approved";

export interface SourceRecord {
  id: string;
  title: string;
  url: string;
  license: string;
  attribution: string;
  short_credit: string;
  checked_at: string;
}

export interface LetterItem {
  id: string;
  order: number;
  small: string;
  capital: string;
  block: string;
  origin: string;
  codepoint: string;
  unicode_name: string;
  name: string;
  name_source_id: string;
  sound: string | null;
  sound_source_id: string | null;
  source_id: string;
  review_status: ReviewStatus;
}

export interface WordItem {
  id: string;
  kind: "letter-word" | "vocab";
  text: string;
  per_10k: number;
  upos: string;
  dictionary_id: string | null;
  gloss_en: string | null;
  /** the dictionary meaning without its parenthetical notes, for answer buttons */
  gloss_short: string | null;
  /** sentences where the word stands as a whole written word (for fill-the-gap) */
  gap_sentence_ids: string[];
  source_id: string;
  review_status: ReviewStatus;
}

export interface MarkWord {
  id: string;
  text: string;
  mark: "jinkim" | "overline";
  /** indices into graphemes(text) that carry the mark */
  mark_indices: number[];
  count: number;
  sentence_id: string;
  source_id: string;
  review_status: ReviewStatus;
}

export interface SentenceItem {
  id: string;
  text: string;
  groups: string[];
  translation_en: string;
  credit: string;
  text_source: string;
  has_jinkim: boolean;
  source_id: string;
  review_status: ReviewStatus;
}

export type TargetKind = "letter" | "word" | "mark" | "sentence" | "liturgy" | "conversation";

/** A recorded speaker (BRIEF 5.3). Clips reach learners only when consent is "signed". */
export interface Speaker {
  id: string;
  /** name shown in credits, exactly as the speaker or family wants it */
  credit: string;
  role: string;
  consent: { status: "pending" | "signed" | "withdrawn"; document: string; date: string; scope: string };
  license: string;
  /** "studio": recorded for Tiaspi; "archive": cut from existing recordings */
  origin: "studio" | "archive";
}

/** Word-level start times for follow-along (BRIEF 5.3), reviewed separately from the clip. */
export interface ClipTiming {
  id: string;
  /** start time in seconds of each word group of the target text */
  starts: number[];
  review_status: ReviewStatus;
}

export interface AudioClip {
  id: string;
  target_id: string;
  target_kind: TargetKind;
  speaker_id: string;
  system: "greco_bohairic" | "old_bohairic";
  speed: "normal" | "slow";
  /** Opus first, AAC fallback (BRIEF 5.3); a local studio take has a single blob URL */
  sources: { src: string; type: string }[];
  duration: number;
  timing: ClipTiming | null;
  license: string;
  credit: string;
  source_id: string;
  review_status: ReviewStatus;
  /** a take stored in this browser by the recording studio, shown in reviewer preview only */
  local?: boolean;
}

/** One line of the Divine Liturgy from Gabriel's reviewed edition (BRIEF 3.7). */
export interface LiturgyLine {
  id: string;
  unit_id: string;
  order: number;
  speaker: "congregation" | "priest" | "deacon";
  text: string;
  groups: string[];
  meaning_en: string;
  section_en: string;
  times_said: number;
  source_id: string;
  review_status: ReviewStatus;
}

export interface LiturgyUnit {
  id: string;
  number: number;
  title: string;
  line_ids: string[];
  review_status: ReviewStatus;
}

export interface LiturgyTrack {
  /** "awaiting": no reviewed edition yet; only placeholder structure exists */
  edition_status: "awaiting" | "imported";
  edition_title: string;
  units: LiturgyUnit[];
  lines: LiturgyLine[];
}

export interface UnitItem {
  id: string;
  number: number;
  title: string;
  kind: "letters" | "marks" | "words";
  letters: string[];
  items: string[];
  review_status: ReviewStatus;
  note: string;
}

export interface Bundle {
  mode: "learner" | "preview";
  generated: string;
  sources: SourceRecord[];
  letters: LetterItem[];
  words: WordItem[];
  markWords: MarkWord[];
  sentences: SentenceItem[];
  buildSentenceIds: string[];
  audio: AudioClip[];
  speakers: Speaker[];
  liturgy: LiturgyTrack;
  conversation: ConversationTrack;
  units: UnitItem[];
  tracks: { id: string; title: string; note: string }[];
}

export interface DictEntry {
  id: string;
  tla_id: string;
  lemma: string;
  key: string;
  forms: string[];
  form_keys: string[];
  pos: string;
  gender: string;
  greek_origin: boolean;
  gloss_en: string[];
  crum: string[];
  url: string;
  example_ids: string[];
  source_id: string;
  review_status: ReviewStatus;
}

export interface ReviewDecision {
  item_id: string;
  decision: "approve" | "reject" | "edit";
  field?: string;
  value?: string;
  note?: string;
  at: string;
}

export interface ReviewFile {
  format: "tiaspi-review-v1";
  reviewer: string;
  exported_at: string;
  decisions: ReviewDecision[];
}

/** One line of a hymn from tasbeha.org (DECISIONS D-42), copied exactly. */
export interface HymnLine {
  para: number;
  coptic: string;
  groups: string[];
  /** tasbeha.org's own "English letters" spelling, not reviewed as a pronunciation (D-27) */
  translit: string;
  english: string;
}

export interface HymnSummary {
  id: string;
  url: string;
  title_en: string;
  title_cop: string;
  categories: string[];
  /** who added and last edited the text on tasbeha.org, as the page states it */
  provenance: string;
  line_count: number;
  /** share of words also found in the Bohairic dictionary or Scriptorium texts */
  coverage: number;
  flags: string[];
  source_id: string;
  review_status: ReviewStatus;
}

export interface Hymn extends HymnSummary {
  lines: HymnLine[];
}

/** A word or phrase from tasbeha.org's Learn Coptic course (DECISIONS D-47), copied exactly. */
export interface ConvItem {
  id: string;
  /** tasbeha.org lesson number, such as "2-7" */
  lesson: string;
  kind: "word" | "phrase";
  text: string;
  /** tasbeha.org's reading in English letters; waits for the pronunciation reviewer like every reading */
  read: string;
  en: string;
  /** tasbeha.org's own note, often naming the book the item was checked against */
  note: string;
  url: string;
  source_id: string;
  review_status: ReviewStatus;
}

/** A reply to a line, as tasbeha.org gives it (content/conversation/replies.json). */
export interface ConvReply {
  id: string;
  prompt_id: string;
  reply_id: string;
  why: string;
  review_status: ReviewStatus;
}

export interface ConvUnit {
  id: string;
  number: number;
  /** tasbeha.org lesson number */
  lesson: string;
  /** the tasbeha.org unit this lesson sits in, such as "Unit 2: How Coptic words work" */
  section: string;
  title: string;
  subtitle: string;
  goal: string;
  /** the lesson's "Learn" notes and "In church" notes, shown as tips */
  learn: string[];
  church: string[];
  letters: { shape: string; name: string; sound: string; when: string }[];
  item_ids: string[];
  url: string;
  source_id: string;
  review_status: ReviewStatus;
}

export interface ConversationTrack {
  credit: string;
  units: ConvUnit[];
  items: ConvItem[];
  replies: ConvReply[];
}
