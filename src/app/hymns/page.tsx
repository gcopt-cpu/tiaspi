"use client";
/** Hymns track: texts from tasbeha.org, by permission of St. Mark Coptic Orthodox Church, Jersey City (D-42). */
import Link from "next/link";
import { useMemo, useState } from "react";
import { useBundle, useHymns } from "@/lib/content";
import { StatusFlag } from "@/components/Status";

const CHURCH_CREDIT = "Text: tasbeha.org, St. Mark Coptic Orthodox Church, Jersey City, NJ";

export default function HymnsPage() {
  const hymns = useHymns();
  const { preview } = useBundle();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const cats = useMemo(() => [...new Set((hymns ?? []).map((h) => h.categories[0]).filter(Boolean))].sort(), [hymns]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (hymns ?? []).filter((h) => (!cat || h.categories[0] === cat) && (!s || h.title_en.toLowerCase().includes(s) || h.categories.some((c) => c.toLowerCase().includes(s))));
  }, [hymns, q, cat]);
  if (!hymns) return <div className="page label">Loading</div>;
  return (
    <div className="page">
      <p className="label">Track</p>
      <h1 className="mt-2 text-3xl">Hymns</h1>
      <p className="mt-3 max-w-prose">Read the hymns of the Church line by line, with the meaning of each line.</p>
      <p className="label mt-2">{CHURCH_CREDIT}, used with the church&apos;s permission.</p>
      {hymns.length === 0 ? (
        <p className="mt-6 border border-rule p-4" role="note">
          No hymns have been reviewed yet. They appear here once a reviewer has checked each one against the service books.
        </p>
      ) : (
        <>
          <div className="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="label flex flex-col gap-1">
              Search by English title
              <input className="min-h-12 w-full min-w-0 border-[1.5px] border-ink bg-paper px-3" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <label className="label flex flex-col gap-1">
              Season or service
              <select className="btn btn-quiet w-full min-w-0 text-left" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">All ({hymns.length})</option>
                {cats.map((c) => (
                  <option key={c} value={c}>
                    {c} ({hymns.filter((h) => h.categories[0] === c).length})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ul className="mt-5 divide-y divide-rule border-y border-rule">
            {shown.slice(0, 200).map((h) => (
              <li key={h.id} className="py-3">
                <Link href={`/hymns/view/?id=${encodeURIComponent(h.id)}`} className="text-lg">
                  {h.title_en || h.title_cop}
                </Link>{" "}
                {h.title_cop && (
                  <span lang="cop" className="ml-2">
                    {h.title_cop}
                  </span>
                )}
                <p className="label">
                  {h.categories.join(" · ")} · {h.line_count} lines <StatusFlag status={h.review_status} />
                </p>
                {preview && h.flags.length > 0 && <p className="label rubric">Check: {h.flags.join("; ")}</p>}
              </li>
            ))}
          </ul>
          {shown.length > 200 && <p className="label mt-2">Showing 200 of {shown.length}. Search to narrow the list.</p>}
        </>
      )}
    </div>
  );
}
