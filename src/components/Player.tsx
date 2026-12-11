"use client";
/**
 * Plays a lesson plan: one exercise at a time, answer buttons within thumb reach, feedback with the
 * correct form and its source after every answer (BRIEF.md 7), FSRS card updates and daily points.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { spokenLabel } from "@/lib/content";
import { db, today } from "@/lib/db";
import { checkAnswer, INTRO_KINDS, type Exercise, type LessonPlan } from "@/lib/lesson";
import { fromStored, newCard, review, toStored } from "@/lib/srs";
import type { Bundle, ConvItem, LetterItem, SentenceItem } from "@/lib/content-types";
import { Keyboard, insertAt } from "@/components/Keyboard";
import { StatusFlag } from "@/components/Status";
import { AudioPlayer, FollowAlong, Listen, ReadAloud } from "@/components/Audio";
import { Initial } from "@/components/Initial";

type Given = string | number[];
const SPEAKER_LABEL = { congregation: "Congregation", priest: "Priest", deacon: "Deacon" } as const;
type Phase = { state: "answering" } | { state: "checked"; correct: boolean };

export function Player({ plan, bundle, title, nextHref }: { plan: LessonPlan; bundle: Bundle; title: string; nextHref?: string }) {
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>({ state: "answering" });
  const [given, setGiven] = useState<Given>("");
  const [right, setRight] = useState(0);
  const [asked, setAsked] = useState(0);
  const [finished, setFinished] = useState(false);
  const ex = plan.exercises[i];
  const total = plan.exercises.length;
  const names = useMemo(() => new Map(bundle.letters.map((l) => [l.small, l.name])), [bundle]);

  async function grade() {
    const ok = checkAnswer(ex, given);
    setPhase({ state: "checked", correct: ok });
    setAsked((a) => a + 1);
    if (ok) setRight((r) => r + 1);
    const ids = ex.kind === "match-pairs" ? ex.pairs.map((p) => p.itemId) : [ex.itemId];
    for (const id of ids) {
      const row = await db().cards.get(id);
      const card = review(row ? fromStored(row.card) : newCard(), ok);
      await db().cards.put({ itemId: id, card: toStored(card), updatedAt: new Date().toISOString() });
    }
    if (ok) {
      const d = today();
      const cur = await db().days.get(d);
      await db().days.put({ day: d, xp: (cur?.xp ?? 0) + 1 });
    }
  }

  async function next() {
    if (i + 1 >= total) {
      if (plan.unitId !== "practice") await db().progress.put({ lessonId: `${plan.unitId}#${plan.index}`, completedAt: new Date().toISOString(), correct: right, total: asked });
      setFinished(true);
      return;
    }
    setI(i + 1);
    setGiven("");
    setPhase({ state: "answering" });
  }

  if (finished) {
    return (
      <div className="page lesson-done">
        <p className="label">{title}</p>
        <h1 className="mt-2 text-3xl">{plan.unitId === "practice" ? "You finished your practice." : "You finished this lesson."}</h1>
        <p className="mt-3">
          {right} of {asked} answers were right the first time. What you missed will come back sooner.
        </p>
        {plan.summary.length > 0 && (
          <p lang="cop" className="cop-lesson mt-6 tracking-[0.12em]" aria-label={`Practised: ${plan.summary.map((t) => spokenLabel(t, bundle.letters)).join("; ")}`}>
            {plan.summary.join("  ")}
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn no-underline">
            Back to the path
          </Link>
          {nextHref && (
            <Link href={nextHref} className="btn btn-quiet no-underline">
              Next lesson
            </Link>
          )}
        </div>
      </div>
    );
  }

  const checked = phase.state === "checked";
  const isIntro = INTRO_KINDS.has(ex.kind);
  const canCheck = Array.isArray(given) ? given.length > 0 : given !== "";

  return (
    <div className="page lesson">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="label no-underline" aria-label="Leave lesson">
          Leave
        </Link>
        <div className="h-1.5 flex-1 bg-rule" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={i} aria-label="Lesson progress">
          <div className="h-full bg-rubric transition-[width]" style={{ width: `${(i / total) * 100}%` }} />
        </div>
        <span className="label">
          {i + 1} / {total}
        </span>
      </div>

      <section className="mt-6 min-h-[18rem]" aria-live="polite">
        <ExerciseView key={ex.id} ex={ex} given={given} setGiven={setGiven} checked={checked} bundle={bundle} names={names} />
      </section>

      {checked && !isIntro && <Feedback ex={ex} correct={phase.correct} bundle={bundle} given={given} />}

      <div className="answer-bar fixed inset-x-0 bottom-0 border-t border-rule bg-paper px-5 py-3">
        <div className="mx-auto flex max-w-[var(--measure)] justify-end">
          {isIntro ? (
            <button className="btn w-full sm:w-auto" onClick={next}>
              Continue
            </button>
          ) : checked ? (
            <button className="btn w-full sm:w-auto" onClick={next} autoFocus>
              {i + 1 >= total ? "Finish" : "Continue"}
            </button>
          ) : (
            <button className="btn w-full sm:w-auto" onClick={grade} disabled={!canCheck}>
              Check
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Marked({ text, at, className = "", label }: { text: string; at: (g: string, k: number) => boolean; className?: string; label?: string }) {
  const gs: string[] = [];
  for (const ch of text) {
    if (/[̀̄̅︤-︦]/.test(ch) && gs.length) gs[gs.length - 1] += ch;
    else gs.push(ch);
  }
  return (
    <span lang="cop" className={className} aria-label={label}>
      {gs.map((g, k) => (
        <span key={k} className={at(g, k) ? "rubric" : undefined}>
          {g}
        </span>
      ))}
    </span>
  );
}

function SentenceLine({ s, highlight, letters, blank }: { s: SentenceItem; highlight?: string; letters: LetterItem[]; blank?: number }) {
  return (
    <figure className="mt-4">
      <p lang="cop" className="text-2xl leading-relaxed" aria-label={blank === undefined ? spokenLabel(s.text, letters) : "Sentence with a gap"}>
        {s.groups.map((g, k) => (
          <span key={k}>
            {k > 0 && " "}
            {blank === k ? (
              <span className="inline-block min-w-[4ch] border-b-2 border-rubric" >
                <span className="sr-only">blank</span>
                &nbsp;
              </span>
            ) : (
              <span className={g === highlight ? "rubric" : undefined}>{g}</span>
            )}
          </span>
        ))}
      </p>
      <figcaption className="mt-1 italic">{s.translation_en}</figcaption>
    </figure>
  );
}

function ExerciseView({ ex, given, setGiven, checked, bundle, names }: { ex: Exercise; given: Given; setGiven: (g: Given) => void; checked: boolean; bundle: Bundle; names: Map<string, string> }) {
  const letters = bundle.letters;
  const result = (opt: string) => (!checked || !("answer" in ex) ? undefined : opt === ex.answer ? "right" : opt === given ? "wrong" : undefined);
  switch (ex.kind) {
    case "intro":
      return (
        <div>
          <p className="label">New letter</p>
          <div className="mt-3 flex items-center gap-6">
            <Initial letter={ex.letter.capital} label={`Capital ${ex.letter.name}`} />
            <p lang="cop" className="cop-hero" aria-label={`Small ${ex.letter.name}`}>
              {ex.letter.small}
            </p>
          </div>
          <h1 className="mt-4 text-3xl">
            {ex.letter.name} <StatusFlag status={ex.letter.review_status} />
          </h1>
          <p className="label mt-1">
            {ex.letter.review_status !== "approved" && `${ex.letter.codepoint} · `}
            {ex.letter.origin === "demotic" ? "one of the seven letters from Demotic" : "from the Greek alphabet"}
          </p>
          <p className="mt-4">{ex.letter.sound ? `Sound: ${ex.letter.sound}` : "Sound: waiting for the pronunciation reviewer."}</p>
          <Listen bundle={bundle} targetId={ex.letter.id} />
          {ex.word && (
            <div className="mt-6 border-t border-rule pt-4">
              <p className="label">In a word from the Bohairic Bible</p>
              <Marked text={ex.word.text} at={(g) => g === ex.letter.small} className="cop-lesson" label={spokenLabel(ex.word.text, letters)} />
              {ex.word.gloss_short && <p className="italic">{ex.word.gloss_short}</p>}
            </div>
          )}
        </div>
      );
    case "word-intro":
      return (
        <div>
          <p className="label">New word</p>
          <p lang="cop" className="cop-hero mt-2" aria-label={spokenLabel(ex.word.text, letters)}>
            {ex.word.text}
          </p>
          <h1 className="mt-2 text-2xl">
            {ex.word.gloss_en} <StatusFlag status={ex.word.review_status} />
          </h1>
          <p className="label mt-1">
            Spelled {[...ex.word.text].map((c) => names.get(c) ?? c).join(", ")}
          </p>
          <Listen bundle={bundle} targetId={ex.word.id} />
          {ex.sentence && (
            <div className="mt-5 border-t border-rule pt-3">
              <p className="label">In a sentence</p>
              <SentenceLine s={ex.sentence} highlight={ex.word.text} letters={letters} />
            </div>
          )}
        </div>
      );
    case "mark-intro":
      return (
        <div>
          <p className="label">{ex.mark.mark === "jinkim" ? "The jinkim" : "The overline"}</p>
          <Marked text={ex.mark.text} at={(_, k) => ex.mark.mark_indices.includes(k)} className="cop-hero mt-2 block" label={spokenLabel(ex.mark.text, letters)} />
          {ex.mark.mark === "jinkim" ? (
            <p className="mt-3 max-w-prose">The small stroke above a letter is the jinkim. It appears over many words in church books. How it changes the way a word is read will be explained once the pronunciation reviewer has approved it.</p>
          ) : (
            <p className="mt-3 max-w-prose">A line over letters marks an abbreviation in church books, for example a holy name written short. How to read each one will be added once a reviewer has approved it.</p>
          )}
          <Listen bundle={bundle} targetId={ex.mark.id} />
          <p className="label mt-2">This written word appears {ex.mark.count} times in the Bohairic texts used here.</p>
          {ex.sentence && <SentenceLine s={ex.sentence} highlight={ex.mark.text} letters={letters} />}
        </div>
      );
    case "read-aloud":
      return (
        <div>
          <p className="label">Read it aloud</p>
          <ReadAloud clip={ex.clip} text={ex.text} letters={letters} />
        </div>
      );
    case "follow-along":
      return (
        <div>
          <p className="label">Listen and follow, then say it</p>
          <FollowAlong clip={ex.clip} groups={ex.groups} letters={letters} translation={ex.translation} />
        </div>
      );
    case "line-intro":
      return (
        <div>
          <p className="label">
            <span className="rubric">{SPEAKER_LABEL[ex.line.speaker]}</span> · {ex.line.section_en}
          </p>
          {ex.clip?.timing ? (
            <FollowAlong clip={ex.clip} groups={ex.line.groups} letters={letters} translation={ex.line.meaning_en} />
          ) : (
            <>
              <p lang="cop" className="cop-lesson mt-2" aria-label={spokenLabel(ex.line.text, letters)}>
                {ex.line.text}
              </p>
              <p className="mt-2 italic">{ex.line.meaning_en}</p>
              <Listen bundle={bundle} targetId={ex.line.id} />
            </>
          )}
          <p className="label mt-2">
            Said {ex.line.times_said === 1 ? "once" : `${ex.line.times_said} times`} in the liturgy <StatusFlag status={ex.line.review_status} />
          </p>
        </div>
      );
    case "line-meaning":
      return (
        <div>
          <p className="label">What does this response mean?</p>
          <p lang="cop" className="cop-lesson mt-2" aria-label={spokenLabel(ex.line.text, letters)}>
            {ex.line.text}
          </p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} />
        </div>
      );
    case "conv-tip":
      return (
        <div>
          <p className="label">
            Lesson {ex.unit.lesson}
            {ex.unit.section && ` · ${ex.unit.section}`}
          </p>
          <h1 className="mt-2 text-3xl">
            {ex.unit.title} <StatusFlag status={ex.unit.review_status} />
          </h1>
          {ex.unit.subtitle && <p className="mt-1 italic">{ex.unit.subtitle}</p>}
          {ex.unit.goal && <p className="mt-3">You will be able to: {ex.unit.goal}</p>}
          {ex.unit.letters.length > 0 && (
            <div className="mt-4 border-t border-rule pt-3">
              <p className="label">New letters. Sounds as tasbeha.org gives them, waiting for the pronunciation reviewer.</p>
              <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                {ex.unit.letters.map((l) => (
                  <li key={l.shape}>
                    <span lang="cop" className="text-2xl">
                      {l.shape}
                    </span>{" "}
                    {l.name}: {l.sound}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ex.unit.learn.map((t, k) => (
            <p key={k} className="mt-3 max-w-prose">
              {t}
            </p>
          ))}
          {ex.unit.church.map((t, k) => (
            <p key={k} className="mt-3 max-w-prose border-l-4 border-gold pl-3">
              <span className="rubric">In church. </span>
              {t}
            </p>
          ))}
          <p className="label mt-4">
            From the <a href={ex.unit.url}>Learn Coptic course on tasbeha.org</a>, St. Mark Coptic Orthodox Church, Jersey City
          </p>
        </div>
      );
    case "conv-intro":
      return (
        <div>
          <p className="label">{ex.item.kind === "phrase" ? "New phrase" : "New word"}</p>
          <p lang="cop" className={`${ex.item.kind === "phrase" ? "cop-lesson" : "cop-hero"} mt-2`} aria-label={spokenLabel(ex.item.text, letters)}>
            {ex.item.text}
          </p>
          <h1 className="mt-2 text-2xl">
            {ex.item.en} <StatusFlag status={ex.item.review_status} />
          </h1>
          <ConvReading item={ex.item} />
          <Listen bundle={bundle} targetId={ex.item.id} />
          {ex.item.note && <p className="mt-4 max-w-prose text-ink-2">{ex.item.note}</p>}
        </div>
      );
    case "conv-meaning":
      return (
        <div>
          <p className="label">What does this mean?</p>
          <p lang="cop" className="cop-lesson mt-2" aria-label={spokenLabel(ex.item.text, letters)}>
            {ex.item.text}
          </p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} />
        </div>
      );
    case "conv-pick":
      return (
        <div>
          <p className="label">How do you say this in Coptic?</p>
          <p className="mt-2 text-2xl">{ex.item.en}</p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic labelOf={(o) => spokenLabel(o, letters)} />
        </div>
      );
    case "conv-build":
      return <BuildSentence prompt={ex.item.en} bank={ex.bank} answer={ex.answer} given={typeof given === "string" ? given : ""} setGiven={setGiven} checked={checked} letters={letters} />;
    case "conv-reply":
      return (
        <div>
          <p className="label">Someone says to you</p>
          <p lang="cop" className="cop-lesson mt-2" aria-label={spokenLabel(ex.prompt.text, letters)}>
            {ex.prompt.text}
          </p>
          <p className="italic">{ex.prompt.en}</p>
          <p className="label mt-5">Pick your reply</p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic labelOf={(o) => spokenLabel(o, letters)} />
        </div>
      );
    case "conv-type": {
      const val = typeof given === "string" ? given : "";
      return (
        <div>
          <p className="label">Write this in Coptic</p>
          <p className="mt-2 text-2xl">{ex.item.en}</p>
          <output lang="cop" className="cop-lesson mt-3 block min-h-[1.6em] border-b-2 border-ink px-2" aria-label="Your answer">
            {val}
          </output>
          {!checked && (
            <div className="mt-4">
              <Keyboard onKey={(k) => setGiven(insertAt(val, k))} names={names} />
            </div>
          )}
        </div>
      );
    }
    case "conv-translate":
      return <BuildSentence prompt={ex.item.text} promptCoptic bank={ex.bank} answer={ex.answer} given={typeof given === "string" ? given : ""} setGiven={setGiven} checked={checked} letters={letters} />;
    case "letter-name":
      return (
        <div>
          <p className="label">What is this letter called?</p>
          <p lang="cop" className="cop-hero mt-2" aria-label="The letter to name">
            {ex.letter.small}
          </p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} />
        </div>
      );
    case "case-pair":
      return (
        <div>
          <p className="label">Pick the small form of this capital</p>
          <p lang="cop" className="cop-hero mt-2" aria-label="Capital letter">
            {ex.letter.capital}
          </p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic names={names} />
        </div>
      );
    case "name-letter":
      return (
        <div>
          <p className="label">Which letter is this?</p>
          <p className="mt-2 text-4xl">{ex.letter.name}</p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic names={names} hideNames />
        </div>
      );
    case "word-meaning":
      return (
        <div>
          <p className="label">What does this word mean?</p>
          <p lang="cop" className="cop-hero mt-2" aria-label={spokenLabel(ex.word.text, letters)}>
            {ex.word.text}
          </p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} />
        </div>
      );
    case "dict-meaning":
      return (
        <div>
          <p className="label">A word you saved. What does it mean?</p>
          <p lang="cop" className="cop-hero mt-2" aria-label={spokenLabel(ex.entry.lemma, letters)}>
            {ex.entry.lemma}
          </p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} />
        </div>
      );
    case "meaning-word":
      return (
        <div>
          <p className="label">Which word means</p>
          <p className="mt-2 text-3xl">{ex.word.gloss_short}</p>
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic labelOf={(o) => spokenLabel(o, letters)} />
        </div>
      );
    case "listen-pick":
      return (
        <div>
          <p className="label">Listen and pick the word you hear</p>
          <AudioPlayer normal={ex.clip} label="Listen" />
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic labelOf={(o) => spokenLabel(o, letters)} />
        </div>
      );
    case "fill-gap":
      return (
        <div>
          <p className="label">Fill in the missing word</p>
          <SentenceLine s={ex.sentence} blank={checked ? undefined : ex.gap} highlight={checked ? ex.answer : undefined} letters={letters} />
          <Options options={ex.options} given={given} setGiven={setGiven} checked={checked} result={result} coptic labelOf={(o) => spokenLabel(o, letters)} />
        </div>
      );
    case "match-pairs":
      return <MatchPairs ex={ex} setGiven={setGiven} checked={checked} letters={letters} />;
    case "build-sentence":
      return <BuildSentence prompt={ex.sentence.translation_en} bank={ex.bank} answer={ex.answer} given={typeof given === "string" ? given : ""} setGiven={setGiven} checked={checked} letters={letters} />;
    case "spot-letter":
    case "spot-mark": {
      const sel = Array.isArray(given) ? given : [];
      const parts = ex.kind === "spot-letter" ? [...ex.word.text] : ex.graphemes;
      const prompt = ex.kind === "spot-letter" ? `Tap every ${ex.letter.name} in this word` : `Tap each letter that carries ${ex.mark.mark === "jinkim" ? "a jinkim" : "an overline"}`;
      return (
        <div>
          <p className="label">{prompt}</p>
          {ex.kind === "spot-letter" && (
            <p lang="cop" className="mt-1 text-xl text-ink-2" aria-hidden="true">
              {ex.letter.small}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-1" role="group" aria-label="Letters of the word">
            {parts.map((c, k) => {
              const on = sel.includes(k);
              const res = checked ? (ex.answer.includes(k) ? "right" : on ? "wrong" : undefined) : undefined;
              return (
                <button
                  key={k}
                  type="button"
                  className="choice cop-lesson min-w-[3.25rem]"
                  aria-pressed={on}
                  data-result={res}
                  disabled={checked}
                  onClick={() => setGiven(on ? sel.filter((x) => x !== k) : [...sel, k])}
                  aria-label={`Letter ${k + 1}: ${names.get([...c][0]) ?? ""}`}
                >
                  <span lang="cop">{c}</span>
                </button>
              );
            })}
          </div>
          {ex.kind === "spot-letter" && ex.word.gloss_short && checked && <p className="mt-3 italic">{ex.word.gloss_short}</p>}
        </div>
      );
    }
    case "type-letter": {
      const val = typeof given === "string" ? given : "";
      return (
        <div>
          <p className="label">Type this letter with the keyboard</p>
          <p className="mt-2 text-4xl">{ex.letter.name}</p>
          <output lang="cop" className="cop-hero mt-3 block min-h-[1.6em] border-b-2 border-ink px-2" aria-label="Your answer">
            {val}
          </output>
          {!checked && (
            <div className="mt-4">
              <Keyboard onKey={(k) => setGiven(insertAt(val, k))} names={names} />
            </div>
          )}
        </div>
      );
    }
  }
}

function MatchPairs({ ex, setGiven, checked, letters }: { ex: Extract<Exercise, { kind: "match-pairs" }>; setGiven: (g: Given) => void; checked: boolean; letters: LetterItem[] }) {
  const [left, setLeft] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  // English column in a fixed order that differs from the Coptic column: sorted alphabetically
  const english = useMemo(() => [...ex.pairs].sort((a, b) => a.english.localeCompare(b.english)), [ex.pairs]);
  function pick(rightId: string) {
    if (!left) return;
    if (left === rightId) {
      const d = [...done, left];
      setDone(d);
      setLeft(null);
      setWrong(null);
      if (d.length === ex.pairs.length) setGiven(mistakes === 0 ? "all" : "with-mistakes");
    } else {
      setMistakes(mistakes + 1);
      setWrong(rightId);
    }
  }
  return (
    <div>
      <p className="label">{ex.pairs.some((p) => p.coptic.includes(" ")) ? "Match each phrase to its meaning" : "Match each word to its meaning"}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-2" role="group" aria-label="Coptic words">
          {ex.pairs.map((p) => (
            <button key={p.itemId} type="button" className="choice cop-lesson" aria-pressed={left === p.itemId} disabled={checked || done.includes(p.itemId)} data-result={done.includes(p.itemId) ? "right" : undefined} onClick={() => setLeft(p.itemId)} aria-label={spokenLabel(p.coptic, letters)}>
              <span lang="cop">{p.coptic}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2" role="group" aria-label="Meanings">
          {english.map((p) => (
            <button key={p.itemId} type="button" className="choice" disabled={checked || done.includes(p.itemId) || !left} data-result={done.includes(p.itemId) ? "right" : wrong === p.itemId ? "wrong" : undefined} onClick={() => pick(p.itemId)}>
              {p.english}
            </button>
          ))}
        </div>
      </div>
      <p className="label mt-2">{left ? "Now tap its meaning." : done.length === ex.pairs.length ? "All matched." : "Tap a Coptic word first."}</p>
    </div>
  );
}

function ConvReading({ item }: { item: ConvItem }) {
  return item.read ? (
    <p className="label mt-1">
      Reading on tasbeha.org: <span className="normal-case">{item.read}</span> (waiting for the pronunciation reviewer)
    </p>
  ) : null;
}

function BuildSentence({ prompt, bank, answer, given, setGiven, checked, letters, promptCoptic = false }: { prompt: string; bank: string[]; answer: string; given: string; setGiven: (g: Given) => void; checked: boolean; letters: LetterItem[]; promptCoptic?: boolean }) {
  const tilesCoptic = !promptCoptic;
  const [used, setUsed] = useState<number[]>([]);
  const words = answer.split(" ").length;
  const update = (u: number[]) => {
    setUsed(u);
    setGiven(u.length >= words ? u.map((k) => bank[k]).join(" ") : "");
  };
  const tile = (g: string) => (tilesCoptic ? <span lang="cop">{g}</span> : g);
  const tileClass = `choice px-3 ${tilesCoptic ? "cop-lesson" : "text-lg"}`;
  const label = (g: string) => (tilesCoptic ? spokenLabel(g, letters) : g);
  return (
    <div>
      <p className="label">{promptCoptic ? "Translate this into English" : "Put the words in order"}</p>
      {promptCoptic ? (
        <p lang="cop" className="cop-lesson mt-2" aria-label={spokenLabel(prompt, letters)}>
          {prompt}
        </p>
      ) : (
        <p className="mt-2 text-xl italic">{prompt}</p>
      )}
      <div className="mt-4 flex min-h-[4.5rem] flex-wrap gap-2 border-b-2 border-ink pb-2" role="group" aria-label="Your sentence">
        {used.map((k) => (
          <button key={k} type="button" className={tileClass} disabled={checked} onClick={() => update(used.filter((x) => x !== k))} aria-label={`Remove ${label(bank[k])}`}>
            {tile(bank[k])}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Word bank">
        {bank.map((g, k) => (
          <button key={k} type="button" className={tileClass} disabled={checked || used.includes(k)} onClick={() => update([...used, k])} aria-label={label(g)}>
            {tile(g)}
          </button>
        ))}
      </div>
      {checked && given !== answer && !promptCoptic && (
        <p lang="cop" className="mt-3 text-2xl" aria-label={`Correct order: ${spokenLabel(answer, letters)}`}>
          {answer}
        </p>
      )}
    </div>
  );
}

function Options({
  options, given, setGiven, checked, result, coptic = false, names, hideNames = false, labelOf,
}: {
  options: string[];
  given: Given;
  setGiven: (g: string) => void;
  checked: boolean;
  result: (o: string) => "right" | "wrong" | undefined;
  coptic?: boolean;
  names?: Map<string, string>;
  hideNames?: boolean;
  labelOf?: (o: string) => string;
}) {
  return (
    <div className="options mt-6 grid grid-cols-2 gap-2" role="group" aria-label="Answers">
      {options.map((o, k) => (
        <button
          key={o}
          type="button"
          className={`choice ${coptic ? "cop-lesson" : "text-lg"}`}
          aria-pressed={given === o}
          data-result={result(o)}
          disabled={checked}
          onClick={() => setGiven(o)}
          aria-label={labelOf ? `Option ${k + 1}: ${labelOf(o)}` : coptic && !hideNames ? `Option ${k + 1}: ${names?.get(o) ?? ""}` : coptic ? `Option ${k + 1}` : undefined}
        >
          {coptic ? <span lang="cop">{o}</span> : o}
        </button>
      ))}
    </div>
  );
}

function Feedback({ ex, correct, bundle, given }: { ex: Exercise; correct: boolean; bundle: Bundle; given?: Given }) {
  const src = (id: string) => (id.startsWith("reviewer:") ? `reviewer ${id.slice(9)}` : bundle.sources.find((s) => s.id === id)?.short_credit ?? id);
  const letters = bundle.letters;
  let body: React.ReactNode = null;
  let credit = "";
  if ("letter" in ex) {
    const l = ex.letter;
    body = (
      <p className="mt-1">
        <span lang="cop" className="text-3xl" aria-label={l.name}>
          {l.capital} {l.small}
        </span>{" "}
        is {l.name}.
      </p>
    );
    credit = `letter name from ${src(l.name_source_id)}`;
    if (ex.kind === "spot-letter") credit += `; word from ${src(ex.word.source_id)}${ex.word.dictionary_id ? `; meaning from ${src("src-cdo")}` : ""}`;
  } else if ("word" in ex) {
    body = (
      <p className="mt-1">
        <span lang="cop" className="text-3xl" aria-label={spokenLabel(ex.word.text, letters)}>
          {ex.word.text}
        </span>
        : {ex.word.gloss_en}
      </p>
    );
    credit = `word from ${src(ex.word.source_id)}; meaning from ${src("src-cdo")}`;
    if (ex.kind === "fill-gap") credit += `; sentence: ${ex.sentence.credit}, text ${ex.sentence.text_source}`;
  } else if (ex.kind === "conv-meaning" || ex.kind === "conv-pick" || ex.kind === "conv-build" || ex.kind === "conv-type" || ex.kind === "conv-translate") {
    body = (
      <>
        <p className="mt-1">
          <span lang="cop" className="text-3xl" aria-label={spokenLabel(ex.item.text, letters)}>
            {ex.item.text}
          </span>
          : {ex.item.en}
        </p>
        <ConvReading item={ex.item} />
        {ex.kind === "conv-type" && correct && typeof given === "string" && given.normalize("NFC") !== ex.answer && (
          <p className="mt-1">Your letters are right. Copy the capitals and marks as shown here.</p>
        )}
      </>
    );
    credit = `${src(ex.item.source_id)}, Learn Coptic lesson ${ex.item.lesson}`;
  } else if (ex.kind === "conv-reply") {
    body = (
      <>
        <p className="mt-1">
          <span lang="cop" className="text-3xl" aria-label={spokenLabel(ex.reply.text, letters)}>
            {ex.reply.text}
          </span>
          : {ex.reply.en}
        </p>
        <p className="mt-1">{ex.why}</p>
      </>
    );
    credit = `${src(ex.reply.source_id)}, Learn Coptic lesson ${ex.reply.lesson}`;
  } else if (ex.kind === "line-meaning") {
    body = <p className="mt-1">{ex.line.meaning_en}</p>;
    credit = src(ex.line.source_id);
  } else if (ex.kind === "match-pairs") {
    body = (
      <ul className="mt-1">
        {ex.pairs.map((p) => (
          <li key={p.itemId}>
            <span lang="cop" className="text-xl">
              {p.coptic}
            </span>
            : {p.english}
          </li>
        ))}
      </ul>
    );
    credit = ex.pairs[0]?.itemId.startsWith("conv:") ? `${src("src-tasbeha")}, Learn Coptic` : `words from ${src("src-scriptorium")}; meanings from ${src("src-cdo")}`;
  } else if (ex.kind === "build-sentence") {
    body = (
      <p lang="cop" className="mt-1 text-2xl" aria-label={spokenLabel(ex.sentence.text, letters)}>
        {ex.sentence.text}
      </p>
    );
    credit = `${ex.sentence.credit}; ${src(ex.sentence.source_id)}; text ${ex.sentence.text_source}`;
  } else if (ex.kind === "spot-mark") {
    body = (
      <p className="mt-1">
        <Marked text={ex.mark.text} at={(_, k) => ex.mark.mark_indices.includes(k)} className="text-3xl" label={spokenLabel(ex.mark.text, letters)} />
      </p>
    );
    credit = `word from ${src(ex.mark.source_id)}`;
  } else if (ex.kind === "dict-meaning") {
    body = (
      <p className="mt-1">
        <span lang="cop" className="text-3xl">
          {ex.entry.lemma}
        </span>
        : {ex.entry.gloss_en.join("; ")}
      </p>
    );
    credit = src(ex.entry.source_id);
  }
  return (
    <div className={`feedback mt-6 border-l-4 pl-4 ${correct ? "border-ok" : "border-rubric"}`} role="status">
      <p className="text-xl">{correct ? "Right." : "Not quite."}</p>
      {body}
      <p className="label mt-2">Sound and recording: waiting for review.</p>
      <p className="label mt-1">Source: {credit}</p>
    </div>
  );
}
