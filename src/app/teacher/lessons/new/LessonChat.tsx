"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ActionForm } from "@/components/ActionForm";
import { AudioFrame } from "@/components/AudioFrame";
import { FileInput } from "@/components/FileInput";
import type { FormState } from "@/app/actions";
import { lastJsonBlock, parseLessonJson } from "@/lib/lesson-json";
import { lessonPrompt } from "@/lib/lesson-prompt";
import { newTrack, tracks, withScripts } from "@/lib/script";
import { createLessonFromJson, uploadAudio } from "../../actions";

type Lesson = ReturnType<typeof parseLessonJson>;
type Frame = { id: string; script: string; file: File | null };
const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");

/** Small Gemini chat beside the lesson it writes. A finished reply fills the preview by itself: no JSON, no copying. */
export function LessonChat({ hasKey, children }: { hasKey: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [draft, setLesson] = useState<Lesson | null>(null);
  const [problem, setProblem] = useState("");
  const [input, setInput] = useState("");
  const [pasted, setPasted] = useState("");
  const [copied, setCopied] = useState("");
  const [plan, setPlan] = useState("");
  const [frames, setFrames] = useState<Frame[]>([{ id: "main", script: "", file: null }]);
  const lesson = draft && { ...draft, data: withScripts(draft.data, frames) };
  const prompt = lessonPrompt(plan, frames.map((f) => f.script));
  const setFrame = (id: string, change: Partial<Frame>) => {
    setFrames((all) => all.map((f) => (f.id === id ? { ...f, ...change } : f)));
    setCopied("");
  };

  async function create(): Promise<FormState> {
    const r = await createLessonFromJson(JSON.stringify(lesson));
    if ("error" in r) return r;
    let failed = false;
    // One request per file: Vercel refuses requests above 4.5 MB.
    for (const { id, file } of frames) {
      if (!file) continue;
      const form = new FormData();
      form.set("audio", file);
      const up = await uploadAudio(r.id, id, undefined, form).catch(() => ({ error: "failed" }));
      if (up?.error) failed = true;
    }
    router.push(`/teacher/lessons/${r.id}${failed ? "?audio=failed" : ""}`);
    return { ok: "Created. Opening the lesson." };
  }

  /** A broken lesson never replaces the last good one. */
  function take(json: string) {
    try {
      setLesson(parseLessonJson(json));
      setProblem("");
    } catch (e) {
      setProblem((e as Error).message);
    }
  }
  const { messages, sendMessage, status, stop, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/teacher-chat" }),
    onFinish: ({ message, isError }) => {
      const text = textOf(message);
      const json = lastJsonBlock(text);
      if (json) take(json);
      else if (text.includes("```") && !isError) setProblem("The reply was cut off, so the lesson is not complete.");
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const log = useRef<HTMLDivElement>(null);
  // Braces matter: newer Chrome returns a promise from scrollTo, which React would take for a cleanup function.
  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight);
  }, [messages, status]);
  const send = (text: string) => {
    if (text.trim() && !busy) void sendMessage({ text });
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
      <section aria-label="Chat with Gemini" className="flex flex-col bg-soot text-paper lg:sticky lg:top-4 lg:order-last lg:h-[calc(100vh-2rem)] lg:max-h-[44rem]">
        <h2 className="px-5 pt-4 font-sans text-lg font-bold">Gemini</h2>
        <div ref={log} className="max-h-96 flex-1 space-y-4 overflow-y-auto p-5 lg:max-h-none" aria-live="polite">
          {!hasKey ? (
            <p>
              To chat, get a free key at <a className="underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>, paste it into the GEMINI_API_KEY line of .env.local, then restart the app. You only do this once.
            </p>
          ) : (
            !messages.length && <p className="text-fog">Describe the lesson you want, or paste your notes here. Do not send personal details about students.</p>
          )}
          {messages.map((m, i) => {
            const text = textOf(m);
            if (m.role === "user") return <p key={m.id} className="msg ml-8 bg-paper p-3 break-words whitespace-pre-wrap text-soot">{text}</p>;
            const writing = busy && i === messages.length - 1;
            return (
              <div key={m.id} className="msg break-words whitespace-pre-wrap">
                {text.replace(/```[\s\S]*?(```|$)/g, "").trim()}
                {text.includes("```") && <p className="text-bulb">{writing ? "Writing the lesson" : lastJsonBlock(text) ? "The lesson is in the panel beside this chat." : "The lesson is not complete."}</p>}
              </div>
            );
          })}
          {status === "submitted" && <p className="text-fog">Gemini is thinking</p>}
          {error && <p role="alert">{error.message}</p>}
        </div>
        {hasKey && (
          <form className="flex flex-col gap-3 border-t border-fog/30 p-4" onSubmit={(e) => { e.preventDefault(); if (busy) return; send(input); setInput(""); }}>
            <textarea
              className="input text-soot"
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                // isComposing: Enter also confirms a Vietnamese word in some keyboards.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); }
              }}
              aria-label="Message to Gemini"
              placeholder={lesson ? "What should change? For example: replace chunk 2" : "Write lesson 2 about weekend plans, 6 turns, 4 chunks"}
            />
            {busy ? <button type="button" className="btn-ghost border-paper" onClick={stop}>Stop</button> : <button className={lesson ? "btn-ghost border-paper" : "btn"}>Send</button>}
          </form>
        )}
      </section>

      <div className="space-y-6">
        {problem && (
          <div role="alert" className="border border-pillar bg-paper p-5">
            <p className="font-bold">This lesson cannot be used yet{lesson && ", so the previous one is kept"}.</p>
            <details><summary>What is wrong</summary><p className="whitespace-pre-wrap">{problem}</p></details>
            {hasKey && <button className="btn-ghost" disabled={busy} onClick={() => send(`That lesson cannot be used yet. Fix the problems below and send the whole lesson again:\n${problem}`)}>Ask Gemini to fix it</button>}
          </div>
        )}
        <section aria-label="Lesson preview" className="sheet">
          {lesson ? (
            <>
              <Preview lesson={lesson} />
              <ActionForm action={create} submit="Create draft" pendingText={frames.some((f) => f.file) ? "Creating and uploading the audio" : "Creating"} className="mt-8 flex flex-wrap items-center gap-4 border-t border-rule/60 pt-6">{null}</ActionForm>
              <p className="mt-2 text-muted">Students cannot see this lesson until you check and publish it.</p>
            </>
          ) : (
            <p className="py-10 text-center text-muted">The lesson appears here when Gemini finishes writing.</p>
          )}
        </section>
        <div className="ruled border-y border-rule/60">
          <details open={!hasKey}>
            <summary>Use gemini.google.com</summary>
            <ol className="list-decimal space-y-5 pb-6 pl-5">
              <li>
                <label className="block">
                  Lesson plan
                  <textarea className="input mt-1" rows={6} value={plan} onChange={(e) => { setPlan(e.target.value); setCopied(""); }} placeholder="Paste the plan here, or leave this empty and attach the file in Gemini." />
                </label>
              </li>
              <li>
                <p className="mb-2">Audio for the listening part, each with its own script. Leave this empty if you have none.</p>
                <div className="space-y-4">
                  {frames.map((f, i) => (
                    <AudioFrame key={f.id} n={i + 1} script={f.script} onScript={(script) => setFrame(f.id, { script })} onRemove={frames.length > 1 ? () => { setFrames(frames.filter((x) => x !== f)); setCopied(""); } : undefined}>
                      <FileInput name="audio" accept=".mp3,.m4a,.wav" label=".mp3, .m4a or .wav file, up to 4 MB" onFile={(file) => setFrame(f.id, { file })} />
                    </AudioFrame>
                  ))}
                  <button type="button" className="btn-ghost" onClick={() => setFrames([...frames, { id: newTrack().id, script: "", file: null }])}>Add another audio</button>
                </div>
              </li>
              <li>
                <p className="mb-2">Copy the prompt and send it to <a className="underline" href="https://gemini.google.com" target="_blank" rel="noreferrer">Gemini</a>.{!plan.trim() && " Attach your plan there, or write a topic in the prompt."}</p>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => navigator.clipboard.writeText(prompt).then(() => setCopied("Copied"), () => setCopied("Could not copy. Open the prompt below and copy it by hand."))}
                >
                  Copy prompt
                </button>
                <span role="status" className="ml-3 text-good">{copied}</span>
                <details><summary>Show the prompt</summary><pre className="max-h-72 overflow-auto bg-paper p-4 font-sans whitespace-pre-wrap">{prompt}</pre></details>
              </li>
              <li>
                <p className="mb-2">Paste the whole reply here.</p>
                <textarea className="input" rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Lesson JSON" />
                <button type="button" className="btn-ghost mt-2" disabled={!pasted.trim()} onClick={() => take(lastJsonBlock(pasted) ?? pasted)}>Preview</button>
              </li>
              <li>Check the lesson at the top of this page, then choose “Create draft”. The audio is saved with it.</li>
            </ol>
          </details>
          <details>
            <summary>Upload a plan or start blank</summary>
            <div className="space-y-4 pb-6">{children}</div>
          </details>
        </div>
      </div>
    </div>
  );
}

