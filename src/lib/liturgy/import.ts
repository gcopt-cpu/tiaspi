/**
 * Imports Gabriel's reviewed liturgy edition from the TSV template (content/liturgy/README.md).
 * Copies text exactly as supplied: the only changes are NFC normalisation and splitting on spaces.
 */
import { validateCoptic } from "../coptic";
import type { LiturgyLine, LiturgyTrack, LiturgyUnit } from "../content-types";

export const UNIT_SIZE = 6;
export const COLUMNS = ["ref", "speaker", "section", "coptic", "english", "times_said"] as const;
const SPEAKERS = new Set(["congregation", "priest", "deacon"]);
const PUNCT = /^[.,:;·]+$/;

export function wordGroups(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((t) => t && !PUNCT.test(t))
    .map((t) => t.replace(/[.,:;·]+$/, ""));
}

export function importEdition(tsv: string, title: string): { track: LiturgyTrack; errors: string[] } {
  const errors: string[] = [];
  const rows = tsv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const head = rows.shift()?.split("\t").map((h) => h.trim()) ?? [];
  const missing = COLUMNS.filter((c) => !head.includes(c));
  if (missing.length) return { track: empty(title), errors: [`missing column(s): ${missing.join(", ")}`] };
  const col = (cells: string[], c: (typeof COLUMNS)[number]) => (cells[head.indexOf(c)] ?? "").trim();

  const lines: LiturgyLine[] = [];
  const refs = new Set<string>();
  rows.forEach((row, k) => {
    const cells = row.split("\t");
    const at = `row ${k + 2}`;
    const ref = col(cells, "ref");
    const speaker = col(cells, "speaker");
    const text = col(cells, "coptic").normalize("NFC");
    const times = Number(col(cells, "times_said") || "1");
    if (!ref) errors.push(`${at}: empty ref`);
    else if (refs.has(ref)) errors.push(`${at}: ref ${ref} used twice`);
    refs.add(ref);
    if (!SPEAKERS.has(speaker)) errors.push(`${at}: speaker must be congregation, priest or deacon`);
    if (!col(cells, "english")) errors.push(`${at}: empty english`);
    if (!Number.isInteger(times) || times < 1) errors.push(`${at}: times_said must be a whole number of at least 1`);
    for (const i of validateCoptic(text)) errors.push(`${at}: ${i.message}`);
    const groups = wordGroups(text);
    for (const g of groups) for (const i of validateCoptic(g, { strict: true })) errors.push(`${at}: word "${g}": ${i.message}`);
    lines.push({
      id: `lit-${ref.replace(/[^A-Za-z0-9_-]/g, "_")}`, unit_id: "", order: k, speaker: speaker as LiturgyLine["speaker"], text, groups,
      meaning_en: col(cells, "english"), section_en: col(cells, "section"), times_said: times,
      source_id: "src-liturgy-edition", review_status: "draft",
    });
  });

  // learner units: congregation lines, most said first, ties in edition order (BRIEF 9)
  const cong = lines.filter((l) => l.speaker === "congregation").sort((a, b) => b.times_said - a.times_said || a.order - b.order);
  const units: LiturgyUnit[] = [];
  for (let i = 0; i < cong.length; i += UNIT_SIZE) {
    const n = units.length + 1;
    const ids = cong.slice(i, i + UNIT_SIZE).map((l) => l.id);
    units.push({ id: `liturgy-${n}`, number: n, title: `Responses, part ${n}`, line_ids: ids, review_status: "draft" });
    for (const l of lines) if (ids.includes(l.id)) l.unit_id = `liturgy-${n}`;
  }
  return { track: { edition_status: "imported", edition_title: title, units, lines }, errors };
}

function empty(title: string): LiturgyTrack {
  return { edition_status: "awaiting", edition_title: title, units: [], lines: [] };
}
