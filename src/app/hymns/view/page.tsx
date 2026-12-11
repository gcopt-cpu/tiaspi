"use client";
/** One hymn, line by line: Coptic as on tasbeha.org, its English, and (reviewers only) the site's own Latin spelling. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchHymn, useBundle } from "@/lib/content";
import type { Hymn } from "@/lib/content-types";
import { spokenLabel } from "@/lib/content";
import { StatusFlag } from "@/components/Status";
import { Listen } from "@/components/Audio";

const CHURCH_CREDIT = "Text: tasbeha.org, St. Mark Coptic Orthodox Church, Jersey City, NJ";

export default function HymnView() {
  const { bundle, preview } = useBundle();
  const [hymn, setHymn] = useState<Hymn | null | undefined>(undefined);
  const [latin, setLatin] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    fetchHymn(id).then(setHymn);
  }, []);
  if (hymn === undefined || !bundle) return <div className="page label">Loading</div>;
  if (!hymn)
    return (
      <div className="page">
        <p>This hymn is not available.</p>
        <p className="mt-4"><Link href="/hymns/">Back to the hymns</Link></p>
      </div>
    );
  const paras = [...new Set(hymn.lines.map((l) => l.para))];
  return (
    <div className="page">
      <p className="label">
        <Link href="/hymns/" className="underline">Hymns</Link> · {hymn.categories.join(" · ")}
      </p>
      <h1 className="mt-2 text-3xl">
        {hymn.title_en} <StatusFlag status={hymn.review_status} />
      </h1>
      {hymn.title_cop && (
        <p lang="cop" className="cop-lesson mt-1" aria-label={spokenLabel(hymn.title_cop, bundle.letters)}>
          {hymn.title_cop}
        </p>
      )}
      <Listen bundle={bundle} targetId={hymn.id} />
      {preview && (
        <label className="label mt-3 flex items-center gap-2">
          <input type="checkbox" checked={latin} onChange={(e) => setLatin(e.target.checked)} />
          Show tasbeha.org&apos;s Latin spelling (reviewers only, not yet checked as a pronunciation guide)
        </label>
      )}
      {preview && hymn.flags.length > 0 && <p className="mt-3 rubric">Check before approving: {hymn.flags.join("; ")}</p>}
      <div className="mt-6 grid gap-6">
        {paras.map((p) => (
          <div key={p} className="grid gap-3">
            {hymn.lines.filter((l) => l.para === p).map((l, i) => (
              <div key={i}>
                <p lang="cop" className="cop-lesson leading-relaxed" aria-label={spokenLabel(l.coptic, bundle.letters)}>
                  {l.coptic}
                </p>
                {latin && l.translit && <p className="label">{l.translit}</p>}
                <p className="italic">{l.english}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="label mt-8">
        {CHURCH_CREDIT}, used with the church&apos;s permission. <a href={hymn.url} className="underline">This hymn on tasbeha.org</a>
      </p>
      {hymn.provenance && <p className="label">On tasbeha.org: {hymn.provenance}</p>}
    </div>
  );
}
