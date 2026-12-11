"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBundle, useDictionary } from "@/lib/content";
import { db } from "@/lib/db";
import { buildPractice, type LessonPlan } from "@/lib/lesson";
import { fromStored, isDue } from "@/lib/srs";
import { Player } from "@/components/Player";

/** Review session: everything due from spaced repetition, plus words saved from the dictionary. */
export default function PracticePage() {
  const { bundle } = useBundle();
  const dict = useDictionary();
  const [plan, setPlan] = useState<LessonPlan | null | undefined>(undefined);

  useEffect(() => {
    if (!bundle || !dict) return;
    let live = true;
    db()
      .cards.toArray()
      .then((rows) => {
        const due = rows.filter((r) => isDue(fromStored(r.card)));
        const savedIds = new Set(rows.filter((r) => r.itemId.startsWith("dict:")).map((r) => r.itemId.slice(5)));
        const dueSaved = new Set(due.filter((r) => r.itemId.startsWith("dict:")).map((r) => r.itemId.slice(5)));
        // saved words that are due come first; the rest only serve as answer choices
        const saved = dict.filter((e) => savedIds.has(e.tla_id)).sort((a, b) => Number(dueSaved.has(b.tla_id)) - Number(dueSaved.has(a.tla_id)));
        const p = buildPractice(bundle, due.filter((r) => !r.itemId.startsWith("dict:")).map((r) => r.itemId), dueSaved.size ? saved : []);
        if (live) setPlan(p);
      });
    return () => {
      live = false;
    };
  }, [bundle, dict]);

  if (plan === undefined) return <div className="page label">Loading</div>;
  if (plan === null || !bundle) {
    return (
      <div className="page">
        <h1 className="text-3xl">Practice</h1>
        <p className="mt-3">Nothing is due right now. Letters and words come back here when it is time to review them.</p>
        <p className="mt-6">
          <Link href="/">Back to the path</Link>
        </p>
      </div>
    );
  }
  return <Player plan={plan} bundle={bundle} title="Practice" />;
}
