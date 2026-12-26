"use client";
import { useEffect, useRef, useState } from "react";
import type { LessonData } from "@/lib/lesson-schema";
import { containsPhrase, dialogueProgress, norm, readTokens, type DialogueLine } from "@/lib/speech";
import { speak, speechSupported, useSpeech } from "@/lib/useSpeech";
import { Icon } from "@/components/Icon";
import { Marquee } from "@/components/Marquee";
import { SpeakButton, SpeakIcon, speakProps, type SpeakState } from "@/components/SpeakButton";
import { percent, resultMessage, shuffleQuestions, type Question } from "@/lib/quiz";
import { reviewChunk, saveAttempt } from "../../actions";
import { useStopWhenLeft } from "./PartActive";
import { Bar, SpeakTask, type RecordProps } from "./SpeakTask";

/* ---------- Flashcards + spaced repetition (FR-D4, D5) ---------- */
export function Flashcards({ lessonId, type, chunks, progress }: { lessonId: number; type: "flashcards" | "wordcards"; chunks: LessonData["chunks"]; progress: Record<string, { due: number }> }) {
  // Due or new cards first; when none is due, practise them all. Fixed for one round: saving refreshes `progress`.
  const dueDeck = () => {
    const due = chunks.filter((c) => !progress[c.id] || progress[c.id].due);
    return due.length ? due : chunks;
  };
  const [deck, setDeck] = useState(dueDeck);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [right, setRight] = useState(0);
  const [tries, setTries] = useState(0); // mic attempts on this card
  const [canHear, setCanHear] = useState(true);
  // The browser is only known after the page has loaded.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCanHear(speechSupported()), []);
  const sp = useSpeech();
  useStopWhenLeft(sp.stop);
  const card = deck[i];
  const said = !!card && tries > 0 && containsPhrase(sp.text, card.phrase);

  async function answer(correct: boolean) {
    sp.stop();
    await reviewChunk(lessonId, card.id, correct);
    const r = right + (correct ? 1 : 0);
    setRight(r);
    setFlipped(false);
    setTries(0);
    if (i + 1 >= deck.length) await saveAttempt(lessonId, type, r / deck.length, { right: r, total: deck.length });
    setI(i + 1);
  }

  if (!deck.length) return <p>There are no cards in this lesson.</p>;
  if (!card)
    return (
      <div className="space-y-4">
        <Marquee><p className="display text-4xl">{right} of {deck.length} remembered</p></Marquee>
        <button className="btn-ghost" onClick={() => { setDeck(dueDeck()); setRight(0); setI(0); }}>Go again</button>
      </div>
    );
  return (
    <div className="space-y-4">
      <Bar value={i} max={deck.length} label={`Card ${i + 1} of ${deck.length}`} />
      <button type="button" key={i} className={`flip block w-full cursor-pointer ${flipped || said ? "on" : ""}`} onClick={() => setFlipped(!flipped)} aria-label={flipped || said ? `${card.phrase}: ${card.meaning}` : `${card.phrase}. Turn the card`}>
        <span className="flip-inner block">
          <span className="face front">
            <span className="display text-4xl sm:text-5xl">{card.phrase}</span>
            <span className="text-fog">Say it{card.phrase.includes("...") ? " in a full sentence" : ""}. Tap to see the meaning.</span>
          </span>
          <span className="face back">
            <span className="text-2xl font-bold">{card.meaning}</span>
            {card.example && <span className="text-muted italic">{card.example}</span>}
          </span>
        </span>
      </button>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {!said && canHear && (
          <button className="btn" disabled={sp.listening} onClick={() => { speechSynthesis.cancel(); setTries(tries + 1); sp.start({ continuous: false }); }}>
            <Icon name="mic" />{sp.listening ? "Listening" : tries ? "Try again" : "Say it"}
          </button>
        )}
        {/* Hidden while the mic is on, or the app's own voice would pass the check. */}
        {!sp.listening && !said && <SpeakButton text={card.example || card.phrase}>Listen</SpeakButton>}
        {said || (!canHear && flipped) ? (
          <>
            {said && <p className="pop w-full text-center font-bold text-good">Well said. Did you know the meaning?</p>}
            <button className="btn" onClick={() => answer(true)}>Got it</button>
            <button className="btn-ghost" onClick={() => answer(false)}>Not yet</button>
          </>
        ) : (
          // Speech recognition can mishear a good answer or hang: never lock a student on one card.
          <button className="link" onClick={() => answer(false)}>Skip this one</button>
        )}
      </div>
      <div aria-live="polite" className="text-center">
        {tries > 0 && !said && !sp.listening && !sp.error && <p>{sp.text ? `I heard “${sp.text}”.` : "I did not hear you."} Listen, then try again.</p>}
        {sp.error && <p className="text-pillar-deep">{sp.error}</p>}
        {!canHear && <p className="text-muted">This browser cannot check your voice. Use Chrome or Edge for the mic.</p>}
      </div>
    </div>
  );
}

