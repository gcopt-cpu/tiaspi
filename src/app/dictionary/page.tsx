"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useBundle, useDictionary } from "@/lib/content";
import { searchKey } from "@/lib/coptic";
import { Keyboard, insertAt } from "@/components/Keyboard";
import { StatusFlag } from "@/components/Status";

export default function DictionaryPage() {
  const dict = useDictionary();
  const { bundle } = useBundle();
  const [q, setQ] = useState("");
  const [showKbd, setShowKbd] = useState(false);
  const [exact, setExact] = useState(false);
  const names = useMemo(() => new Map((bundle?.letters ?? []).map((l) => [l.small, l.name])), [bundle]);

  const results = useMemo(() => {
    if (!dict || !q.trim()) return [];
    const coptic = /[Ⲁ-⳿Ϣ-ϯ]/.test(q);
    if (coptic) {
      const k = searchKey(q, exact ? { ignoreJinkim: false, ignoreOverlines: false } : {});
      const keyOf = (s: string) => searchKey(s, exact ? { ignoreJinkim: false, ignoreOverlines: false } : {});
      return dict.filter((e) => e.forms.some((f) => keyOf(f).startsWith(k))).slice(0, 50);
    }
    const t = q.trim().toLowerCase();
    const re = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    return dict.filter((e) => e.gloss_en.some((g) => re.test(g.toLowerCase()))).slice(0, 50);
  }, [dict, q, exact]);

  return (
    <div className="page">
      <h1 className="text-3xl">Dictionary</h1>
      <p className="mt-1 text-ink-2">Search Bohairic words in Coptic letters or in English.</p>
      <div className="mt-5 flex gap-2">
        <label className="sr-only" htmlFor="q">
          Search
        </label>
        <input
          id="q"
          value={q}
          onChange={(e) => setQ(e.target.value.normalize("NFC"))}
          placeholder="Search in English or Coptic"
          className="min-h-12 flex-1 border-[1.5px] border-ink bg-paper px-3 text-xl"
          autoComplete="off"
          lang={/[Ⲁ-⳿Ϣ-ϯ]/.test(q) ? "cop" : "en"}
        />
        <button type="button" className="btn btn-quiet" aria-expanded={showKbd} onClick={() => setShowKbd(!showKbd)}>
          Coptic keys
        </button>
      </div>
      <label className="label mt-2 flex items-center gap-2">
        <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} /> Match jinkim and overlines exactly
      </label>
      {showKbd && (
        <div className="mt-3">
          <Keyboard onKey={(k) => setQ(insertAt(q, k))} names={names} />
        </div>
      )}
      {dict && dict.length === 0 && <p className="mt-6">No dictionary entries have been approved yet.</p>}
      <ul className="mt-6">
        {results.map((e) => (
          <li key={e.id} className="border-b border-rule py-3">
            <Link href={`/dictionary/entry/?id=${e.tla_id}`} className="flex flex-wrap items-baseline gap-x-4 no-underline">
              <span lang="cop" className="text-2xl text-ink">
                {e.lemma}
              </span>
              <span className="text-ink-2">{e.gloss_en[0] ?? ""}</span>
              <StatusFlag status={e.review_status} />
            </Link>
          </li>
        ))}
      </ul>
      {q && dict && results.length === 0 && <p className="mt-4 text-ink-2">No matches.</p>}
      <p className="label mt-10">Dictionary data: Coptic Dictionary Online (KELLIA), CC BY-SA 4.0.</p>
    </div>
  );
}
