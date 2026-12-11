"use client";
import { useBundle } from "@/lib/content";

export default function AboutPage() {
  const { bundle } = useBundle();
  return (
    <div className="page">
      <h1 className="text-3xl">About Tiaspi</h1>
      <p className="mt-3 max-w-prose">
        Tiaspi teaches Bohairic Coptic as it is read and prayed in the Coptic Orthodox Church. Every Coptic word in the app comes from a named source, and nothing reaches learners until a reviewer approves it.
      </p>
      <p className="mt-3 max-w-prose">
        There is no reliable speech recognition for Coptic, so the app never gives you a pronunciation score. When recordings are added, you will hear a real reader and can compare your own recording by ear.
      </p>
      <p className="mt-3 max-w-prose">Your progress stays on this device. There are no ads and no trackers.</p>
      <h2 className="rubric mt-8 text-xl">Sources and credits</h2>
      <ul className="mt-2 space-y-3">
        {(bundle?.sources ?? []).map((s) => (
          <li key={s.id}>
            <p>{s.title}</p>
            <p className="label">
              {s.attribution} Licence: {s.license}.{" "}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.url}
              </a>
            </p>
          </li>
        ))}
      </ul>
      <h2 className="rubric mt-8 text-xl">Fonts</h2>
      <p className="label mt-2">
        Noto Sans Coptic, Literata, Gentium Plus and Source Sans 3, all under the SIL Open Font License 1.1.
      </p>
      <h2 className="rubric mt-8 text-xl">Recordings</h2>
      <p className="label mt-2">No recordings yet.</p>
    </div>
  );
}