/* ---------- Multiple-choice quiz: listening, chunks, words (options shuffled on the client after mount) ---------- */
export function Quiz({ lessonId, type, questions, transcript }: { lessonId: number; type: "quiz" | "chunkquiz" | "wordquiz"; questions: Question[]; transcript?: LessonData["dialogue"] }) {
  const [s, setS] = useState<{ qs: Question[]; i: number; picks: number[]; saved: boolean } | null>(null);
  const start = () => setS({ qs: shuffleQuestions(questions), i: 0, picks: [], saved: false });
  // Shuffling during render would differ between server and client, so it happens after mount.
  // Only once: saving any activity refreshes the props, which must not restart a quiz in progress.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(start, []);
  const top = useRef<HTMLDivElement>(null);
  const at = s?.i;
  useEffect(() => {
    if (at) top.current?.scrollIntoView({ block: "nearest" });
  }, [at]);
  if (!s) return null;
  const score = s.qs.filter((x, k) => s.picks[k] === x.correct).length;
  const back = <button className="btn-ghost" disabled={s.i === 0} onClick={() => setS({ ...s, i: s.i - 1 })}>Back</button>;

  const q = s.qs[s.i];
  if (!q) {
    const pct = percent(score, s.qs.length);
    return (
      <div className="space-y-4">
        <Marquee><p className="display text-4xl">{score} of {s.qs.length} correct</p><p className="mt-2 text-fog">{resultMessage(pct)}</p></Marquee>
        {transcript && (
          <details>
            <summary>Check your answers in the dialogue</summary>
            {transcript.map((t, k) => <p key={k}><b>{t.speaker}:</b> {t.text}</p>)}
          </details>
        )}
        <div className="flex flex-wrap items-center gap-3">{back}<button className="btn-ghost" onClick={start}>Try again</button></div>
      </div>
    );
  }

  const picked = s.picks[s.i];
  const answered = picked !== undefined;
  const next = async () => {
    const last = s.i + 1 >= s.qs.length;
    // Questions can be skipped; a quiz with no answer at all is not an attempt.
    if (last && !s.saved && s.picks.length) await saveAttempt(lessonId, type, score / s.qs.length, { score, total: s.qs.length });
    setS({ ...s, i: s.i + 1, saved: s.saved || last });
  };
  return (
    <div ref={top} className="scroll-mt-4 space-y-4">
      <Bar value={s.i} max={s.qs.length} label={`Question ${s.i + 1} of ${s.qs.length}`} />
      <p className="question text-xl font-bold">{q.question}</p>
      <div className="space-y-2">
        {q.options.map((o, k) => {
          const isRight = answered && k === q.correct;
          const isWrong = answered && k === picked && k !== q.correct;
          return (
            <button
              key={o}
              disabled={answered}
              onClick={() => {
                const picks = [...s.picks];
                picks[s.i] = k;
                setS({ ...s, picks, saved: false }); // a skipped question answered later changes the score
              }}
              className={`option flex min-h-12 w-full items-center gap-3 rounded-xs border px-4 py-2.5 text-left ${isRight ? "pop border-good bg-good text-paper" : isWrong ? "shake border-pillar text-pillar-deep" : `border-rule bg-white ${answered ? "text-muted" : "cursor-pointer hover:border-soot"}`}`}
            >
              <span className="flex-1">{o}</span>
              {isRight && <><Icon name="check" /><span className="sr-only">Correct answer</span></>}
              {isWrong && <><Icon name="cross" /><span className="sr-only">Your answer</span></>}
            </button>
          );
        })}
      </div>
      <p aria-live="polite">{answered ? <><b>{picked === q.correct ? "Correct." : "Not quite."}</b> {q.explain}</> : <span className="text-muted">Choose an answer, or go on without one.</span>}</p>
      {/* Always on screen: on a phone it used to sit below the edge, and students thought the quiz had ended. */}
      <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-rule/60 bg-paper py-3">
        {back}
        <button className="btn" onClick={next}>{s.i + 1 < s.qs.length ? "Next" : "See my score"}</button>
      </div>
    </div>
  );
}

/* ---------- Listening without the mp3: read the dialogue aloud with the browser voice (Web Speech API) ---------- */
let stopVoice: (() => void) | null = null;
/** Stops every audio and voice of the lesson, so two never play together. */
export function quiet(except?: HTMLAudioElement) {
  stopVoice?.();
  stopVoice = null;
  speechSynthesis.cancel();
  document.querySelectorAll("audio").forEach((x) => x !== except && x.pause());
}

