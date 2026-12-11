"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useBundle } from "@/lib/content";
import { db } from "@/lib/db";
import { buildConversationLesson, buildConversationReview, convSections, buildLesson, buildLiturgyLesson, type LessonPlan } from "@/lib/lesson";
import { fromStored, isDue } from "@/lib/srs";
import { Player } from "@/components/Player";

export function LessonPlayer({ unitId }: { unitId: string }) {
  const n = Number(useSearchParams().get("n") ?? 0) || 0;
  const { bundle, loading } = useBundle();
  const [state, setState] = useState<{ key: string; plan: LessonPlan | null } | null>(null);
  const key = `${unitId}#${n}#${bundle?.mode}`;

  useEffect(() => {
    if (!bundle) return;
    let live = true;
    db()
      .cards.toArray()
      .then((rows) => {
        const due = rows.filter((r) => isDue(fromStored(r.card))).map((r) => r.itemId);
        const plan = unitId.startsWith("liturgy-")
          ? buildLiturgyLesson(bundle, unitId, n)
          : unitId.startsWith("conversation-review-")
            ? buildConversationReview(bundle, unitId, due)
            : unitId.startsWith("conversation-")
            ? buildConversationLesson(bundle, unitId, n, due)
            : buildLesson(bundle, unitId, n, due);
        if (live) setState({ key, plan });
      });
    return () => {
      live = false;
    };
  }, [bundle, unitId, n, key]);

  if (loading || (bundle && state?.key !== key)) return <div className="page label">Loading</div>;
  const plan = state?.plan;
  if (!bundle || !plan) {
    return (
      <div className="page">
        <p>{unitId.startsWith("liturgy-") ? "This part of the Liturgy track waits for the reviewed liturgy edition." : "This lesson has no approved content yet."}</p>
        <p className="mt-4">
          <Link href={unitId.startsWith("liturgy-") ? "/liturgy/" : "/"}>{unitId.startsWith("liturgy-") ? "Back to the Liturgy track" : "Back to the path"}</Link>
        </p>
      </div>
    );
  }
  const unit = bundle.units.find((u) => u.id === unitId) ?? bundle.liturgy.units.find((u) => u.id === unitId) ?? bundle.conversation.units.find((u) => u.id === unitId) ?? { title: `Review: ${convSections(bundle).find((x) => x.id === unitId)?.title ?? "Conversation"}` };
  return (
    <Player
      key={key}
      plan={plan}
      bundle={bundle}
      title={`${unit.title}, lesson ${plan.index + 1} of ${plan.count}`}
      nextHref={plan.index + 1 < plan.count ? `/lesson/${unitId}/?n=${plan.index + 1}` : undefined}
    />
  );
}
