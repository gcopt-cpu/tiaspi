"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { newCard, toStored } from "@/lib/srs";
import { useSearchParams } from "next/navigation";
import { useBundle, useDictionary, spokenLabel } from "@/lib/content";
import { AudioComing, StatusFlag } from "@/components/Status";
import { Ornament } from "@/components/Ornament";

function crumLink(ref: string, tla: string): string | null {
  const m = ref.match(/^CD (\d+)/);
  return m ? `https://coptot.manuscriptroom.com/crum-coptic-dictionary/?docID=800000&pageID=${m[1]}&tla=${tla}` : null;
}

function Entry() {
  const id = useSearchParams().get("id");
  const dict = useDictionary();
  const { bundle } = useBundle();
  const savedRow = useLiveQuery(() => (id ? db().cards.get(`dict:${id}`) : undefined), [id]);
  if (!dict) return <div className="page label">Loading</div>;
  const e = dict.find((x) => x.tla_id === id);
  if (!e)
    return (
      <div className="page">
        <p>This entry is not available.</p>
        <Link href="/dictionary/">Back to the dictionary</Link>
      </div>
    );
  return (
    <article className="page entry">
      <p className="label">
        <Link href="/dictionary/">Dictionary</Link>
      </p>
      <header className="mt-3">
        <h1 lang="cop" className="cop-hero" aria-label={spokenLabel(e.lemma, bundle?.letters ?? [])}>
          {e.lemma}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-3">
          <span className="italic">
            {e.pos}
            {e.gender ? ` ${e.gender}` : ""}
          </span>
          {e.greek_origin && <span className="label border border-rule px-2">From Greek</span>}
          <StatusFlag status={e.review_status} />
        </p>
      </header>
      <div className="mt-4">
        {savedRow ? (
          <p className="label">In your review deck.</p>
        ) : (
          <button type="button" className="btn btn-quiet" onClick={() => db().cards.put({ itemId: `dict:${e.tla_id}`, card: toStored(newCard()), updatedAt: new Date().toISOString() })}>
            Save to my review deck
          </button>
        )}
      </div>
      <Ornament className="my-6" />
      <section>
        <h2 className="label rubric">Meaning</h2>
        <ol className="mt-2 list-decimal pl-6 text-lg">
          {e.gloss_en.map((g, k) => (
            <li key={k}>{g}</li>
          ))}
        </ol>
      </section>
      {e.forms.length > 1 && (
        <section className="mt-6">
          <h2 className="label rubric">Bohairic forms</h2>
          <p lang="cop" className="mt-1 text-2xl">
            {e.forms.join(" · ")}
          </p>
        </section>
      )}
      {e.example_ids.length > 0 && (
        <section className="mt-6">
          <h2 className="label rubric">Examples</h2>
          {e.example_ids.map((sid) => {
            const s = bundle?.sentences.find((x) => x.id === sid);
            return s ? (
              <figure key={sid} className="mt-2">
                <p lang="cop" className="text-2xl leading-relaxed" aria-label={spokenLabel(s.text, bundle?.letters ?? [])}>
                  {s.text}
                </p>
                <figcaption className="italic">{s.translation_en}</figcaption>
                <p className="label">
                  {s.credit}. Coptic Scriptorium, CC BY 4.0; text: {s.text_source}. <StatusFlag status={s.review_status} />
                </p>
              </figure>
            ) : null;
          })}
        </section>
      )}
      <section className="mt-6">
        <h2 className="label rubric">Pronunciation</h2>
        <p className="mt-1">Waiting for the pronunciation reviewer.</p>
        <AudioComing />
      </section>
      <section className="mt-6">
        <h2 className="label rubric">References</h2>
        <ul className="mt-1">
          <li>
            <a href={e.url} rel="noreferrer" target="_blank">
              Coptic Dictionary Online entry {e.tla_id}
            </a>
          </li>
          {e.crum.map((c) => {
            const href = crumLink(c, e.tla_id);
            return <li key={c}>{href ? <a href={href} rel="noreferrer" target="_blank">Crum, A Coptic Dictionary, {c.replace("CD ", "page ")}</a> : c}</li>;
          })}
        </ul>
      </section>
      <footer className="label mt-10 border-t border-rule pt-3">
        Coptic Dictionary Online, ed. by KELLIA, https://coptic-dictionary.org (accessed 2026-12-11). Comprehensive Coptic Lexicon v1.2, BBAW and DDGLC. Licence CC BY-SA 4.0.
      </footer>
    </article>
  );
}

export default function EntryPage() {
  return (
    <Suspense fallback={<div className="page label">Loading</div>}>
      <Entry />
    </Suspense>
  );
}
