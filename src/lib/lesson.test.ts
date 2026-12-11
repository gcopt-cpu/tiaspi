import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildLesson, buildPractice, checkAnswer, distractors, lessonCount, wordDistractors, INTRO_KINDS } from "./lesson";
import type { Bundle, DictEntry } from "./content-types";

const bundle: Bundle = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../public/content/preview.json"), "utf8"));
const dict: DictEntry[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../public/content/dictionary-preview.json"), "utf8"));

function checkPlan(unitId: string, i: number) {
  const plan = buildLesson(bundle, unitId, i)!;
  expect(plan, `${unitId} lesson ${i}`).not.toBeNull();
  const introCount = plan.exercises.findIndex((e) => !INTRO_KINDS.has(e.kind));
  expect(introCount).toBeGreaterThan(0);
  expect(plan.exercises.slice(introCount).every((e) => !INTRO_KINDS.has(e.kind))).toBe(true);
  for (const e of plan.exercises) {
    if ("options" in e) {
      expect(e.options, e.id).toContain(e.answer);
      expect(new Set(e.options).size, e.id).toBe(e.options.length);
      expect(e.options.length, e.id).toBeGreaterThanOrEqual(3);
    }
    if (e.kind === "spot-letter" || e.kind === "spot-mark") {
      expect(e.answer.length).toBeGreaterThan(0);
      expect(checkAnswer(e, e.answer)).toBe(true);
    }
    if (e.kind === "build-sentence") {
      expect([...e.bank].sort()).toEqual([...e.sentence.groups].sort());
      expect(checkAnswer(e, e.sentence.groups.join(" "))).toBe(true);
    }
    if (e.kind === "fill-gap") expect(e.sentence.groups[e.gap]).toBe(e.answer);
  }
  return plan;
}

describe("lessons", () => {
  it("every lesson of every unit with content is well formed", () => {
    for (const u of bundle.units) for (let i = 0; i < lessonCount(u); i++) checkPlan(u.id, i);
  });
  it("is deterministic", () => {
    expect(buildLesson(bundle, "foundations-5", 1)).toEqual(buildLesson(bundle, "foundations-5", 1));
  });
  it("unit 5 uses meaning, match-pairs and build-sentence exercises", () => {
    const kinds = new Set(Array.from({ length: lessonCount(bundle.units[4]) }, (_, i) => buildLesson(bundle, "foundations-5", i)!.exercises.map((e) => e.kind)).flat());
    for (const k of ["word-intro", "word-meaning", "meaning-word", "match-pairs", "build-sentence"]) expect(kinds).toContain(k);
  });
  it("unit 4 teaches the jinkim and overlines with spot-the-mark", () => {
    const kinds = buildLesson(bundle, "foundations-4", 0)!.exercises.map((e) => e.kind);
    expect(kinds).toContain("mark-intro");
    expect(kinds).toContain("spot-mark");
  });
  it("letter distractors are neighbouring letters, never the target", () => {
    const l = bundle.letters[5];
    const d = distractors(l, bundle.letters.slice(0, 12));
    expect(d.map((x) => x.id)).not.toContain(l.id);
    expect(Math.max(...d.map((x) => Math.abs(x.order - l.order)))).toBeLessThanOrEqual(2);
  });
  it("word distractors come from the same unit and differ in meaning", () => {
    const unitWords = bundle.units[4].items.map((id) => bundle.words.find((w) => w.id === id)!);
    const d = wordDistractors(unitWords[0], unitWords, 3, (w) => w.gloss_short);
    expect(d).toHaveLength(3);
    for (const x of d) {
      expect(unitWords).toContain(x);
      expect(x.gloss_short).not.toBe(unitWords[0].gloss_short);
    }
  });
  it("adds due review items", () => {
    const u = bundle.units[0];
    const plan = buildLesson(bundle, u.id, 1, [u.letters[0]])!;
    expect(plan.exercises.some((e) => e.itemId === u.letters[0])).toBe(true);
  });
  it("practice mixes due cards and saved dictionary words", () => {
    const saved = dict.filter((e) => e.gloss_en.length).slice(0, 5);
    const p = buildPractice(bundle, [bundle.letters[0].id, bundle.units[4].items[0]], saved)!;
    const kinds = p.exercises.map((e) => e.kind);
    expect(kinds).toContain("letter-name");
    expect(kinds).toContain("word-meaning");
    expect(kinds).toContain("dict-meaning");
    expect(buildPractice(bundle, [], [])).toBeNull();
  });
});
