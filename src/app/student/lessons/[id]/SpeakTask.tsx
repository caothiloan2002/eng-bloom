"use client";
import { useEffect, useRef, useState } from "react";
import { areCount, scoreText, type Segment, type SpeakType } from "@/lib/speech";
import { when } from "@/lib/steps";
import { Icon } from "@/components/Icon";
import { Marquee } from "@/components/Marquee";
import { MicLevel, Replay, SavedTalk } from "@/components/Replay";
import { SpeakButton } from "@/components/SpeakButton";
import { useSpeech } from "@/lib/useSpeech";
import { coachAttempt, saveRecording, setVoiceConsent, type Coach, type SpeakResult } from "../../actions";
import { useStopWhenLeft } from "./PartActive";

/** FR-D10: progress shown in every activity. */
export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-valuetext={label}>
      <div className="mb-1.5 text-[15px] text-muted">{label}</div>
      <div className="h-1.5 overflow-hidden bg-rule/40"><div className="h-full w-full origin-left bg-soot transition-transform" style={{ transform: `scaleX(${pct / 100})` }} /></div>
    </div>
  );
}

/* ---------- Voice consent gate (FR-A2, A5) ---------- */
function ConsentGate({ canRecord, voiceConsent, children }: { canRecord: boolean; voiceConsent: boolean; children: React.ReactNode }) {
  if (!canRecord) return <p>Recording opens when your teacher confirms that your parents agree. You can do the other parts now.</p>;
  if (!voiceConsent)
    return (
      <div className="space-y-3">
        <h3>May we record your voice?</h3>
        <p>Only you and your teacher can listen to it. We delete the sound after 30 days and keep the text. You can change your mind in Settings.</p>
        <button className="btn" onClick={() => setVoiceConsent(true)}>I agree</button>
      </div>
    );
  return <>{children}</>;
}

export type PastRecording = { id: number; activity_type: string; score: number | null; created_at: string; coach: Coach | null; sound: number };
export type RecordProps = { lessonId: number; canRecord: boolean; voiceConsent: boolean; history: PastRecording[] };
type Phase = "idle" | "recording" | "review" | "saving" | "done";

/**
 * One speaking task in one mic session (FR-E1, E3-E5, E9).
 * opinion/are: record → listen back in the browser → save the text and the sound → numbers and sentence corrections.
 * homework/disappearing: speech-to-text only, no audio; the result is saved as soon as the student stops.
 * The mic runs until the student stops, or until `limitSec` when there is one.
 */
