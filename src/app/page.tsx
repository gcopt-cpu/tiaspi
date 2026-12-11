"use client";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { useBundle } from "@/lib/content";
import { db, streakState, today } from "@/lib/db";
import { fromStored, isDue } from "@/lib/srs";
import { convLessonCount, convSections, lessonCount } from "@/lib/lesson";
import { useSettings } from "@/lib/settings";
import { Initial } from "@/components/Initial";
import { Ornament } from "@/components/Ornament";
import { StatusFlag } from "@/components/Status";

const ROMAN = ["I", "II", "III", "IV", "V"];

export default function PathPage() {
  const { bundle, loading } = useBundle();
  const [settings] = useSettings();
  const progress = useLiveQuery(() => db().progress.toArray(), []) ?? [];
  const days = useLiveQuery(() => db().days.toArray(), []) ?? [];
  const done = new Set(progress.map((p) => p.lessonId));
  const xpToday = days.find((d) => d.day === today())?.xp ?? 0;
  const { streak, freezes } = streakState(days.filter((d) => d.xp > 0).map((d) => d.day));
  const cards = useLiveQuery(() => db().cards.toArray(), []) ?? [];
  const due = cards.filter((c) => isDue(fromStored(c.card))).length;

  if (loading) return <div className="page label">Loading</div>;
  if (!bundle || (bundle.units.length === 0 && bundle.conversation.units.length === 0)) {
    return (
      <div className="page">
        <h1 className="rubric text-3xl">Learn Coptic</h1>
        <p className="mt-4 max-w-prose">
          No lessons have been approved by a reviewer yet. Lessons appear here as soon as they are. Reviewers can switch on reviewer preview in{" "}
          <Link href="/settings/">Settings</Link>.
        </p>
      </div>
    );
  }
  const first = bundle.letters[0];
  const unitDone = (unitId: string, n: number) => Array.from({ length: n }, (_, i) => `${unitId}#${i}`).every((id) => done.has(id));

  return (
    <div className="page path">
      <div className="flex items-start gap-5">
        {first && <Initial letter={first.capital} label={`Decorated initial letter ${first.name}`} />}
        <div>
          <p className="label">Bohairic Coptic</p>
          <h1 className="text-[2rem] leading-tight">Speak, read and pray in Coptic</h1>
          <p className="mt-2 text-ink-2">Two paths run side by side. Conversation teaches what you say to people. Foundations teaches the letters of the church books. In each path a unit opens when the one before it is finished.</p>
        </div>
      </div>

      <dl className="day mt-6 grid grid-cols-2 gap-px border border-rule bg-rule text-center">
        <div className="bg-paper p-3">
          <dt className="label">Today</dt>
          <dd className="text-xl">
            {xpToday} of {settings.dailyGoal} points
          </dd>
        </div>
        <div className="bg-paper p-3">
          <dt className="label">Days in a row</dt>
          <dd className="text-xl">
            {streak}
            {freezes > 0 && <span className="label block">{freezes === 1 ? "1 rest day saved" : `${freezes} rest days saved`}</span>}
          </dd>
        </div>
      </dl>
      {xpToday >= settings.dailyGoal && <p className="mt-2 text-center label text-gold">You reached today&apos;s goal.</p>}
      {due > 0 && (
        <p className="mt-4 text-center">
          <Link href="/practice/" className="btn no-underline">
            Practise {due} {due === 1 ? "item" : "items"} due for review
          </Link>
        </p>
      )}

      <Ornament className="my-8" />

      <section aria-labelledby="path-conversation">
        <h2 id="path-conversation" className="rubric text-2xl">
          Conversation
        </h2>
        <p className="label mt-1">From the Learn Coptic course on tasbeha.org, St. Mark Coptic Orthodox Church, Jersey City</p>
        {bundle.conversation.units.length === 0 ? (
          <p className="label mt-3">In preparation. Waiting for reviewed content.</p>
        ) : (
          convSections(bundle).map(({ id: reviewId, title: section, units: secUnits }) => (
            <div key={reviewId} className="mt-4">
              {section && <h3 className="label">{section}</h3>}
              <ol className="units">
                {bundle.conversation.units
                  .filter((u) => u.section === section)
                  .map((u) => {
                    const all = bundle.conversation.units;
                    const ui = all.indexOf(u);
                    const n = convLessonCount(u);
                    const prevDone = ui === 0 || unitDone(all[ui - 1].id, convLessonCount(all[ui - 1]));
                    const open = n > 0 && (prevDone || settings.preview);
                    const finished = n > 0 && unitDone(u.id, n);
                    return (
                      <li key={u.id} className="unit grid grid-cols-[3rem_1fr] gap-x-4 border-b border-rule py-5">
                        <span className="unit-num rubric text-2xl leading-none" aria-hidden="true">
                          {u.number}
                        </span>
                        <div>
                          <h4 className="text-xl leading-snug">
                            <span className="sr-only">Conversation unit {u.number}: </span>
                            {u.title} {finished && <span className="label text-gold">finished</span>}
                          </h4>
                          <p className="mt-1 text-ink-2">{u.subtitle}</p>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {Array.from({ length: n }, (_, i) => {
                              const id = `${u.id}#${i}`;
                              return open ? (
                                <Link key={id} href={`/lesson/${u.id}/?n=${i}`} className="btn btn-quiet lesson-link no-underline">
                                  Lesson {i + 1}
                                  {done.has(id) && <span aria-label="finished"> ✓</span>}
                                </Link>
                              ) : (
                                <span key={id} className="btn btn-quiet opacity-50" aria-disabled="true">
                                  Lesson {i + 1}
                                </span>
                              );
                            })}
                            <StatusFlag status={u.review_status} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
              </ol>
              {(() => {
                const ready = secUnits.every((u) => unitDone(u.id, convLessonCount(u)));
                return (
                  <p className="mt-3 flex flex-wrap items-center gap-3">
                    {ready || settings.preview ? (
                      <Link href={`/lesson/${reviewId}/?n=0`} className="btn no-underline">
                        Review this section{done.has(`${reviewId}#0`) && <span aria-label="finished"> ✓</span>}
                      </Link>
                    ) : (
                      <span className="btn opacity-50" aria-disabled="true">
                        Review this section
                      </span>
                    )}
                    <span className="label">Opens when every unit above is finished.</span>
                  </p>
                );
              })()}
            </div>
          ))
        )}
      </section>

      <Ornament className="my-8" />

      <section aria-labelledby="path-foundations">
      <h2 id="path-foundations" className="rubric text-2xl">
        Foundations
      </h2>
      <p className="label mt-1">The letters of the church books, with words and sentences from the Bohairic Bible</p>
      <ol className="units mt-2 space-y-0">
        {bundle.units.map((u, ui) => {
          const n = lessonCount(u);
          const prevDone = ui === 0 || unitDone(bundle.units[ui - 1].id, lessonCount(bundle.units[ui - 1]));
          const open = n > 0 && (prevDone || settings.preview);
          const finished = n > 0 && unitDone(u.id, n);
          const preview = u.kind === "words" ? u.items.map((id) => bundle.words.find((w) => w.id === id)?.text).filter(Boolean).slice(0, 6).join(" ") : u.kind === "marks" ? u.items.map((id) => bundle.markWords.find((m) => m.id === id)?.text).filter(Boolean).slice(0, 5).join(" ") : "";
          const letters = u.letters.map((id) => bundle.letters.find((l) => l.id === id)).filter(Boolean);
          return (
            <li key={u.id} className="unit grid grid-cols-[3rem_1fr] gap-x-4 border-b border-rule py-5">
              <span className="unit-num rubric text-2xl leading-none" aria-hidden="true">
                {ROMAN[ui]}
              </span>
              <div>
                <h3 className="text-xl leading-snug">
                  <span className="sr-only">Foundations unit {u.number}: </span>
                  {u.title} {finished && <span className="label text-gold">finished</span>}
                </h3>
                {letters.length > 0 ? (
                  <p lang="cop" className="mt-1 text-2xl tracking-[0.12em] text-ink-2" aria-label={`Letters: ${letters.map((l) => l!.name).join(", ")}`}>
                    {letters.map((l) => l!.small).join(" ")}
                  </p>
                ) : preview ? (
                  <p lang="cop" className="mt-1 text-2xl text-ink-2" aria-label="Words in this unit">
                    {preview}
                  </p>
                ) : (
                  <p className="label mt-1">In preparation. Waiting for reviewed content.</p>
                )}
                {settings.preview && u.note && <p className="label mt-1">Reviewer note: {u.note}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {n > 0 &&
                    Array.from({ length: n }, (_, i) => {
                      const id = `${u.id}#${i}`;
                      return open ? (
                        <Link key={id} href={`/lesson/${u.id}/?n=${i}`} className="btn btn-quiet lesson-link no-underline">
                          Lesson {i + 1}
                          {done.has(id) && <span aria-label="finished"> ✓</span>}
                        </Link>
                      ) : (
                        <span key={id} className="btn btn-quiet opacity-50" aria-disabled="true">
                          Lesson {i + 1}
                        </span>
                      );
                    })}
                  <StatusFlag status={u.review_status} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      </section>

      <section className="mt-10">
        <h2 className="label">More tracks</h2>
        <ul className="mt-2 grid gap-px border border-rule bg-rule sm:grid-cols-3">
          {bundle.tracks.map((t) => (
            <li key={t.id} className="bg-paper p-4">
              <p className="text-lg">{t.id === "liturgy" || t.id === "hymns" ? <Link href={`/${t.id}/`}>{t.title}</Link> : t.title}</p>
              <p className="label">{settings.preview && t.note ? t.note : "In preparation"}</p>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-10 label">
        <Link href="/about/">About and credits</Link>
      </p>
    </div>
  );
}