export function ListenDialogue({ dialogue }: { dialogue: LessonData["dialogue"] }) {
  const [state, setState] = useState<SpeakState>("idle");
  const stopped = useRef(false);

  async function play() {
    quiet();
    stopVoice = () => {
      stopped.current = true;
      setState("idle");
    };
    stopped.current = false;
    setState("loading"); // instant feedback: the browser may need a moment to load the voice
    const names = [...new Set(dialogue.map((t) => t.speaker))];
    for (const t of dialogue) {
      if (stopped.current) break;
      const ok = await new Promise<boolean>((res) => {
        const started = speak(t.text, { onStart: () => setState("speaking"), onEnd: () => res(true) }, { rate: 0.85, pitch: names.indexOf(t.speaker) % 2 ? 0.8 : 1.2 });
        if (!started) res(false);
      });
      if (!ok) return setState("error");
      await new Promise((r) => setTimeout(r, 350));
    }
    setState("idle");
  }
  const stop = () => {
    if (stopped.current || state === "idle") return;
    stopped.current = true;
    speechSynthesis.cancel();
    setState("idle");
  };
  useStopWhenLeft(stop);
  const p = speakProps(state, "Listen to the dialogue");
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button className={`btn ${p.className}`} onClick={state === "idle" || state === "error" ? play : stop} aria-busy={p["aria-busy"]} title={p.title}>
        <SpeakIcon state={state} />
        {state === "idle" ? "Play the dialogue" : state === "loading" ? "Loading the voice" : state === "error" ? "Not supported here. Try Chrome" : "Stop"}
      </button>
      <span className="text-muted">Listen twice, then answer.</span>
    </div>
  );
}

/* ---------- Dialogue followed live while the student speaks (FR-D6, D9) ---------- */
function LiveDialogue({ lines, heard, done, blanks }: { lines: DialogueLine[]; heard: string; done: boolean; blanks: boolean }) {
  const { hits, line, got, total } = dialogueProgress(lines, heard);
  const starts = lines.map((_, k) => lines.slice(0, k).reduce((n, l) => n + l.tokens.length, 0));
  return (
    <div className="space-y-3">
      <Bar value={got} max={total} label={blanks ? `${got} of ${total} blanks filled` : `${got} of ${total} words heard`} />
      {done && <p>Words in <b className="text-pillar-deep underline decoration-2">bold red</b> were not read correctly. Practise them and try again.</p>}
      <div className="space-y-1 text-lg leading-relaxed">
        {lines.map((l, li) => (
          <p key={li} className={`line px-2 py-1 ${!done && li === line ? "bg-bulb/35" : ""}`}>
            <span className="text-muted">{l.speaker}: </span>
            {l.tokens.map((t, ti) => {
              const hit = hits.has(starts[li] + ti);
              if (done && !hit && norm(t.word).length) return <b key={ti} className="text-pillar-deep underline decoration-2">{t.word} </b>;
              return (
                <span key={ti}>
                  {blanks && t.hidden && !hit ? <span className="inline-block min-w-12 border-b-2 border-soot"><span className="sr-only">blank</span>&nbsp;</span> : <span className={t.hidden && hit ? "text-good" : ""}>{t.word}</span>}{" "}
                </span>
              );
            })}
          </p>
        ))}
      </div>
    </div>
  );
}

type Level = { level: 1 | 2; lines: DialogueLine[] };
export function Disappearing({ levels, ...rec }: RecordProps & { levels: Level[] }) {
  const [lv, setLv] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const L = levels[lv];
  return (
    <div className="space-y-5">
      <p>Press the mic once and say the whole dialogue. Words you say fill the blanks.</p>
      <SpeakTask
        key={lv}
        {...rec}
        type="disappearing"
        level={L.level}
        startLabel="Say the dialogue"
        onTake={(text) => {
          const p = dialogueProgress(L.lines, text);
          if (lv === 0 && p.got >= p.total * 0.8) setUnlocked(true);
        }}
      >
        {(heard, done) => <LiveDialogue lines={L.lines} heard={heard} done={done} blanks />}
      </SpeakTask>
      {levels.length > 1 &&
        (lv === 1 ? <button className="link" onClick={() => setLv(0)}>Back to level 1</button>
        : unlocked ? <button className="btn" onClick={() => setLv(1)}>Go to level 2</button>
        : <p className="text-muted">Fill 80% of the blanks to open level 2.</p>)}
    </div>
  );
}

/* ---------- Homework: read the dialogue aloud against the clock ---------- */
export function ReadDialogue({ dialogue, ...rec }: RecordProps & { dialogue: LessonData["dialogue"] }) {
  const lines = dialogue.map((t) => ({ speaker: t.speaker, tokens: readTokens(t.text) }));
  const words = lines.reduce((n, l) => n + l.tokens.filter((t) => t.hidden).length, 0);
  // A calm A1-A2 reading speed (70 words/min), rounded up to 10 seconds.
  const limit = Math.ceil(((words / 70) * 60) / 10) * 10;
  return (
    <SpeakTask {...rec} type="homework" limitSec={limit} startLabel={`Read it in ${limit} seconds`}>
      {(heard, done) => <LiveDialogue lines={lines} heard={heard} done={done} blanks={false} />}
    </SpeakTask>
  );
}

