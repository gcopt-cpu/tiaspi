/**
 * Tests use only strings copied from the source data (content/) or built from code points.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ALPHABET, JINKIM, OVERLINE, compareCoptic, graphemes, isBohairicLetter, normalize, searchKey, sortCoptic, stripMarks, validateCoptic } from ".";

const root = path.resolve(__dirname, "../../..");
const sentences: { id: string; text: string; has_jinkim: boolean; has_overline: boolean }[] = JSON.parse(
  fs.readFileSync(path.join(root, "content/corpus/sentences-bohairic.json"), "utf8"),
).sentences;
const lexicon: { tla_id: string; lemma: string; forms: { text: string }[] }[] = JSON.parse(
  fs.readFileSync(path.join(root, "content/lexicon/cdo-bohairic.json"), "utf8"),
).entries;

const withJinkim = sentences.filter((s) => s.has_jinkim);
const withOverline = sentences.filter((s) => s.has_overline);

describe("alphabet", () => {
  it("has 32 letters: 25 from the Coptic block, then 7 from the Greek and Coptic block", () => {
    expect(ALPHABET).toHaveLength(32);
    expect(ALPHABET.slice(0, 25).every((l) => l.block === "coptic")).toBe(true);
    expect(ALPHABET.slice(25).every((l) => l.block === "greek-and-coptic")).toBe(true);
    expect(ALPHABET[25].small.codePointAt(0)).toBe(0x3e3);
    expect(ALPHABET[31].small.codePointAt(0)).toBe(0x3ef);
  });
  it("lowercasing maps every capital to its small letter", () => {
    for (const l of ALPHABET) expect(l.capital.toLowerCase()).toBe(l.small);
  });
});

describe("normalization", () => {
  it("source data is already NFC", () => {
    for (const s of sentences) expect(normalize(s.text)).toBe(s.text);
    for (const e of lexicon) for (const f of e.forms) expect(normalize(f.text)).toBe(f.text);
  });
  it("sample has sentences with jinkim and overlines to test against", () => {
    expect(withJinkim.length).toBeGreaterThan(100);
    expect(withOverline.length).toBeGreaterThan(5);
  });
  it("keeps jinkim as a separate U+0300 after its letter", () => {
    for (const s of withJinkim.slice(0, 200)) {
      const g = graphemes(s.text).filter((x) => x.includes(JINKIM));
      expect(g.length).toBeGreaterThan(0);
      for (const x of g) expect(isBohairicLetter([...x][0]) || [...x][0] === " ").toBe(true);
    }
  });
});

describe("search keys", () => {
  it("match with and without jinkim", () => {
    for (const s of withJinkim.slice(0, 300)) {
      const stripped = stripMarks(s.text);
      expect(stripped).not.toBe(s.text);
      expect(searchKey(s.text)).toBe(searchKey(stripped));
      expect(searchKey(s.text, { ignoreJinkim: false })).not.toBe(searchKey(stripped, { ignoreJinkim: false }));
    }
  });
  it("match with and without overlines", () => {
    for (const s of withOverline) {
      expect(searchKey(s.text)).toBe(searchKey(stripMarks(s.text)));
      expect(searchKey(s.text, { ignoreOverlines: false }).includes(OVERLINE) || s.text.includes("︦") || s.text.includes("︤") || s.text.includes("̄")).toBe(true);
    }
  });
  it("are case-insensitive", () => {
    for (const e of lexicon.slice(0, 200)) expect(searchKey(e.lemma.toUpperCase())).toBe(searchKey(e.lemma));
  });
  it("drop editorial characters found in CDO forms", () => {
    const editorial = lexicon.flatMap((e) => e.forms.map((f) => f.text)).filter((t) => /[()\-⸗*]/.test(t));
    expect(editorial.length).toBeGreaterThan(10);
    for (const t of editorial) expect(searchKey(t)).not.toMatch(/[()\-⸗*]/);
  });
});

describe("collation", () => {
  it("puts the seven Greek-and-Coptic-block letters after the last Coptic-block letter", () => {
    const omega = ALPHABET[24].small; // U+2CB1
    for (const l of ALPHABET.slice(25)) {
      expect(compareCoptic(l.small, omega)).toBeGreaterThan(0);
      // plain code-point order would get this wrong
      expect(l.small < omega).toBe(true);
    }
  });
  it("sorts real lemmas so first letters follow alphabet order", () => {
    const sorted = sortCoptic(lexicon.slice(0, 600), (e) => e.lemma);
    const firstOrder = sorted.map((e) => ALPHABET.findIndex((l) => l.small === [...searchKey(e.lemma)][0]));
    for (let i = 1; i < firstOrder.length; i++) expect(firstOrder[i]).toBeGreaterThanOrEqual(firstOrder[i - 1]);
  });
  it("orders a marked string right after its unmarked twin", () => {
    const s = withJinkim[0].text;
    expect(compareCoptic(stripMarks(s), s)).toBeLessThan(0);
    expect(compareCoptic(s, s)).toBe(0);
  });
});

describe("validation", () => {
  it("accepts every Scriptorium candidate sentence", () => {
    const bad = sentences.filter((s) => validateCoptic(s.text).length > 0);
    expect(bad.map((b) => [b.id, validateCoptic(b.text)[0].message])).toEqual([]);
  });
  it("rejects Latin letters (legacy font text)", () => {
    expect(validateCoptic("abc").map((i) => i.code)).toContain("latin-letters");
  });
  it("rejects a mark with no base letter", () => {
    expect(validateCoptic(JINKIM + ALPHABET[0].small).map((i) => i.code)).toContain("orphan-mark");
  });
  it("rejects TODO-SOURCE markers", () => {
    expect(validateCoptic("TODO-SOURCE")[0].code).toBe("todo-source");
  });
  it("rejects non-NFC text", () => {
    // U+00E9 decomposed is a Latin case, but NFC check applies to any input
    expect(validateCoptic("é").map((i) => i.code)).toContain("not-nfc");
  });
});
