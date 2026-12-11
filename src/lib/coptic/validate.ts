import { ALLOWED_MARKS, isCopticLetter } from "./alphabet";

export type IssueCode =
  | "not-nfc"
  | "empty"
  | "latin-letters"
  | "disallowed-char"
  | "orphan-mark"
  | "todo-source";

export interface Issue {
  code: IssueCode;
  index: number;
  char?: string;
  message: string;
}

/** Punctuation and editorial characters seen in the sources (SOURCES.md). */
const ALLOWED_OTHER = new Set([" ", ".", ",", ":", ";", "·", "⸗", "(", ")", "-", "*", "[", "]", "+"]); // "+" ends a verse in hymn books (D-43)

/**
 * Validate a stored Coptic string (BRIEF.md 13, validate-content).
 * strict=true is for learner content: no editorial characters at all.
 */
export function validateCoptic(s: string, { strict = false } = {}): Issue[] {
  const issues: Issue[] = [];
  if (s.length === 0) return [{ code: "empty", index: 0, message: "empty string" }];
  if (s.includes("TODO-SOURCE")) return [{ code: "todo-source", index: s.indexOf("TODO-SOURCE"), message: "TODO-SOURCE marker" }];
  if (s.normalize("NFC") !== s) issues.push({ code: "not-nfc", index: 0, message: "text is not NFC" });
  const chars = [...s];
  chars.forEach((ch, i) => {
    if (isCopticLetter(ch)) return;
    if (ALLOWED_MARKS.has(ch)) {
      const prev = chars[i - 1];
      if (!prev || !(isCopticLetter(prev) || ALLOWED_MARKS.has(prev))) {
        issues.push({ code: "orphan-mark", index: i, char: ch, message: `mark U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")} without a base letter` });
      }
      return;
    }
    if (/[A-Za-z]/.test(ch)) {
      issues.push({ code: "latin-letters", index: i, char: ch, message: "Latin letter in Coptic text (legacy font encoding?)" });
      return;
    }
    if (!strict && ALLOWED_OTHER.has(ch)) return;
    if (strict && (ch === " " || ch === "." || ch === "," || ch === ":")) return;
    issues.push({ code: "disallowed-char", index: i, char: ch, message: `character U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")} not allowed` });
  });
  return issues;
}