export function SpeakTask({
  lessonId,
  canRecord,
  voiceConsent,
  history,
  type,
  startLabel,
  goalSec,
  limitSec,
  level,
  onTake,
  children,
}: RecordProps & {
  type: SpeakType;
  startLabel: string;
  goalSec?: number;
  limitSec?: number;
  level?: number;
  onTake?: (text: string) => void;
  /** `done`: the student has stopped and something was heard. */
  children: (heard: string, done: boolean) => React.ReactNode;
}) {
  const sp = useSpeech();
  const [phase, setPhase] = useState<Phase>("idle");
  const [sec, setSec] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [clip, setClip] = useState<string | null>(null);
  const [take, setTake] = useState(""); // transcript of the take being reviewed
  const [result, setResult] = useState<SpeakResult | null>(null);
  const [err, setErr] = useState("");
  const live = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const parts = useRef<Blob[]>([]);
  const sound = useRef<Blob | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const snap = useRef<Segment[]>([]);
  const segsRef = useRef(sp.segments);
  useEffect(() => {
    segsRef.current = sp.segments;
  }, [sp.segments]);

  const coached = type === "opinion" || type === "are";
  const past = history.filter((h) => h.activity_type === type);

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
    if (clip) URL.revokeObjectURL(clip);
    setClip(null);
    setResult(null);
    setTake("");
    setSec(0);
    setErr("");
    setPhase("idle");
  }

  async function begin() {
    if (live.current) return;
    live.current = true;
    discard();
    const fail = (m: string) => {
      live.current = false;
      setErr(m);
    };
    recorder.current = null;
    if (coached) {
      if (typeof MediaRecorder === "undefined") return fail("This browser cannot record audio. Please use Chrome, Edge or a recent Safari.");
      let st: MediaStream;
      try {
        st = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        return fail("Could not open the microphone. Please allow microphone access in your browser.");
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      parts.current = [];
      const rec = new MediaRecorder(st, { mimeType, audioBitsPerSecond: 32_000 });
      rec.ondataavailable = (e) => e.data.size && parts.current.push(e.data);
      rec.start(1000);
      recorder.current = rec;
      setStream(st);
    }
    sp.start();
    setPhase("recording");
    let t0 = 0;
    timer.current = setInterval(() => {
      t0 ||= Date.now();
      const s = Math.floor((Date.now() - t0) / 1000);
      setSec(s);
      if (limitSec && s >= limitSec) void finish();
    }, 250);
  }

  async function finish() {
    if (!live.current) return;
    live.current = false;
    clearInterval(timer.current);
    sp.stop();
    const rec = recorder.current;
    if (rec && rec.state !== "inactive") {
      await new Promise<void>((res) => {
        rec.addEventListener("stop", () => res(), { once: true });
        rec.stop();
      });
    }
    rec?.stream.getTracks().forEach((t) => t.stop());
    setStream(null);
    await new Promise((r) => setTimeout(r, 600)); // let the recognizer deliver its last segment
    snap.current = segsRef.current;
    const text = snap.current.map((s) => s.text).join(" ");
    setTake(text);
    onTake?.(text);
    sound.current = rec && new Blob(parts.current, { type: rec.mimeType || "audio/webm" });
    if (sound.current) setClip(URL.createObjectURL(sound.current));
    if (!text) {
      setErr("I did not hear you. Move closer to the microphone and try again.");
      return setPhase("idle");
    }
    if (!rec) return save();
    setPhase("review");
  }

  useStopWhenLeft(finish);

  async function save() {
    setErr("");
    setPhase("saving");
    const f = new FormData();
    f.set("type", type);
    f.set("segments", JSON.stringify(snap.current));
    if (level) f.set("level", String(level));
    // About 17 minutes. The server refuses bigger requests, and then the text would be lost too.
    if (sound.current && sound.current.size <= 4 * 1024 * 1024) f.set("audio", sound.current);
    try {
      setResult(await saveRecording(lessonId, f));
      setPhase("done");
    } catch (e) {
      setErr(`Could not save your ${coached ? "talk" : "result"}. Please try again. (${(e as Error).message})`);
      setPhase("review");
    }
  }

  const m = result?.metrics;
  const again = coached ? "Record again" : "Try again";
  const body = (
    <div className="space-y-5">
      {children(phase === "recording" ? sp.text : take, phase !== "recording" && !!take)}

      {phase === "idle" && <button className="btn" onClick={begin}><Icon name="mic" />{startLabel}</button>}
      {phase === "recording" && (
        <div className="space-y-4">
          <Bar value={sec} max={limitSec ?? goalSec ?? 60} label={limitSec ? `${Math.max(0, limitSec - sec)} seconds left` : goalSec ? `${sec} seconds, aim for ${goalSec} or more` : `${sec} seconds`} />
          {stream && <MicLevel stream={stream} />}
          <button className="btn" onClick={finish}><Icon name="stop" />Stop</button>
          <p className="text-muted">{sp.text || "Listening. Start speaking."}</p>
        </div>
      )}
      {clip && phase !== "recording" && (
        <div className="space-y-3 border-t border-rule/60 pt-5">
          <h3>Listen to yourself</h3>
          <Replay src={clip} />
          {take && <p className="text-muted">I heard: “{take}”</p>}
        </div>
      )}
      {phase === "review" && (
        <div className="flex flex-wrap items-center gap-5">
          <button className="btn" onClick={save}>{coached ? "Check my sentences" : "Save my result"}</button>
          <button className="link" onClick={discard}>{again}</button>
        </div>
      )}
      {phase === "saving" && <p>Saving</p>}
      {(err || sp.error) && <p role="alert" className="text-pillar-deep">{err || sp.error}</p>}

      {phase === "done" && result && m && (
        <div className="space-y-5">
          <Marquee>
            <p className="display text-4xl">{result.read ? `${result.read.got} of ${result.read.total} words` : `${m.wordCount} words spoken`}</p>
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
              <Stat label="Longest run" value={`${m.continuousSec} s`} />
              <Stat label="Words a minute" value={`${m.wpm}`} />
              <Stat label="Pauses" value={`${m.hesitations}`} />
              {coached && <Stat label="Keywords used" value={`${m.keywordsUsed.length}`} />}
              {coached && <Stat label="Chunks used" value={`${m.chunksUsed.length}`} />}
            </dl>
          </Marquee>
          {result.note && <p>{result.note}</p>}
          {coached && <Corrections attemptId={result.attemptId} are={result.are} auto />}
          <button className="btn-ghost" onClick={begin}><Icon name="mic" />{again}</button>
        </div>
      )}

      {past.length > 0 && (
        <details className="past border-t border-rule/60">
          <summary>Previous talks ({past.length})</summary>
          <div className="ruled">
            {past.map((h) => (
              <div key={h.id} className="space-y-3 py-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-muted">{when(h.created_at)}</span>
                  <b>{scoreText(type, h.score)}</b>
                </div>
                {!!h.sound && <SavedTalk id={h.id} />}
                {coached && <Corrections attemptId={h.id} saved={h.coach} />}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
  return coached ? <ConsentGate canRecord={canRecord} voiceConsent={voiceConsent}>{body}</ConsentGate> : body;
}

const HINTS = {
  answer: ["Answer", "Start with your opinion: “In my opinion, ...”"],
  reason: ["Reason", "Say why: “... because ...”"],
  example: ["Example", "Add one: “For example, when I ...”"],
} as const;

/** A.R.E score, then every sentence: what the student said → correct → upgrade. */
function Corrections({ attemptId, are, saved = null, auto = false }: { attemptId: number | null; are?: SpeakResult["are"]; saved?: Coach | null; auto?: boolean }) {
  const [coach, setCoach] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const asked = useRef(false);

  async function ask() {
    if (!attemptId) return;
    setBusy(true);
    setNote("");
    try {
      const r = await coachAttempt(attemptId);
      setCoach(r.coach);
      setNote(r.note ?? "");
    } catch {
      setNote("Could not reach the server. Your recording is saved. Please try again.");
    }
    setBusy(false);
  }
  useEffect(() => {
    if (!auto || asked.current) return; // the ref keeps dev double effects from spending two AI turns
    asked.current = true;
    void ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = coach ? { answer: coach.hasAnswer, reason: coach.hasReason, example: coach.hasExample } : are;
  return (
    <div className="space-y-4" aria-live="polite">
      {check && (
        <div>
          <h3>{areCount(check)} of 3 parts{!coach && <span className="font-normal text-muted"> (a quick check by key phrases)</span>}</h3>
          <ul>
            {(["answer", "reason", "example"] as const).map((k) => (
              <li key={k} className="flex items-start gap-2 py-1">
                <Icon name={check[k] ? "check" : "cross"} className={`mt-1 ${check[k] ? "text-good" : "text-pillar"}`} />
                <span>{HINTS[k][0]}{check[k] ? <span className="sr-only">: done</span> : `: ${HINTS[k][1]}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {coach && (
        <>
          <p className="text-lg font-bold">{coach.praise}</p>
          {coach.tips.length > 0 && <ul className="list-disc pl-6">{coach.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>}
          <ol className="ruled">
            {coach.sentences.map((s, i) => (
              <li key={i}>
                <dl className="grid gap-x-4 gap-y-1 py-4 sm:grid-cols-[6rem_1fr] [&>dt]:text-muted">
                  <dt>You said</dt><dd>{s.said}</dd>
                  <dt>Correct</dt><dd><SpeakButton text={s.correct} className="text-left">{s.correct}</SpeakButton></dd>
                  <dt>Upgrade</dt><dd><SpeakButton text={s.upgrade} className="text-left font-bold">{s.upgrade}</SpeakButton></dd>
                  {s.why && <><dt>Why</dt><dd className="text-muted">{s.why}</dd></>}
                </dl>
              </li>
            ))}
          </ol>
        </>
      )}
      {busy && <p>Checking your sentences one by one</p>}
      {note && <p>{note}</p>}
      {!coach && !busy && attemptId && <button className="btn-ghost" onClick={ask}>Correct my sentences</button>}
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div><dt className="text-[15px] text-fog">{label}</dt><dd className="text-xl font-bold">{value}</dd></div>
);
