import fs from "node:fs";
import path from "node:path";
import { Suspense } from "react";
import { LessonPlayer } from "./LessonPlayer";

export const dynamicParams = false;

export function generateStaticParams() {
  const units = JSON.parse(fs.readFileSync(path.join(process.cwd(), "content/units/foundations.json"), "utf8")) as { units: { id: string }[] };
  const lit = JSON.parse(fs.readFileSync(path.join(process.cwd(), "content/liturgy/track.json"), "utf8")) as { units: { id: string }[]; placeholder_units: number };
  const litIds = lit.units.length ? lit.units.map((u) => u.id) : Array.from({ length: lit.placeholder_units }, (_, k) => `liturgy-${k + 1}`);
  // conversation units: one per tasbeha.org Learn Coptic lesson (DECISIONS D-47)
  const convFile = path.join(process.cwd(), "content/conversation/tasbeha-learn-raw.json");
  const conv = fs.existsSync(convFile) ? (JSON.parse(fs.readFileSync(convFile, "utf8")) as { lessons: { lesson: string }[] }) : { lessons: [] };
  const sections = new Set(conv.lessons.map((l) => l.lesson.split("-")[0])).size;
  const convIds = [...conv.lessons.map((_, k) => `conversation-${k + 1}`), ...Array.from({ length: sections }, (_, k) => `conversation-review-${k + 1}`)];
  return [...units.units.map((u) => u.id), ...litIds, ...convIds].map((unit) => ({ unit }));
}

export default async function LessonPage({ params }: { params: Promise<{ unit: string }> }) {
  const { unit } = await params;
  return (
    <Suspense fallback={<div className="page label">Loading</div>}>
      <LessonPlayer unitId={unit} />
    </Suspense>
  );
}
