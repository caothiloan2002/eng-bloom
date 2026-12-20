"use client";
import { useEffect, useRef, useState } from "react";
import type { LessonData } from "@/lib/lesson-schema";
import { containsPhrase, spokenIndices, type MaskedToken, type Segment } from "@/lib/speech";
import { MicLevel, Replay } from "@/components/Replay";
import { speak, useSpeech } from "@/lib/useSpeech";
import { SpeakButton, SpeakIcon, speakProps, type SpeakState } from "@/components/SpeakButton";
import { percent, resultMessage, shuffleQuestions, type Question } from "@/lib/quiz";
import { reviewChunk, saveAttempt, scoreOpinion, setVoiceConsent, type OpinionResult } from "../../actions";

/** FR-D10: progress bar shown in every activity. */
export function Bar({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="h-3 rounded-full bg-slate-100"><div className="h-3 rounded-full bg-rose-500 transition-all" style={{ width: `${pct}%` }} /></div>
      {label && <div className="mt-1 text-xs text-slate-500">{label}</div>}
    </div>
  );
}

/* ---------- Flashcards + spaced repetition (FR-D4, D5) ---------- */
export function Flashcards({ lessonId, chunks, progress }: { lessonId: number; chunks: LessonData["chunks"]; progress: Record<string, { due: number }> }) {
  const [deck, setDeck] = useState(chunks);
  const [i, setI] = useState(-1);
  const begin = () => {
    const due = chunks.filter((c) => !progress[c.id] || progress[c.id].due);
    setDeck(due.length ? due : chunks);
    setRight(0);
    setI(0);
  };
  const [flipped, setFlipped] = useState(false);
  const [right, setRight] = useState(0);
  const card = deck[i];

  async function answer(correct: boolean) {
    await reviewChunk(lessonId, card.id, correct);
    const r = right + (correct ? 1 : 0);
    setRight(r);
    setFlipped(false);
    if (i + 1 >= deck.length) await saveAttempt(lessonId, "flashcards", r / deck.length, { right: r, total: deck.length });
    setI(i + 1);
  }

  if (i < 0) return <button className="btn" onClick={begin}>Practise flashcards</button>;
  if (!card) return <p className="text-green-700">Done! You remembered {right}/{deck.length} cards. 🌱 <button className="btn-ghost ml-2" onClick={begin}>Review again</button></p>;
  return (
    <div className="space-y-3 rounded-xl border-2 border-rose-200 p-4">
      <Bar value={i} max={deck.length} label={`Card ${i + 1}/${deck.length}`} />
      <div key={i} className={`flip bloom ${flipped ? "on" : ""}`} onClick={() => setFlipped(true)}>
        <div className="flip-inner">
          <div className="face front">
            <div className="text-3xl font-bold">{card.phrase}</div>
            <p className="text-sm text-slate-500">Say this phrase out loud first, then tap the card to flip it</p>
          </div>
          <div className="face back">
            <div className="text-xl font-semibold">{card.meaning}</div>
            {card.example && <div className="italic text-slate-600">{card.example}</div>}
            <SpeakButton text={card.example || card.phrase}>Nghe</SpeakButton>
          </div>
        </div>
      </div>
      {flipped && (
        <div className="pop flex justify-center gap-2">
          <button className="btn" onClick={() => answer(true)}>Got it</button>
          <button className="btn-ghost" onClick={() => answer(false)}>Almost</button>
          <button className="btn-ghost" onClick={() => answer(false)}>Not yet</button>
        </div>
      )}
    </div>
  );
}

