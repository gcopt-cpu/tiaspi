/** npm run liturgy:import -- edition.tsv "Edition title"  (content/liturgy/README.md) */
import fs from "node:fs";
import path from "node:path";
import { importEdition } from "../src/lib/liturgy/import";

const [file, title] = process.argv.slice(2);
if (!file || !title) {
  console.error('usage: npm run liturgy:import -- edition.tsv "Edition title"');
  process.exit(1);
}
const { track, errors } = importEdition(fs.readFileSync(file, "utf8"), title);
if (errors.length) {
  console.error(errors.join("\n"));
  console.error(`${errors.length} problem(s); nothing written.`);
  process.exit(1);
}
const out = path.resolve(__dirname, "../content/liturgy/track.json");
fs.writeFileSync(out, JSON.stringify({ ...track, placeholder_units: 0 }, null, 1));
console.log(`${track.lines.length} lines, ${track.units.length} units written to content/liturgy/track.json (all draft).`);
