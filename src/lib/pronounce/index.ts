/**
 * Rule-based pronunciation (BRIEF.md 5.1). The engine knows no Coptic itself: every rule and
 * exception comes from content/pronunciation/rules.json, written from reviewer-supplied, sourced data.
 * When any letter has no approved rule, the result is "pending" and the UI says so.
 */
import { JINKIM, graphemes, normalize, searchKey } from "../coptic";

export type PronunciationSystem = "greco_bohairic" | "old_bohairic";
export type ReviewStatus = "draft" | "in_review" | "approved";

export interface RuleContext {
  position?: "initial" | "medial" | "final";
  /** previous letter must be one of these (small letters) */
  prevIn?: string[];
  /** next letter must be one of these */
  nextIn?: string[];
  /** the same letter follows */
  doubled?: boolean;
  /** letter carries a jinkim */
  jinkim?: boolean;
}

export interface Rule {
  id: string;
  letter: string;
  when?: RuleContext;
  ipa: string;
  respelling_en: string;
  source_id: string;
  review_status: ReviewStatus;
}

export interface Exception {
  id: string;
  word: string;
  ipa: string;
  respelling_en: string;
  source_id: string;
  review_status: ReviewStatus;
}

export interface RuleSet {
  system: PronunciationSystem;
  rules: Rule[];
  exceptions: Exception[];
}

export type Pronunciation =
  | { status: "ok"; system: PronunciationSystem; ipa: string; respelling_en: string; method: "rule" | "override"; source_ids: string[] }
  | { status: "pending"; system: PronunciationSystem; missing: string[] };

function matches(rule: Rule, letters: string[], i: number, hasJinkim: boolean): boolean {
  const w = rule.when;
  if (!w) return true;
  const pos = i === 0 ? "initial" : i === letters.length - 1 ? "final" : "medial";
  if (w.position && w.position !== pos) return false;
  if (w.prevIn && !(i > 0 && w.prevIn.includes(letters[i - 1]))) return false;
  if (w.nextIn && !(i < letters.length - 1 && w.nextIn.includes(letters[i + 1]))) return false;
  if (w.doubled !== undefined && w.doubled !== (letters[i + 1] === letters[i])) return false;
  if (w.jinkim !== undefined && w.jinkim !== hasJinkim) return false;
  return true;
}

/** Rules are tried in file order; the first match wins, so specific rules go before general ones. */
export function pronounce(word: string, set: RuleSet, { allowDraft = false } = {}): Pronunciation {
  const usable = (s: ReviewStatus) => s === "approved" || (allowDraft && s !== undefined);
  const key = searchKey(word);
  const exc = set.exceptions.find((e) => usable(e.review_status) && searchKey(e.word) === key);
  if (exc) return { status: "ok", system: set.system, ipa: exc.ipa, respelling_en: exc.respelling_en, method: "override", source_ids: [exc.source_id] };

  const gs = graphemes(normalize(word).toLowerCase()).filter((g) => g.trim() !== "");
  const letters = gs.map((g) => [...g][0]);
  const rules = set.rules.filter((r) => usable(r.review_status));
  let ipa = "";
  let resp = "";
  const missing = new Set<string>();
  const sources = new Set<string>();
  letters.forEach((l, i) => {
    const r = rules.find((x) => x.letter === l && matches(x, letters, i, gs[i].includes(JINKIM)));
    if (!r) missing.add(l);
    else {
      ipa += r.ipa;
      resp += r.respelling_en;
      sources.add(r.source_id);
    }
  });
  if (missing.size > 0) return { status: "pending", system: set.system, missing: [...missing] };
  return { status: "ok", system: set.system, ipa, respelling_en: resp, method: "rule", source_ids: [...sources] };
}