/* ---------- Multiple-choice quiz: listening quiz and chunk quiz (options shuffled on the client after mount) ---------- */
export function Quiz({
  lessonId,
  type,
  questions,
  transcript,
}: {
  lessonId: number;
  type: "quiz" | "chunkquiz";
  questions: Question[];
  transcript?: LessonData["dialogue"];
}) {
  const [s, setS] = useState<{ qs: Question[]; i: number; score: number; picked: number | null } | null>(null);
  const start = () => setS({ qs: shuffleQuestions(questions), i: 0, score: 0, picked: null });
  // Shuffling during render would differ between server and client, so it happens after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(start, [questions]);
  if (!s) return null;

  const q = s.qs[s.i];
  if (!q) {
    const pct = percent(s.score, s.qs.length);
    return (
      <div className="bloom relative space-y-2 overflow-hidden rounded-xl bg-rose-50 p-4">
        {pct >= 70 && ["🌸", "✨", "🌱", "🌸", "✨", "🌼", "🌸", "✨"].map((e, n) => <span key={n} className="fall" style={{ left: `${6 + n * 12}%`, animationDelay: `${n * 0.18}s` }}>{e}</span>)}
        <p className="text-lg font-semibold">{s.score}/{s.qs.length} correct ({pct}%)</p>
        <p>{resultMessage(pct)}</p>
        {transcript && (
          <details open><summary className="cursor-pointer text-sm">Show the dialogue to check your answers</summary>
            {transcript.map((t, k) => <p key={k} className="text-sm"><b>{t.speaker}:</b> {t.text}</p>)}
          </details>
        )}
        <button className="btn" onClick={start}>Try again (new order)</button>
      </div>
    );
  }

  const answered = s.picked !== null;
  const next = async () => {
    const i = s.i + 1;
    if (i >= s.qs.length) await saveAttempt(lessonId, type, s.score / s.qs.length, { score: s.score, total: s.qs.length });
    setS({ ...s, i, picked: null });
  };
  return (
    <div className="space-y-2">
      <Bar value={s.i} max={s.qs.length} label={`Question ${s.i + 1}/${s.qs.length} · Correct: ${s.score}`} />
      <p className="font-medium">{q.question}</p>
      {q.options.map((o, k) => (
        <button
          key={o}
          disabled={answered}
          onClick={() => setS({ ...s, picked: k, score: s.score + (k === q.correct ? 1 : 0) })}
          className={`block w-full rounded-lg border p-2 text-left ${!answered ? "hover:bg-rose-50" : k === q.correct ? "pop border-green-500 bg-green-50" : k === s.picked ? "shake border-amber-500 bg-amber-50" : ""}`}
        >
          <b className="mr-2">{k + 1}</b>{o}
        </button>
      ))}
      {answered && (
        <>
          <p className="text-sm">{s.picked === q.correct ? "✅ Correct!" : "💡 Not quite."} {q.explain}</p>
          <button className="btn" onClick={next}>{s.i + 1 < s.qs.length ? "Next question →" : "See results"}</button>
        </>
      )}
    </div>
  );
}

/* ---------- Listening without the mp3: read the dialogue aloud with the browser voice (Web Speech API) ---------- */
export function ListenDialogue({ dialogue }: { dialogue: LessonData["dialogue"] }) {
  const [state, setState] = useState<SpeakState>("idle");
  const [plays, setPlays] = useState(0);
  const stopped = useRef(false);

  async function play() {
    stopped.current = false;
    setState("loading"); // instant feedback: the browser may need a moment to load the voice
    setPlays((n) => n + 1);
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
    stopped.current = true;
    speechSynthesis.cancel();
    setState("idle");
  };
  const p = speakProps(state, "Listen to the dialogue");
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3">
      <button className={`btn ${p.className}`} onClick={state === "idle" || state === "error" ? play : stop} aria-busy={p["aria-busy"]} title={p.title}>
        <SpeakIcon state={state} />
        {state === "idle" ? "Listen to the dialogue (no reading)" : state === "loading" ? "Loading the voice..." : state === "error" ? "Not supported in this browser. Try Chrome" : "Playing · click to stop"}
      </button>
      <span className="text-sm text-slate-500">Listened {plays} time(s). Listen twice, then answer the questions below.</span>
    </div>
  );
}