/* ---------- A.R.E: choose the parts as notes, then say it (activity 5) ---------- */
export function AreBuilder({ are, prompt, ...rec }: RecordProps & { are: LessonData["are"]; prompt: string }) {
  const [a, setA] = useState<string | null>(null);
  const [r, setR] = useState<string[]>([]);
  const [e, setE] = useState("");
  const toggleR = (x: string) => setR(r.includes(x) ? r.filter((y) => y !== x) : r.length < 2 ? [...r, x] : r);
  const pick = (x: string, on: boolean, click: () => void) => (
    <button key={x} type="button" aria-pressed={on} onClick={click} className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xs border px-4 py-2 text-left ${on ? "border-soot bg-soot text-paper" : "border-rule bg-white hover:border-soot"}`}>
      <span className="flex-1">{x}</span>{on && <Icon name="check" />}
    </button>
  );
  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
      <div className="space-y-6">
      <p className="text-xl font-bold">{prompt}</p>
      {are.answers.length > 0 && <fieldset className="space-y-2"><legend className="mb-2 font-bold">Your answer</legend>{are.answers.map((x) => pick(x, a === x, () => setA(x)))}</fieldset>}
      {are.reasons.length > 0 && <fieldset className="space-y-2"><legend className="mb-2 font-bold">Two reasons</legend>{are.reasons.map((x) => pick(x, r.includes(x), () => toggleR(x)))}</fieldset>}
      <label className="block space-y-2">
        <span className="font-bold">An example, in a few words</span>
        <input className="input" value={e} onChange={(ev) => setE(ev.target.value)} placeholder={are.examples[0] ?? "last week, math test, stayed up"} />
      </label>
      </div>
      <div className="border-rule/60 max-lg:border-t max-lg:pt-6 lg:border-l lg:pl-10">
        <SpeakTask {...rec} type="are" startLabel="Say my answer">
          {(heard) => (
            <>
              <Phrases title="Try these sentence patterns" items={are.patterns.map((x) => ({ ...x, phrase: x.pattern }))} heard={heard} />
              <Phrases title="Try to use these words" words items={are.keywords.map((k) => ({ phrase: k.word, meaning: k.meaning }))} heard={heard} />
            </>
          )}
        </SpeakTask>
      </div>
    </div>
  );
}

/** Phrases to use while speaking: tap to hear, ticked when the mic hears them. `words`: short ones, two columns on a phone too. */
export function Phrases({ title, items, heard, words }: { title: string; items: { phrase: string; meaning?: string; example?: string }[]; heard: string; words?: boolean }) {
  if (!items.length) return null;
  return (
    <div>
      <h3>{title}{heard && <span className="font-normal text-muted"> {items.filter((x) => containsPhrase(heard, x.phrase)).length} of {items.length} used</span>}</h3>
      <ul className={`grid gap-x-4 sm:grid-cols-2 sm:gap-x-8 ${words ? "grid-cols-2" : ""}`}>
        {items.map((x) => {
          const hit = containsPhrase(heard, x.phrase);
          return (
            <li key={x.phrase} className={`flex min-h-11 items-start gap-2 border-b border-rule/60 py-2 ${hit ? "text-good" : ""}`}>
              <div className="flex-1">
                <SpeakButton text={x.example || x.phrase} className="text-left font-bold" label={`Listen to ${x.phrase}`}>{x.phrase}</SpeakButton>
                {x.meaning && <div className="text-[15px] text-muted">{x.meaning}</div>}
              </div>
              {hit && <><Icon name="check" className="pop mt-1" /><span className="sr-only">used</span></>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Opinion Talk: look at the phrases, talk until you stop, then sentence corrections ---------- */
export function OpinionTalk({ opinion, chunks, meanings, ...rec }: RecordProps & { opinion: { prompt: string; keywords: string[]; target: number }; chunks: LessonData["chunks"]; meanings: LessonData["are"]["keywords"] }) {
  return (
    <SpeakTask {...rec} type="opinion" goalSec={60} startLabel="Start talking">
      {(heard) => (
        <>
          <p className="text-xl font-bold">{opinion.prompt}</p>
          <Phrases title={`Use at least ${opinion.target} of these`} words items={opinion.keywords.map((k) => ({ phrase: k, meaning: meanings.find((x) => x.word === k)?.meaning }))} heard={heard} />
          <Phrases title="Chunks from this lesson" items={chunks} heard={heard} />
        </>
      )}
    </SpeakTask>
  );
}