function Preview({ lesson: { data: d, private: priv } }: { lesson: Lesson }) {
  const secret = [...priv.listeningAnswers, ...priv.teacherScript, ...priv.pedagogyNotes, priv.roleplayTwist, ...priv.counterQuestions].filter(Boolean);
  return (
    <div className="space-y-7">
      <h2>{d.title}</h2>
      {d.uncertain.length > 0 && <p>Gemini was unsure in {d.uncertain.length} {d.uncertain.length === 1 ? "place" : "places"}. You will see them when you edit the draft.</p>}
      {tracks(d).map((a, n) => a.dialogue.length > 0 && <div key={a.id}><h3>{d.moreAudio.length ? `Audio ${n + 1}` : "Dialogue"}</h3>{a.dialogue.map((t, i) => <p key={i}><b>{t.speaker}:</b> {t.text}</p>)}</div>)}
      {d.chunks.length > 0 && (
        <div>
          <h3>Chunks</h3>
          <dl className="ruled">{d.chunks.map((c) => <div key={c.id} className="grid gap-x-6 py-2 sm:grid-cols-2"><dt className="font-bold">{c.phrase}</dt><dd>{c.meaning}</dd></div>)}</dl>
        </div>
      )}
      {d.listeningQuiz.length > 0 && (
        <div>
          <h3>Listening questions</h3>
          <ol className="list-decimal space-y-2 pl-6">{d.listeningQuiz.map((q, i) => <li key={i}>{q.question}<span className="block text-good">{q.options[q.answer]}</span></li>)}</ol>
        </div>
      )}
      {d.opinion.prompt && <div><h3>Opinion Talk</h3><p>{d.opinion.prompt}</p></div>}
      {d.roleplay.context && <div><h3>Role-play</h3><p>{d.roleplay.context}</p></div>}
      {d.homework.length > 0 && <div><h3>Homework</h3>{d.homework.map((h, i) => <p key={i}><b>{h.title}:</b> {h.instructions}</p>)}</div>}
      {secret.length > 0 && <details><summary>Teacher only</summary><ul className="list-disc pl-6">{secret.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
    </div>
  );
}
