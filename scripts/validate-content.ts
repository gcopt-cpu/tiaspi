/**
 * validate-content (BRIEF.md 13): blocks the build when content breaks the rules.
 *
 *   npx tsx scripts/validate-content.ts
 *
 * Checks: every Coptic string is valid NFC Coptic; every item has a source_id that is registered in
 * content/sources.json and whose URL appears in LICENSES.md; learner bundles hold approved items only
 * and no TODO-SOURCE markers.
 */
import fs from "node:fs";
import path from "node:path";
import { validateCoptic } from "../src/lib/coptic";
import type { Bundle, DictEntry, Hymn } from "../src/lib/content-types";

const root = path.resolve(__dirname, "..");
const read = <T>(p: string): T => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
const errors: string[] = [];
const err = (m: string) => errors.push(m);

const sources = read<{ sources: { id: string; url: string; license: string }[] }>("content/sources.json").sources;
const licenses = fs.readFileSync(path.join(root, "LICENSES.md"), "utf8");
const sourceIds = new Set(sources.map((s) => s.id));
for (const s of sources) {
  if (!s.license) err(`source ${s.id} has no licence`);
  const host = s.url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!licenses.includes(host)) err(`source ${s.id}: ${host} is not in LICENSES.md`);
}
const checkSource = (where: string, id: string | null | undefined) => {
  if (!id) return err(`${where}: missing source_id`);
  if (id.startsWith("reviewer:")) return; // reviewer-supplied (DECISIONS D-18 Q9)
  if (!sourceIds.has(id)) err(`${where}: unknown source_id ${id}`);
};
const checkText = (where: string, t: string, strict = false) => {
  for (const i of validateCoptic(t, { strict })) err(`${where}: ${i.message} in "${t}"`);
};