/* ---------- Disappearing Dialogue: speak and AI fills the blanks (FR-D6, D9) ---------- */
type Level = { level: 1 | 2; lines: { speaker: string; tokens: MaskedToken[] }[] };
export function Disappearing({ lessonId, levels }: { lessonId: number; levels: Level[] }) {
  const [lv, setLv] = useState(0);
  const [line, setLine] = useState(0);
  const [revealed, setRevealed] = useState<Record<string, true>>({});
  const [unlocked, setUnlocked] = useState(false);
  const sp = useSpeech();
  const L = levels[lv];
  const total = L.lines.reduce((n, l) => n + l.tokens.filter((t) => t.hidden).length, 0);
  const got = Object.keys(revealed).filter((k) => k.startsWith(`${lv}:`)).length;
  const cur = L.lines[line];

  // Fill blanks live while the student speaks.
  useEffect(() => {
    if (!cur || !sp.text) return;
    const hit = spokenIndices(cur.tokens.map((t) => t.word).join(" "), sp.text);
    const add: Record<string, true> = {};
    hit.forEach((i) => cur.tokens[i].hidden && (add[`${lv}:${line}:${i}`] = true));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Object.keys(add).length) setRevealed((r) => ({ ...r, ...add }));
  }, [sp.text, cur, lv, line]);

  async function finish() {
    const score = total ? got / total : 1;
    await saveAttempt(lessonId, "disappearing", score, { level: L.level, got, total });
    if (lv === 0 && score >= 0.8) setUnlocked(true);
    setLine(L.lines.length);
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {levels.map((l, k) => (
          <button key={k} disabled={k === 1 && !unlocked} className={k === lv ? "btn" : "btn-ghost"} onClick={() => { setLv(k); setLine(0); }}>
            Level {l.level} {k === 1 && !unlocked ? "🔒" : ""}
          </button>
        ))}
      </div>
      <Bar value={got} max={total} label={`${got}/${total} blanks filled with your voice`} />
      {L.lines.map((l, li) => (
        <p key={li} className={`rounded p-1 ${li === line ? "bg-rose-50 ring-1 ring-rose-300" : "opacity-60"}`}>
          <b>{l.speaker}: </b>
          {l.tokens.map((t, ti) => (
            <span key={ti}>
              {t.hidden && !revealed[`${lv}:${li}:${ti}`] ? <span className="inline-block min-w-12 border-b-2 border-slate-400">&nbsp;</span> : <span className={t.hidden ? "font-semibold text-green-700" : ""}>{t.word}</span>}{" "}
            </span>
          ))}
        </p>
      ))}
      {cur ? (
        <div className="flex flex-wrap items-center gap-2">
          {!sp.listening ? (
            <button className="btn" onClick={() => sp.start({ continuous: false })}>🎙️ Say this line</button>
          ) : (
            <button className="btn" onClick={sp.stop}>⏹ Stop</button>
          )}
          <button className="btn-ghost" onClick={() => (line + 1 >= L.lines.length ? finish() : setLine(line + 1))}>Next line →</button>
          <span className="text-sm text-slate-500">{sp.text}</span>
          {sp.error && <span className="text-sm text-red-700">{sp.error}</span>}
        </div>
      ) : (
        <p className="text-green-700">
          Level {L.level} done: {got}/{total} blanks. {lv === 0 && (unlocked ? "Level 2 unlocked! 🌸" : "Reach 80% to unlock Level 2. Try again!")}
          <button className="btn-ghost ml-2" onClick={() => setLine(0)}>Try again</button>
        </p>
      )}
      <p className="text-xs text-slate-500">Say the whole line out loud. Words you say clearly fill the blanks; words that were not heard stay blank so you can say them again.</p>
    </div>
  );
}

/* ---------- A.R.E builder (activity 5) ---------- */
export function AreBuilder({ lessonId, are }: { lessonId: number; are: LessonData["are"] }) {
  const [a, setA] = useState<string | null>(null);
  const [r, setR] = useState<string[]>([]);
  const [e, setE] = useState("");
  const parts = [!!a, r.length > 0, e.trim().length > 0].filter(Boolean).length;
  const toggleR = (x: string) => setR(r.includes(x) ? r.filter((y) => y !== x) : r.length < 2 ? [...r, x] : r);
  return (
    <div className="space-y-3">
      <Bar value={parts} max={3} label={`A.R.E outline: ${parts}/3 parts`} />
      <div><b>A – Answer:</b> {are.answers.map((x) => <button key={x} onClick={() => setA(x)} className={`m-1 rounded-full border px-3 py-1 text-sm ${a === x ? "bg-rose-600 text-white" : ""}`}>{x}</button>)}</div>
      <div><b>R – Reasons (choose 2):</b> {are.reasons.map((x) => <button key={x} onClick={() => toggleR(x)} className={`m-1 rounded-full border px-3 py-1 text-sm ${r.includes(x) ? "bg-rose-600 text-white" : ""}`}>{x}</button>)}</div>
      <div>
        <b>E – Example (short keywords):</b>
        <input className="input mt-1" value={e} onChange={(ev) => setE(ev.target.value)} placeholder={are.examples[0] ?? "vd: last week, math test, stayed up"} />
        <div className="mt-1 text-xs text-slate-500">Keywords: {are.keywords.map((k) => `${k.word} (${k.meaning})`).join(", ")}</div>
      </div>
      {parts === 3 && (
        <div className="rounded-lg bg-green-50 p-3 text-sm">
          <p>🅰️ {a}</p><p>🅁 {r.join(" / ")}</p><p>🅴 {e}</p>
          <button className="btn mt-2" onClick={() => saveAttempt(lessonId, "are", 3, { a, r, e })}>Save outline</button>
        </div>
      )}
    </div>
  );
}

