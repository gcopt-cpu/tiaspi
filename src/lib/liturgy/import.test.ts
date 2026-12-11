import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { importEdition, wordGroups } from "./import";

// Test lines are real Scriptorium sentences (sourced), used only to exercise the importer; they are not liturgy.
const sentences = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../content/corpus/sentences-bohairic.json"), "utf8")).sentences as { text: string; translation_en: string }[];
const pick = sentences.filter((s) => !/[*[\]()]/.test(s.text)).slice(0, 8);
const head = "ref\tspeaker\tsection\tcoptic\tenglish\ttimes_said";
const row = (ref: string, sp: string, i: number, n: number) => [ref, sp, "Test", pick[i].text, pick[i].translation_en, String(n)].join("\t");

describe("liturgy import", () => {
  it("orders congregation lines by times said and groups them into units", () => {
    const tsv = [head, row("1", "priest", 0, 1), row("2", "congregation", 1, 2), row("3", "congregation", 2, 9), ...[3, 4, 5, 6, 7].map((i) => row(`${i + 1}`, "congregation", i, 1))].join("\n");
    const { track, errors } = importEdition(tsv, "Test edition");
    expect(errors).toEqual([]);
    expect(track.units.map((u) => u.line_ids.length)).toEqual([6, 1]);
    expect(track.units[0].line_ids[0]).toBe("lit-3");
    expect(track.units[0].line_ids[1]).toBe("lit-2");
    expect(track.lines.find((l) => l.id === "lit-1")!.unit_id).toBe("");
    expect(track.lines.every((l) => l.review_status === "draft" && l.source_id === "src-liturgy-edition")).toBe(true);
    expect(track.lines[1].text).toBe(pick[1].text.normalize("NFC"));
  });
  it("rejects Latin text, bad speakers and missing columns", () => {
    expect(importEdition("ref\tcoptic\n1\tx", "t").errors[0]).toMatch(/missing column/);
    const { errors } = importEdition([head, ["1", "reader", "S", "abc", "e", "1"].join("\t")].join("\n"), "t");
    expect(errors.some((e) => /speaker/.test(e))).toBe(true);
    expect(errors.some((e) => /Latin|latin/.test(e))).toBe(true);
  });
  it("splits words on spaces and drops punctuation", () => {
    expect(wordGroups(`${pick[0].text} .`).length).toBeGreaterThan(0);
    expect(wordGroups(" . , ")).toEqual([]);
  });
});
