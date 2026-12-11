/**
 * The Bohairic alphabet as code points. Nothing here is typed Coptic text: every letter is built
 * from its code point. Order follows BRIEF.md 4.1 and DECISIONS.md D-04 (reviewer to confirm):
 * the 25 Coptic-block letters U+2C80..U+2CB1, then the 7 Greek-and-Coptic-block letters U+03E2..U+03EF.
 */
export interface AlphabetLetter {
  capital: string;
  small: string;
  /** 1-based position in the collation order */
  order: number;
  block: "coptic" | "greek-and-coptic";
}

function range(lo: number, hiExclusive: number, block: AlphabetLetter["block"]): Omit<AlphabetLetter, "order">[] {
  const out: Omit<AlphabetLetter, "order">[] = [];
  for (let cp = lo; cp < hiExclusive; cp += 2) {
    out.push({ capital: String.fromCodePoint(cp), small: String.fromCodePoint(cp + 1), block });
  }
  return out;
}

export const ALPHABET: readonly AlphabetLetter[] = [
  ...range(0x2c80, 0x2cb2, "coptic"),
  ...range(0x3e2, 0x3f0, "greek-and-coptic"),
].map((l, i) => ({ ...l, order: i + 1 }));

/** small letter -> order, capital letter -> order */
export const LETTER_ORDER: ReadonlyMap<string, number> = new Map(
  ALPHABET.flatMap((l) => [
    [l.small, l.order],
    [l.capital, l.order],
  ]),
);

export const JINKIM = "̀"; // COMBINING GRAVE ACCENT (DECISIONS.md D-01)
export const OVERLINE = "̅"; // COMBINING OVERLINE (D-02)
export const MACRON = "̄"; // COMBINING MACRON (appears in CDO forms)
export const MACRON_LEFT_HALF = "︤";
export const MACRON_RIGHT_HALF = "︥";
export const CONJOINING_MACRON = "︦";

export const ALLOWED_MARKS: ReadonlySet<string> = new Set([
  JINKIM,
  OVERLINE,
  MACRON,
  MACRON_LEFT_HALF,
  MACRON_RIGHT_HALF,
  CONJOINING_MACRON,
]);

export const OVERLINE_MARKS: ReadonlySet<string> = new Set([
  OVERLINE,
  MACRON,
  MACRON_LEFT_HALF,
  MACRON_RIGHT_HALF,
  CONJOINING_MACRON,
]);

/** True for any assigned letter in U+2C80..U+2CE4 or U+03E2..U+03EF. */
export function isCopticLetter(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (cp >= 0x2c80 && cp <= 0x2ce4) || (cp >= 0x3e2 && cp <= 0x3ef);
}

/** True for the 32 letters of the Bohairic alphabet (either case). */
export function isBohairicLetter(ch: string): boolean {
  return LETTER_ORDER.has(ch);
}
