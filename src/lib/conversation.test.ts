import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildConversationLesson, buildConversationReview, buildPractice, checkAnswer, convDistractors, convLessonCount, convSections, plainMeaning, INTRO_KINDS } from "./lesson";
import type { Bundle } from "./content-types";

const bundle: Bundle = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../public/content/preview.json"), "utf8"));
const raw = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../content/conversation/tasbeha-learn-raw.json"), "utf8")) as {
  lessons: { lesson: string; words: { cop: string; en: string }[]; phrases: { cop: string; en: string }[] }[];
};
const conv = bundle.conversation;

describe("conversation track (D-47)", () => {
  it("has one unit per tasbeha.org lesson, in course order", () => {
    expect(conv.units.map((u) => u.lesson)).toEqual(raw.lessons.map((l) => l.lesson));
  });
  it("copies every Coptic string and meaning exactly from the source file", () => {
    const src = new Map(raw.lessons.flatMap((l) => [...l.words, ...l.phrases].map((e) => [`${l.lesson}|${e.cop.normalize("NFC")}`, e.en])));
    for (const c of conv.items) {
      expect(src.get(`${c.lesson}|${c.text}`), c.id).toBe(c.en);
      expect(c.source_id).toBe("src-tasbeha");
      expect(c.url).toBe(`https://tasbeha.org/learn-coptic/${c.lesson}`);
    }
  });
  it("credits the church", () => {
    expect(conv.credit).toContain("St. Mark Coptic Orthodox Church");
  });
  it("every lesson of every unit is well formed", () => {
    for (const u of conv.units) {
      for (let i = 0; i < convLessonCount(u); i++) {
        const plan = buildConversationLesson(bundle, u.id, i)!;
        expect(plan, `${u.id} ${i}`).not.toBeNull();
        if (i === 0) expect(plan.exercises[0].kind).toBe("conv-tip");
        const first = plan.exercises.findIndex((e) => !INTRO_KINDS.has(e.kind));
        expect(first).toBeGreaterThan(0);
        expect(plan.exercises.slice(first).every((e) => !INTRO_KINDS.has(e.kind))).toBe(true);
        for (const e of plan.exercises) {
          if ("options" in e) {
            expect(e.options, e.id).toContain(e.answer);
            expect(new Set(e.options).size, e.id).toBe(e.options.length);
            expect(e.options.length, e.id).toBeGreaterThanOrEqual(3);
            expect(checkAnswer(e, e.answer)).toBe(true);
          }
          if (e.kind === "conv-type") {
            expect(checkAnswer(e, e.answer)).toBe(true);
            expect(checkAnswer(e, "")).toBe(false);
          }
          if (e.kind === "conv-translate") {
            expect(checkAnswer(e, e.answer)).toBe(true);
            for (const w of e.answer.split(" ")) expect(e.bank).toContain(w);
            expect(e.bank.length).toBeGreaterThan(e.answer.split(" ").length);
          }
          if (e.kind === "conv-build") {
            for (const w of e.answer.split(" ")) expect(e.bank).toContain(w);
            expect(checkAnswer(e, e.answer)).toBe(true);
          }
        }
      }
    }
  });
  it("meaning options never repeat the right meaning under another spelling", () => {
    for (const c of conv.items) {
      for (const d of convDistractors(c, conv.items)) {
        expect(d.en).not.toBe(c.en);
        expect(d.text).not.toBe(c.text);
      }
    }
  });
  it("asks for replies only where tasbeha.org gives them, and never offers another right reply", () => {
    const u = conv.units.find((x) => x.lesson === "2-9")!;
    const plans = Array.from({ length: convLessonCount(u) }, (_, i) => buildConversationLesson(bundle, u.id, i)!);
    const replies = plans.flatMap((p) => p.exercises).filter((e) => e.kind === "conv-reply");
    expect(replies.length).toBeGreaterThan(0);
    for (const e of replies) {
      if (e.kind !== "conv-reply") continue;
      const good = new Set(conv.replies.filter((r) => r.prompt_id === e.prompt.id).map((r) => conv.items.find((c) => c.id === r.reply_id)!.text));
      expect(e.options.filter((o) => good.has(o))).toEqual([e.answer]);
    }
  });
  it("is deterministic", () => {
    expect(buildConversationLesson(bundle, "conversation-9", 0)).toEqual(buildConversationLesson(bundle, "conversation-9", 0));
  });
  it("practice includes due conversation items", () => {
    const ids = conv.items.slice(0, 5).map((c) => c.id);
    const plan = buildPractice(bundle, ids, [])!;
    expect(plan.exercises.some((e) => e.kind === "conv-meaning")).toBe(true);
  });

  it("typing ignores case and marks but not letters", () => {
    const c = conv.items.find((x) => x.text.includes("\u0300") && /^\p{Lu}/u.test(x.text))!;
    const e = { kind: "conv-type" as const, id: "t", itemId: c.id, item: c, answer: c.text };
    expect(checkAnswer(e, c.text.toLowerCase().normalize("NFD").replace(/\u0300/g, ""))).toBe(true);
    expect(checkAnswer(e, c.text.slice(0, -1))).toBe(false);
  });
  it("translation tiles leave out the source's bracketed notes", () => {
    expect(plainMeaning("Thank you. (to a man)")).toBe("Thank you.");
    const e = { kind: "conv-translate" as const, id: "t", itemId: "x", item: conv.items[0], bank: [], answer: "Thank you" };
    expect(checkAnswer(e, "thank you")).toBe(true);
    expect(checkAnswer(e, "you thank")).toBe(false);
  });
  it("each section has a review lesson that mixes the exercise types", () => {
    const secs = convSections(bundle);
    expect(secs.length).toBe(2);
    for (const s of secs) {
      const plan = buildConversationReview(bundle, s.id)!;
      const kinds = new Set(plan.exercises.map((e) => e.kind));
      expect(plan.exercises.length).toBeGreaterThanOrEqual(10);
      expect(kinds.has("conv-type") && kinds.has("conv-translate") && kinds.has("conv-meaning")).toBe(true);
      for (const e of plan.exercises) if ("options" in e) expect(e.options).toContain(e.answer);
    }
  });
});
