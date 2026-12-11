"use client";
import { at } from "@/lib/base";
import { useEffect, useState } from "react";
import type { AudioClip, Bundle, DictEntry, Hymn, HymnSummary, LetterItem } from "./content-types";
import { db, type TakeRow } from "./db";
import { useSettings } from "./settings";

const cache = new Map<string, Promise<unknown>>();
function getJSON<T>(url: string): Promise<T | null> {
  if (!cache.has(url)) cache.set(url, fetch(at(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(url) as Promise<T | null>;
}

/** Learner mode loads approved content only. Reviewer preview loads drafts too (DECISIONS D-18). */
export function useBundle(): { bundle: Bundle | null; preview: boolean; loading: boolean } {
  const [settings] = useSettings();
  const [state, setState] = useState<{ key: string; bundle: Bundle | null } | null>(null);
  const key = settings.preview ? "preview" : "learner";
  useEffect(() => {
    let live = true;
    getJSON<Bundle>(`/content/${key}.json`).then(async (b) => {
      // a learner build has no preview bundle: fall back to learner content
      let bundle = b ?? (key === "preview" ? await getJSON<Bundle>("/content/learner.json") : null);
      if (bundle && bundle.mode === "preview") bundle = { ...bundle, audio: [...bundle.audio, ...(await localTakes())] };
      if (live) setState({ key, bundle });
    });
    return () => {
      live = false;
    };
  }, [key]);
  const bundle = state?.key === key ? state.bundle : null;
  return { bundle, preview: bundle?.mode === "preview", loading: state?.key !== key };
}

const takeUrls = new Map<string, string>();
/** Studio takes kept in this browser, as clips, so reviewers can hear them in lessons (preview only). */
export async function localTakes(): Promise<AudioClip[]> {
  let rows: TakeRow[] = [];
  try {
    rows = await db().takes.toArray();
  } catch {
    return [];
  }
  return rows.map((t) => {
    if (!takeUrls.has(t.id)) takeUrls.set(t.id, URL.createObjectURL(t.wav));
    return {
      id: t.id, target_id: t.target_id, target_kind: t.target_kind, speaker_id: t.speaker_id, system: t.system, speed: t.speed,
      sources: [{ src: takeUrls.get(t.id)!, type: "audio/wav" }], duration: t.duration,
      timing: t.starts ? { id: `timing:${t.id}`, starts: t.starts, review_status: "draft" } : null,
      license: "Studio take, not yet processed", credit: "Studio take", source_id: `speaker:${t.speaker_id}`, review_status: "draft", local: true,
    };
  });
}
export function clipsFor(bundle: Bundle, targetId: string): { normal?: AudioClip; slow?: AudioClip } {
  const sys = "greco_bohairic";
  const of = (speed: AudioClip["speed"]) => {
    const xs = bundle.audio.filter((c) => c.target_id === targetId && c.system === sys && c.speed === speed);
    return xs.find((c) => !c.local) ?? xs[xs.length - 1];
  };
  return { normal: of("normal"), slow: of("slow") };
}

export function useDictionary(): DictEntry[] | null {
  const [settings] = useSettings();
  const [data, setData] = useState<DictEntry[] | null>(null);
  useEffect(() => {
    const k = settings.preview ? "preview" : "learner";
    getJSON<DictEntry[]>(`/content/dictionary-${k}.json`).then(async (d) => setData(d ?? (await getJSON<DictEntry[]>("/content/dictionary-learner.json")) ?? []));
  }, [settings.preview]);
  return data;
}

/** Accessible label: the word spelled out by letter names (no transliteration scheme is sourced yet). */
export function spokenLabel(text: string, letters: LetterItem[]): string {
  const byChar = new Map(letters.flatMap((l) => [[l.small, l.name], [l.capital, l.name]] as [string, string][]));
  const names = [...text].map((c) => byChar.get(c)).filter(Boolean);
  return names.length ? `Coptic: ${names.join(" ")}` : "Coptic text";
}

/** Hymn index for the current mode (D-42). */
export function useHymns(): HymnSummary[] | null {
  const [settings] = useSettings();
  const [data, setData] = useState<{ k: string; xs: HymnSummary[] } | null>(null);
  const k = settings.preview ? "preview" : "learner";
  useEffect(() => {
    getJSON<HymnSummary[]>(`/content/hymns-${k}.json`).then(async (d) => setData({ k, xs: d ?? (await getJSON<HymnSummary[]>("/content/hymns-learner.json")) ?? [] }));
  }, [k]);
  return data?.k === k ? data.xs : null;
}

export const hymnFile = (id: string) => `/content/hymns/${id.replace(/\W/g, "_")}.json`;
export function fetchHymn(id: string): Promise<Hymn | null> {
  return getJSON<Hymn>(hymnFile(id));
}