/* ---------- Voice consent gate (FR-A2, A5) ---------- */
function ConsentGate({ canRecord, voiceConsent, children }: { canRecord: boolean; voiceConsent: boolean; children: React.ReactNode }) {
  if (!canRecord) return <p className="rounded bg-amber-50 p-3 text-sm">Your teacher has not confirmed parent consent yet, so recording is not available. You can still do the other activities.</p>;
  if (!voiceConsent)
    return (
      <div className="rounded-lg border-2 border-rose-200 p-4 text-sm space-y-2">
        <b>Allow voice recording?</b>
        <p>Your recordings are saved so you can compare your progress across lessons. Only you and your teacher can listen to them. You can withdraw your permission in Settings.</p>
        <button className="btn" onClick={() => setVoiceConsent(true)}>I agree</button>
      </div>
    );
  return <>{children}</>;
}

/* ---------- Opinion Talk 60s: record → listen back → save (FR-E1, E3, E5, E9) ---------- */
type Phase = "idle" | "recording" | "review" | "saving" | "done";

export function OpinionTalk({
  lessonId,
  canRecord,
  voiceConsent,
  opinion,
  history,
}: {
  lessonId: number;
  canRecord: boolean;
  voiceConsent: boolean;
  opinion: { prompt: string; keywords: string[]; target: number };
  history: { id: number; score: number | null; created_at: string; audio_path: string | null }[];
}) {
  const sp = useSpeech();
  const [phase, setPhase] = useState<Phase>("idle");
  const [left, setLeft] = useState(60);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [clip, setClip] = useState<{ url: string; blob: Blob } | null>(null);
  const [take, setTake] = useState(""); // transcript of the take being reviewed
  const [result, setResult] = useState<OpinionResult | null>(null);
  const [err, setErr] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const parts = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const snap = useRef<Segment[]>([]);
  const segsRef = useRef(sp.segments);
  segsRef.current = sp.segments;

  useEffect(
    () => () => {
      clearInterval(timer.current);
      const r = recorder.current;
      if (r && r.state !== "inactive") r.stop();
      r?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  function discard() {
    if (clip) URL.revokeObjectURL(clip.url);
    setClip(null);
    setResult(null);
    setTake("");
    setLeft(60);
    setPhase("idle");
  }

  async function begin() {
    setErr("");
    discard();
    if (typeof MediaRecorder === "undefined") return setErr("This browser cannot record audio. Please use Chrome, Edge or a recent Safari.");
    let st: MediaStream;
    try {
      st = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setErr("Could not open the microphone. Please allow microphone access in your browser.");
    }
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    parts.current = [];
    const rec = new MediaRecorder(st, mimeType ? { mimeType } : undefined);
    rec.ondataavailable = (e) => e.data.size && parts.current.push(e.data);
    rec.start(1000); // timeslice: audio is collected as we go, nothing is lost if the tab closes late
    recorder.current = rec;
    setStream(st);
    sp.start();
    setPhase("recording");
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const l = 60 - Math.floor((Date.now() - t0) / 1000);
      setLeft(Math.max(0, l));
      if (l <= 0) void finish();
    }, 250);
  }

  async function finish() {
    clearInterval(timer.current);
    const rec = recorder.current;
    if (!rec || rec.state === "inactive") return;
    sp.stop();
    await new Promise<void>((res) => {
      rec.addEventListener("stop", () => res(), { once: true });
      rec.stop();
    });
    rec.stream.getTracks().forEach((t) => t.stop());
    setStream(null);
    await new Promise((r) => setTimeout(r, 600)); // let the recognizer deliver its last segment
    const blob = new Blob(parts.current, { type: rec.mimeType || "audio/webm" });
    snap.current = segsRef.current;
    setTake(snap.current.map((s) => s.text).join(" "));
    setClip({ url: URL.createObjectURL(blob), blob });
    setPhase("review");
  }

  async function save() {
    if (!clip) return;
    setErr("");
    setPhase("saving");
    const f = new FormData();
    f.set("segments", JSON.stringify(snap.current));
    f.set("audio", clip.blob, "talk");
    try {
      setResult(await scoreOpinion(lessonId, f));
      setPhase("done");
    } catch (e) {
      setErr((e as Error).message);
      setPhase("review");
    }
  }

  const heard = phase === "recording" ? sp.text : take;
  const m = result?.metrics;
  return (
    <ConsentGate canRecord={canRecord} voiceConsent={voiceConsent}>
      <div className="space-y-3">
        <p className="text-lg font-medium">{opinion.prompt}</p>
        <div className="flex flex-wrap gap-2">
          {opinion.keywords.map((k) => {
            const hit = containsPhrase(heard, k);
            return <span key={k} className={`rounded-full border px-3 py-1 text-sm ${hit ? "pop border-green-500 bg-green-50" : ""}`}>{hit ? "✔ " : ""}{k}</span>;
          })}
        </div>
        <Bar value={60 - left} max={60} label={`${60 - left}s / 60s · goal: use ${opinion.target} keywords`} />

        {phase === "idle" && <button className="btn" onClick={begin}>🎙️ Start 60 seconds</button>}
        {phase === "recording" && (
          <div className="space-y-2">
            <MicLevel stream={stream} />
            <button className="btn" onClick={finish}>⏹ Stop</button>
            <p className="text-sm text-slate-500">{sp.text || "Listening... start speaking"}</p>
          </div>
        )}
        {(phase === "review" || phase === "saving" || phase === "done") && clip && (
          <div className="space-y-2 rounded-xl border-2 border-rose-200 p-3">
            <p className="font-medium">🎧 Listen to your recording</p>
            <Replay src={clip.url} />
            {take && <p className="text-sm text-slate-600">What I heard: “{take}”</p>}
            {phase === "review" && (
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={save}>✅ Save and see my numbers</button>
                <button className="btn-ghost" onClick={discard}>🎙️ Record again</button>
              </div>
            )}
            {phase === "saving" && <p className="text-sm">Saving your recording...</p>}
          </div>
        )}
        {(err || sp.error) && <p className="text-sm text-red-700">{err || sp.error}</p>}

        {phase === "done" && m && (
          <div className="bloom space-y-2 rounded-xl bg-rose-50 p-4">
            {result?.feedback && <p className="font-medium">🌸 {result.feedback.praise}</p>}
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
              <Stat label="Longest run" value={`${m.continuousSec}s`} />
              <Stat label="Keywords" value={`${m.keywordsUsed.length}/${opinion.target}`} />
              <Stat label="Speed" value={`${m.wpm} words/min`} />
              <Stat label="Pauses" value={`${m.hesitations}`} />
              <Stat label="A.R.E" value={result?.feedback ? `${[result.feedback.hasAnswer, result.feedback.hasReason, result.feedback.hasExample].filter(Boolean).length}/3` : "—"} />
            </div>
            {result?.feedback && <ul className="list-disc pl-6 text-sm">{result.feedback.tips.slice(0, 3).map((t, i) => <li key={i}>{t}</li>)}</ul>}
            {result?.note && <p className="text-sm text-slate-600">{result.note}</p>}
            <button className="btn-ghost" onClick={begin}>🎙️ Record again</button>
          </div>
        )}

        {history.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm">Previous attempts ({history.length})</summary>
            {history.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-2 py-1 text-sm">
                <span className="w-40 text-slate-500">{h.created_at}</span>
                <span>{h.score ?? 0}s longest run</span>
                {h.audio_path && <Replay src={`/api/files/${h.audio_path}`} className="h-8 max-w-xs" />}
              </div>
            ))}
          </details>
        )}
      </div>
    </ConsentGate>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-white p-2 text-center"><div className="text-xs text-slate-500">{label}</div><div className="font-semibold">{value}</div></div>
);
