import { ALLOWED_MARKS, JINKIM, OVERLINE_MARKS, isCopticLetter } from "./alphabet";

/** Canonical storage form (DECISIONS.md D-03). Coptic has no precomposed letters, so marks stay separate. */
export function normalize(s: string): string {
  return s.normalize("NFC");
}

export interface SearchKeyOptions {
  /** drop the jinkim (default true) */
  ignoreJinkim?: boolean;
  /** drop overlines and macrons (default true) */
  ignoreOverlines?: boolean;
}

/**
 * Key for tolerant search and comparison: lowercased, editorial characters removed,
 * marks dropped unless asked to keep them.
 */
export function searchKey(s: string, opts: SearchKeyOptions = {}): string {
  const { ignoreJinkim = true, ignoreOverlines = true } = opts;
  let out = "";
  for (const ch of normalize(s).normalize("NFD").toLowerCase()) {
    if (ch === JINKIM) {
      if (!ignoreJinkim) out += ch;
    } else if (OVERLINE_MARKS.has(ch)) {
      if (!ignoreOverlines) out += ch;
    } else if (isCopticLetter(ch)) {
      out += ch;
    } else if (/\s/.test(ch)) {
      if (out && !out.endsWith(" ")) out += " ";
    }
    // anything else (hyphens, brackets, U+2E17, punctuation) is editorial and dropped
  }
  return out.trim().normalize("NFC");
}

/** Remove every combining mark we allow, keeping letters and everything else. */
export function stripMarks(s: string): string {
  return [...normalize(s).normalize("NFD")].filter((ch) => !ALLOWED_MARKS.has(ch)).join("").normalize("NFC");
}

/** Split text into graphemes: a base character plus the marks that follow it. */
export function graphemes(s: string): string[] {
  const out: string[] = [];
  for (const ch of normalize(s)) {
    if (ALLOWED_MARKS.has(ch) && out.length > 0) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}