function checkBundle(file: string, learner: boolean) {
  if (!fs.existsSync(path.join(root, file))) return;
  const raw = fs.readFileSync(path.join(root, file), "utf8");
  if (learner && raw.includes("TODO-SOURCE")) err(`${file}: contains TODO-SOURCE`);
  const b = JSON.parse(raw) as Bundle;
  for (const l of b.letters) {
    checkSource(`${file} ${l.id}`, l.source_id);
    checkSource(`${file} ${l.id} name`, l.name_source_id);
    if (l.sound) checkSource(`${file} ${l.id} sound`, l.sound_source_id);
    checkText(`${file} ${l.id}`, l.small + l.capital, true);
  }
  for (const w of b.words) { checkSource(`${file} ${w.id}`, w.source_id); checkText(`${file} ${w.id}`, w.text, true); }
  for (const s of b.sentences) {
    checkSource(`${file} ${s.id}`, s.source_id);
    checkText(`${file} ${s.id}`, s.text);
    for (const g of s.groups) checkText(`${file} ${s.id} group`, g, true);
  }
  for (const m of b.markWords) { checkSource(`${file} ${m.id}`, m.source_id); checkText(`${file} ${m.id}`, m.text, true); }
  const sentIds = new Set(b.sentences.map((s) => s.id));
  for (const w of b.words) for (const id of w.gap_sentence_ids) if (!sentIds.has(id)) err(`${file}: ${w.id} points to missing sentence ${id}`);
  for (const m of b.markWords) if (!sentIds.has(m.sentence_id)) err(`${file}: ${m.id} points to missing sentence ${m.sentence_id}`);
  const speakers = new Map((b.speakers ?? []).map((sp) => [sp.id, sp]));
  for (const c of b.audio) {
    if (!c.license) err(`${file}: audio ${c.id} has no licence`);
    const sp = speakers.get(c.speaker_id);
    if (!sp) err(`${file}: audio ${c.id} speaker ${c.speaker_id} missing`);
    if (c.source_id !== `speaker:${c.speaker_id}`) err(`${file}: audio ${c.id} has source ${c.source_id}`);
    for (const src of c.sources) if (!fs.existsSync(path.join(root, "public", src.src))) err(`${file}: audio file ${src.src} missing`);
    if (learner) {
      if (c.review_status !== "approved") err(`${file}: audio ${c.id} not approved`);
      if (c.timing && c.timing.review_status !== "approved") err(`${file}: timing for ${c.id} not approved`);
      if (!sp || sp.consent.status !== "signed" || !sp.consent.document) err(`${file}: audio ${c.id} from a speaker without signed consent`);
      else if (!fs.existsSync(path.join(root, sp.consent.document))) err(`${file}: consent document ${sp.consent.document} not filed`);
    }
  }
  const lit = b.liturgy;
  if (learner && lit.edition_status === "awaiting" && lit.units.length) err(`${file}: liturgy units without an edition`);
  for (const l of lit.lines) {
    checkSource(`${file} ${l.id}`, l.source_id);
    checkText(`${file} ${l.id}`, l.text);
    for (const g of l.groups) checkText(`${file} ${l.id} word`, g, true);
    if (learner && l.review_status !== "approved") err(`${file}: ${l.id} is not approved`);
  }
  const conv = b.conversation;
  if (!conv) err(`${file}: no conversation track`);
  else {
    if (!conv.credit.includes("St. Mark Coptic Orthodox Church")) err(`${file}: conversation credit must name the church (D-42)`);
    const ids = new Set(conv.items.map((c) => c.id));
    for (const c of conv.items) {
      checkSource(`${file} ${c.id}`, c.source_id);
      checkText(`${file} ${c.id}`, c.text);
      for (const g of c.text.split(" ")) checkText(`${file} ${c.id} word`, g);
      if (!c.en) err(`${file}: ${c.id} has no English`);
      if (!c.url.startsWith("https://tasbeha.org/learn-coptic/")) err(`${file}: ${c.id} source URL ${c.url}`);
      if (c.text !== c.text.normalize("NFC")) err(`${file}: ${c.id} is not NFC`);
    }
    for (const u of conv.units) for (const id of u.item_ids) if (!ids.has(id)) err(`${file}: ${u.id} points to missing item ${id}`);
    for (const r of conv.replies) if (!ids.has(r.prompt_id) || !ids.has(r.reply_id)) err(`${file}: ${r.id} points to a missing item`);
    if (learner) for (const x of [...conv.items, ...conv.units, ...conv.replies]) if (x.review_status !== "approved") err(`${file}: ${x.id} is ${x.review_status}, not approved`);
  }
  if (learner) {
    for (const x of [...b.letters, ...b.words, ...b.markWords, ...b.sentences, ...b.units]) {
      if (x.review_status !== "approved") err(`${file}: ${x.id} is ${x.review_status}, not approved`);
    }
  }
}
function checkDict(file: string, learner: boolean) {
  if (!fs.existsSync(path.join(root, file))) return;
  const d = read<DictEntry[]>(file);
  for (const e of d) {
    checkSource(`${file} ${e.id}`, e.source_id);
    for (const f of e.forms) checkText(`${file} ${e.id}`, f);
    if (learner && e.review_status !== "approved") err(`${file}: ${e.id} is not approved`);
  }
}
// hymns (D-42): every shipped hymn is valid Coptic, sourced, and approved in a learner build
const hymnDir = path.join(root, "public/content/hymns");
const learnerBuild = !fs.existsSync(path.join(root, "public/content/preview.json"));
if (fs.existsSync(hymnDir)) {
  for (const f of fs.readdirSync(hymnDir)) {
    const h = read<Hymn>(`public/content/hymns/${f}`);
    checkSource(`hymn ${h.id}`, h.source_id);
    if (!h.url.startsWith("https://tasbeha.org/")) err(`hymn ${h.id}: source URL ${h.url}`);
    for (const l of h.lines) {
      checkText(`hymn ${h.id}`, l.coptic);
      for (const g of l.groups) checkText(`hymn ${h.id} word`, g, true);
    }
    if (learnerBuild && h.review_status !== "approved") err(`hymn ${h.id} is not approved`);
  }
}
checkBundle("public/content/learner.json", true);
checkBundle("public/content/preview.json", false);
checkDict("public/content/dictionary-learner.json", true);
checkDict("public/content/dictionary-preview.json", false);

if (errors.length) {
  console.error(`validate-content: ${errors.length} problem(s)`);
  for (const e of errors.slice(0, 50)) console.error("  " + e);
  process.exit(1);
}
console.log("validate-content: ok");
