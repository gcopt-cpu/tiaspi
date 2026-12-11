"use client";
/**
 * Liturgy track (BRIEF 9): congregation responses of the Divine Liturgy, most said first, each with
 * meaning, pronunciation, audio and follow-along. Text comes only from Gabriel's reviewed edition;
 * until it is imported this page shows the structure and no Coptic text.
 */
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { useBundle } from "@/lib/content";
import { db } from "@/lib/db";
import { liturgyLessonCount } from "@/lib/lesson";
import { StatusFlag } from "@/components/Status";

export default function LiturgyPage() {
  const { bundle, preview, loading } = useBundle();
  const done = useLiveQuery(() => db().progress.toArray(), []) ?? [];
  if (loading || !bundle) return <div className="page label">Loading</div>;
  const lit = bundle.liturgy;
  const byId = new Map(lit.lines.map((l) => [l.id, l]));
  return (
    <div className="page">
      <p className="label">Track</p>
      <h1 className="mt-2 text-3xl">Liturgy</h1>
      <p className="mt-3 max-w-prose">
        The responses the congregation says in the Divine Liturgy, starting with the ones said most often. Each one comes with its meaning, a recording to follow word by word, and a chance to say it yourself.
      </p>
      <p className="label mt-4">
        Who speaks is written in red, as in the service books: <span className="rubric">Priest</span>, <span className="rubric">Deacon</span>, <span className="rubric">Congregation</span>.
      </p>

      {lit.edition_status === "awaiting" ? (
        <p className="mt-6 border border-rule p-4" role="note">
          This track is waiting for the reviewed liturgy edition. Its text will come only from that edition once clergy have approved it, so there is nothing to learn here yet.
          {preview && " Reviewers: import the edition with npm run liturgy:import (see content/liturgy/README.md)."}
        </p>
      ) : (
        <p className="label mt-6">
          Text: {lit.edition_title} {lit.lines.length > 0 && <StatusFlag status={lit.lines.some((l) => l.review_status !== "approved") ? "draft" : "approved"} />}
        </p>
      )}

      <ol className="mt-6 grid gap-px border border-rule bg-rule">
        {lit.units.map((u) => {
          const n = liturgyLessonCount(u);
          const lines = u.line_ids.map((id) => byId.get(id)).filter((l) => !!l);
          return (
            <li key={u.id} className="bg-paper p-4">
              <p className="text-lg">
                <span className="rubric mr-3">{u.number}</span>
                {u.title} <StatusFlag status={u.review_status} />
              </p>
              {lines.length === 0 ? (
                <p className="label mt-1">Waiting for the edition: up to 6 responses</p>
              ) : (
                <>
                  <ul className="mt-2">
                    {lines.map((l) => (
                      <li key={l.id} className="italic">
                        {l.meaning_en} <span className="label not-italic">· said {l.times_said === 1 ? "once" : `${l.times_said} times`}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex flex-wrap gap-2">
                    {Array.from({ length: n }, (_, k) => (
                      <Link key={k} href={`/lesson/${u.id}/?n=${k}`} className="btn btn-quiet no-underline">
                        Lesson {k + 1}
                        {done.some((d) => d.lessonId === `${u.id}#${k}`) ? " (done)" : ""}
                      </Link>
                    ))}
                  </p>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {lit.units.length === 0 && <p className="label mt-4">No liturgy units yet.</p>}
    </div>
  );
}
