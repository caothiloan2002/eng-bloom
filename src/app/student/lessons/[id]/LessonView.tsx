"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LessonData } from "@/lib/lesson-schema";
import { scriptText, tracks } from "@/lib/script";
import { wordCards } from "@/lib/srs";
import { lessonSteps, PART_LABEL, type Part } from "@/lib/steps";
import { LessonWindow } from "@/components/LessonWindow";
import { SpeakButton } from "@/components/SpeakButton";
import { AreBuilder, Disappearing, Flashcards, ListenDialogue, OpinionTalk, quiet, Phrases, Quiz, ReadDialogue } from "./activities";
import { PartActive } from "./PartActive";
import type { PastRecording } from "./SpeakTask";

export type Props = {
  lessonId: number;
  data: LessonData;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  activities: Record<string, any>;
  progress: Record<string, { state: string; due: number }>;
  /** Activity types with at least one attempt. */
  tried: string[];
  history: PastRecording[];
  /** Address of each uploaded audio, by track id; a track without one is read by the browser voice. */
  audio: Record<string, string>;
  canRecord: boolean;
  voiceConsent: boolean;
};

const onHash = (f: () => void) => {
  const changed = () => {
    // Tells the Next router about the new hash; otherwise the refresh after a save puts the old one back.
    history.replaceState(null, "", location.href);
    f();
  };
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

/** Flashcards, with the whole list folded under them. */
function Cards({ type, cards, title, lessonId, progress }: Pick<Props, "lessonId" | "progress"> & { type: "flashcards" | "wordcards"; cards: LessonData["chunks"]; title: string }) {
  return (
    <>
      <Flashcards lessonId={lessonId} type={type} chunks={cards} progress={progress} />
      <details>
        <summary>{title}</summary>
        <dl className="ruled">
          {cards.map((c) => (
            <div key={c.id} className="grid gap-x-6 py-3 sm:grid-cols-2">
              <dt><SpeakButton text={c.phrase} className="text-left font-bold" label={`Listen to ${c.phrase}`}>{c.phrase}</SpeakButton></dt>
              <dd>{c.meaning}{c.example && <span className="block text-muted italic">{c.example}</span>}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}

/** One part of the lesson at a time. The address (#opinion) says which, so links and the browser's Back button work. */
export function LessonView(p: Props) {
  const { data: d, activities: a } = p;
  const { steps, next } = lessonSteps(d, Object.keys(a), p.tried);
  const parts = steps.flatMap((s) => s.parts);
  const hash = useSyncExternalStore(onHash, () => location.hash.slice(1), () => "");
  const [first] = useState(next ?? parts[0]); // fixed, so finishing a part does not move the student on by itself
  const now = parts.find((x) => x === hash) ?? first;
  const at = parts.indexOf(now);
  const step = steps.find((s) => s.parts.includes(now));

  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(now);
  useEffect(() => {
    if (shown.current === now) return;
    shown.current = now;
    quiet();
    top.current?.scrollIntoView();
    top.current?.querySelector<HTMLElement>("section:not([hidden]) h2")?.focus({ preventScroll: true });
  }, [now]);

  const rec = { lessonId: p.lessonId, canRecord: p.canRecord, voiceConsent: p.voiceConsent, history: p.history };
  const link = (x: Part) => `#${x}`;
  const nextStep = steps.find((s) => s.parts.includes(parts[at + 1]));

  const heard = tracks(d).filter((t) => p.audio[t.id] || t.dialogue.length);
  const body: Record<Part, React.ReactNode> = {
    quiz: (
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[2fr_3fr]">
        <div className="space-y-6">
        {d.thisOrThat.length > 0 && (
          <details>
            <summary>Warm up first: this or that?</summary>
            <ul className="list-disc space-y-1 pb-3 pl-6">{d.thisOrThat.map((q, i) => <li key={i}>{q}</li>)}</ul>
          </details>
        )}
        {heard.map((t, i) => (
          <section key={t.id} aria-label={`Audio ${i + 1}`} className="space-y-2">
            {heard.length > 1 && <h3>Audio {i + 1}</h3>}
            {p.audio[t.id] ? <audio src={p.audio[t.id]} controls className="w-full" onPlay={(e) => quiet(e.currentTarget)} /> : <ListenDialogue dialogue={t.dialogue} />}
            {t.dialogue.length > 0 && (
              <details>
                <summary>Show script</summary>
                <pre className="font-sans whitespace-pre-wrap pb-3">{scriptText(t.dialogue)}</pre>
                {i === 0 && d.pronunciationNotes.length > 0 && <ul className="list-disc pb-3 pl-6 text-muted">{d.pronunciationNotes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
              </details>
            )}
          </section>
        ))}
        </div>
        <div className="border-rule/60 max-lg:border-t max-lg:pt-5 lg:border-l lg:pl-10">
          {a.quiz ? <Quiz lessonId={p.lessonId} type="quiz" questions={a.quiz.questions} transcript={heard.flatMap((t) => t.dialogue)} /> : <ul className="list-decimal pl-6">{d.listeningQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul>}
        </div>
      </div>
    ),
    flashcards: a.flashcards && <Cards type="flashcards" cards={d.chunks} title="See all chunks" {...p} />,
    chunkquiz: a.chunkquiz && <Quiz lessonId={p.lessonId} type="chunkquiz" questions={a.chunkquiz.questions} />,
    wordcards: a.wordcards && <Cards type="wordcards" cards={wordCards(d.are.keywords)} title="See all words" {...p} />,
    wordquiz: a.wordquiz && <Quiz lessonId={p.lessonId} type="wordquiz" questions={a.wordquiz.questions} />,
    disappearing: a.disappearing && <Disappearing {...rec} levels={a.disappearing.levels} />,
    are: a.are && <AreBuilder {...rec} are={d.are} prompt={d.opinion.prompt} />,
    opinion: a.opinion && <OpinionTalk {...rec} opinion={a.opinion} chunks={d.chunks} meanings={d.are.keywords} />,
    roleplay: (
      <>
        {a.roleplay && (
          <>
            <dl className="ruled [&>div]:py-3 [&_dt]:font-bold">
              <div><dt>Situation</dt><dd>{d.roleplay.context}</dd></div>
              <div><dt>You</dt><dd>{d.roleplay.studentRole}</dd></div>
              <div><dt>Your partner (your teacher or a friend)</dt><dd>{d.roleplay.aiRole}</dd></div>
              {d.roleplay.tasks.length > 0 && <div><dt>What to do</dt><dd><ol className="list-decimal space-y-1 pl-6">{d.roleplay.tasks.map((t, i) => <li key={i}>{t}</li>)}</ol></dd></div>}
              {d.roleplay.starter && <div><dt>You speak first</dt><dd><SpeakButton text={d.roleplay.starter} className="text-left">“{d.roleplay.starter}”</SpeakButton></dd></div>}
            </dl>
            <Phrases title={`Use at least ${d.roleplay.minChunks} of these chunks`} items={d.chunks} heard="" />
          </>
        )}
        {d.upgrades.length > 0 && (
          <div>
            <h3>Sentence upgrade</h3>
            <ul className="ruled">
              {d.upgrades.map((u, i) => (
                <li key={i} className="py-3">
                  <s className="text-muted">{u.before}</s>
                  <div><SpeakButton text={u.after} className="text-left font-bold">{u.after}</SpeakButton></div>
                  {u.note && <span className="text-muted">{u.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </>
    ),
    homework: (
      <>
        <ReadDialogue {...rec} dialogue={d.dialogue} />
        <details>
          <summary>All homework for this lesson</summary>
          <dl className="ruled">{d.homework.map((h, i) => <div key={i} className="py-3"><dt className="font-bold">{h.title}</dt><dd>{h.instructions}</dd></div>)}</dl>
        </details>
      </>
    ),
  };

  return (
    <>
      <div className="night">
        <div className="wrap grid items-end gap-6 pt-6 pb-4 md:grid-cols-[1fr_minmax(0,34rem)] md:pt-10">
          <h1 className="max-md:text-[2.1rem] md:self-center">{d.title}</h1>
          <div ref={top}><LessonWindow steps={steps} current={step?.id} href={(s) => link(s.parts.find((x) => !p.tried.includes(x)) ?? s.parts[0])} /></div>
        </div>
      </div>
      {/* These parts have two columns on a computer; the others are one text column. */}
      <div className={`wrap py-6 sm:py-10 ${["quiz", "are", "opinion"].includes(now) ? "" : "max-w-3xl"}`}>
        {parts.map((x) => (
          <PartActive.Provider key={x} value={x === now}>
            <section id={x} hidden={x !== now} className="sheet space-y-6" aria-labelledby={`h-${x}`}>
              <h2 id={`h-${x}`} tabIndex={-1} className="outline-none">{PART_LABEL[x]}</h2>
              {body[x]}
            </section>
          </PartActive.Provider>
        ))}
        <nav aria-label="Move through the lesson" className="mt-5 flex items-center justify-between gap-3">
          {at > 0 ? <a href={link(parts[at - 1])} className="link">Previous part</a> : <span />}
          {at + 1 < parts.length && (
            <a href={link(parts[at + 1])} className={p.tried.includes(now) ? "btn" : "btn-ghost"}>Next part: {nextStep === step ? PART_LABEL[parts[at + 1]] : nextStep?.label}</a>
          )}
        </nav>
      </div>
    </>
  );
}
