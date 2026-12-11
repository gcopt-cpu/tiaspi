import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { pronounce, type RuleSet } from ".";
import { ALPHABET } from "../coptic";

const root = path.resolve(__dirname, "../../..");
const set: RuleSet = JSON.parse(fs.readFileSync(path.join(root, "content/pronunciation/rules.json"), "utf8"));
const golden: { cases: { word: string; ipa: string; respelling_en: string; source_id: string }[] } = JSON.parse(
  fs.readFileSync(path.join(root, "content/pronunciation/golden.json"), "utf8"),
);

describe("golden pronunciations (reviewer approved)", () => {
  it("every approved word still comes out the same", () => {
    for (const c of golden.cases) {
      const p = pronounce(c.word, set);
      expect(p.status, c.word).toBe("ok");
      if (p.status === "ok") {
        expect(p.ipa, c.word).toBe(c.ipa);
        expect(p.respelling_en, c.word).toBe(c.respelling_en);
      }
    }
  });
});

describe("engine mechanics (placeholder symbols, not real pronunciations)", () => {
  // Synthetic rules using letter positions only; the outputs are placeholders like "<1>".
  const [a, b] = [ALPHABET[0].small, ALPHABET[1].small];
  const synthetic: RuleSet = {
    system: "greco_bohairic",
    rules: [
      { id: "t1", letter: b, when: { position: "initial" }, ipa: "<2i>", respelling_en: "<2i>", source_id: "test", review_status: "approved" },
      { id: "t2", letter: b, ipa: "<2>", respelling_en: "<2>", source_id: "test", review_status: "approved" },
      { id: "t3", letter: a, ipa: "<1>", respelling_en: "<1>", source_id: "test", review_status: "approved" },
      { id: "t4", letter: ALPHABET[2].small, ipa: "<3>", respelling_en: "<3>", source_id: "test", review_status: "draft" },
    ],
    exceptions: [],
  };
  it("is pending when the real rule set has no approved rules", () => {
    expect(pronounce(a + b, set).status).toBe("pending");
  });
  it("applies context rules in order", () => {
    expect(pronounce(b + a + b, synthetic)).toMatchObject({ status: "ok", ipa: "<2i><1><2>" });
  });
  it("ignores draft rules unless asked", () => {
    expect(pronounce(ALPHABET[2].small, synthetic).status).toBe("pending");
    expect(pronounce(ALPHABET[2].small, synthetic, { allowDraft: true }).status).toBe("ok");
  });
  it("lets an approved exception override the rules", () => {
    const s = { ...synthetic, exceptions: [{ id: "x", word: a + b, ipa: "<x>", respelling_en: "<x>", source_id: "test", review_status: "approved" as const }] };
    expect(pronounce(a + b, s)).toMatchObject({ status: "ok", method: "override", ipa: "<x>" });
  });
});
