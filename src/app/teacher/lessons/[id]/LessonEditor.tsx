"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import type { FormState } from "@/app/actions";
import type { LessonData, LessonPrivate } from "@/lib/lesson-schema";
import { newTrack, parseScript, scriptText, tracks, withTracks, type Track } from "@/lib/script";
import { ActionForm } from "@/components/ActionForm";
import { AudioFrame } from "@/components/AudioFrame";
import { FileInput } from "@/components/FileInput";
import { Icon } from "@/components/Icon";
import { publishLesson, saveLesson, uploadAudio } from "../../actions";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

const LABEL: Record<string, string> = {
  title: "Title", level: "Level", objectives: "Objectives", thisOrThat: "Warm-up questions", listeningQuestions: "Open listening questions",
  listeningQuiz: "Multiple-choice questions", question: "Question", options: "Options", answer: "Correct answer", explain: "Explanation",
  dialogue: "Turns", speaker: "Speaker", text: "Line", pronunciationNotes: "Pronunciation notes",
  chunks: "Chunks", phrase: "Phrase", meaning: "Meaning", example: "Example",
  answers: "Answers", reasons: "Reasons", examples: "Examples", keywords: "Keywords", word: "Word", patterns: "Sentence patterns", pattern: "Pattern, with ... for the part to fill in",
  context: "Situation", studentRole: "Student's role", aiRole: "Partner's role", tasks: "What to do, step by step", starter: "The student's first sentence", minChunks: "Chunks to use, at least",
  prompt: "Question", targetKeywords: "Keywords to use", upgrades: "Sentences", before: "Before", after: "After", note: "Note",
  homework: "Homework", instructions: "Instructions", slides: "Slides", body: "Text",
  listeningAnswers: "Listening answers", teacherScript: "Teacher script", pedagogyNotes: "Teaching notes", roleplayTwist: "Role-play twist", counterQuestions: "Counter-questions",
};
/** Kept in the data but of no use to the teacher here. */
const HIDDEN = ["id", "startSec", "endSec"];
/** What "Add" adds to a list; lists not named here hold plain text. */
const NEW_ITEM: Record<string, () => Json> = {
  listeningQuiz: () => ({ question: "", options: ["", "", "", ""], answer: 0, explain: "" }),
  dialogue: () => ({ speaker: "", text: "", startSec: null, endSec: null }),
  chunks: () => ({ id: `c-${Date.now().toString(36)}`, phrase: "", meaning: "", example: "" }),
  "are.keywords": () => ({ word: "", meaning: "", example: "" }),
  "are.patterns": () => ({ pattern: "", meaning: "", example: "" }),
  upgrades: () => ({ before: "", after: "", note: "" }),
  homework: () => ({ title: "", instructions: "" }),
  slides: () => ({ title: "", body: "" }),
};
const GROUPS: [string, (keyof LessonData)[]][] = [
  ["Basics", ["title", "level", "objectives"]],
  ["Listening", ["thisOrThat", "listeningQuiz", "listeningQuestions"]],
  ["Dialogue", ["dialogue", "pronunciationNotes"]],
  ["Chunks", ["chunks"]],
  ["A.R.E", ["are"]],
  ["Opinion Talk", ["opinion"]],
  ["Role-play", ["roleplay"]],
  ["Sentence upgrades", ["upgrades"]],
  ["Homework", ["homework"]],
  ["Slides", ["slides"]],
];

/** Generic field editor: every field editable, arrays get add/remove (FR-B4). */
function Field({ value, onChange, path, label, uncertain }: { value: Json; onChange: (v: Json) => void; path: string; label: string; uncertain: string[] }) {
  const flag = uncertain.includes(path) ? "outline-3 outline-bulb" : "";
  if (typeof value === "string")
    // One element for any length: swapping input and textarea while typing would drop the cursor.
    return <textarea aria-label={label} className={`input field-sizing-content resize-none ${flag}`} rows={1} value={value} onChange={(e) => onChange(e.target.value)} />;
  if (typeof value === "number") return <input aria-label={label} type="number" min={0} className={`input max-w-28 ${flag}`} value={value} onChange={(e) => onChange(Number(e.target.value))} />;
  if (Array.isArray(value))
    return (
      <div className={`space-y-3 ${flag}`}>
        {value.map((item, i) => (
          <div key={i} className={`flex items-start gap-2 ${typeof item === "object" ? "border-t border-rule/60 pt-3" : ""}`}>
            <div className="min-w-0 flex-1">
              <Field value={item} label={`${label} ${i + 1}`} path={`${path}[${i}]`} uncertain={uncertain} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} />
            </div>
            {i > 0 && <button type="button" className="grid size-11 shrink-0 cursor-pointer place-items-center" aria-label={`Move ${label} ${i + 1} up`} onClick={() => onChange(value.with(i - 1, item).with(i, value[i - 1]))}><Icon name="up" /></button>}
            <button type="button" className="grid size-11 shrink-0 cursor-pointer place-items-center text-pillar-deep" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="cross" /></button>
          </div>
        ))}
        <button type="button" className="link" onClick={() => onChange([...value, NEW_ITEM[path]?.() ?? ""])}>Add</button>
      </div>
    );
  if (!value || typeof value !== "object") return null;
  return (
    <div className="space-y-3">
      {Object.entries(value).filter(([k]) => !HIDDEN.includes(k)).map(([k, v]) => {
        const at = path ? `${path}.${k}` : k;
        const set = (nv: Json) => onChange({ ...value, [k]: nv });
        return (
          <div key={k}>
            <div className="mb-1 text-muted">{LABEL[k] ?? k}</div>
            {k === "answer" && Array.isArray(value.options) ? (
              <select aria-label={LABEL.answer} className="input" value={Number(v)} onChange={(e) => set(Number(e.target.value))}>
                {value.options.map((o, i) => <option key={i} value={i}>{String(o) || `Option ${i + 1}`}</option>)}
              </select>
            ) : (
              <Field value={v} label={LABEL[k] ?? k} path={at} uncertain={uncertain} onChange={set} />
            )}
          </div>
        );
      })}
    </div>
  );
}

type Props = {
  id: number;
  published: boolean;
  students: { id: number; display_name: string; assigned: number }[];
  sourceText: string;
  data: LessonData;
  priv: LessonPrivate;
  /** Address of each uploaded audio, by track id. */
  audio: Record<string, string>;
  audioFailed: boolean;
  parts: React.ReactNode;
  unpublish: React.ReactNode;
};

export function LessonEditor({ id, published, students, sourceText, data: initData, priv: initPriv, audio, audioFailed, parts, unpublish }: Props) {
  const router = useRouter();
  const [data, setData] = useState(initData);
  const [priv, setPriv] = useState(initPriv);
  const [typing, setTyping] = useState<{ id: string; text: string } | null>(null); // a script while it is being typed; otherwise it comes from the turns
  const list = tracks(data);
  const setList = (l: Track[]) => setData(withTracks(data, l));
  const [chosen, setChosen] = useState(() => students.filter((s) => s.assigned).map((s) => s.id));
  const snapshot = JSON.stringify([data, priv, chosen]);
  const [saved, setSaved] = useState(snapshot);
  const dirty = snapshot !== saved;
  const uncertain = data.uncertain.map((x) => x.replace(/^data\./, ""));
  // Decided once: a group must not close under the teacher's hands when the flags are cleared.
  const [open] = useState(() => new Set(uncertain.map((x) => x.split(/[.[]/)[0])));

  // Not a <form>: React would reset the fields after each save.
  const [state, act, pending] = useActionState(async (_: FormState, todo: "save" | "publish" | "preview"): Promise<FormState> => {
    const form = new FormData();
    form.set("data", JSON.stringify(data));
    form.set("private", JSON.stringify(priv));
    chosen.forEach((s) => form.append("students", String(s)));
    const r = await (todo === "publish" ? publishLesson : saveLesson)(id, undefined, form);
    if (!r?.error) {
      setSaved(snapshot);
      if (todo === "preview") router.push(`/teacher/lessons/${id}/preview`);
    }
    return r;
  }, undefined);
  const go = (todo: "save" | "publish" | "preview") => startTransition(() => act(todo));

  return (
    <div className="wrap max-w-4xl pt-8">
      <h1>{data.title}</h1>
      <p className="mt-2 mb-6 text-muted">{published ? "Published" : "Draft. Students cannot see it yet."}</p>

      {data.uncertain.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-2 border-bulb bg-paper p-4">
          <p className="flex-1 basis-64">The AI was unsure in {data.uncertain.length} {data.uncertain.length === 1 ? "place" : "places"}. Those groups are open, and the fields to check have a yellow outline.</p>
          <button type="button" className="btn-ghost" onClick={() => setData({ ...data, uncertain: [] })}>I have checked them</button>
        </div>
      )}

      <div className="ruled border-y border-rule/60">
        {GROUPS.map(([name, keys]) => (
          <details key={name} open={keys.some((k) => open.has(k)) || (audioFailed && name === "Listening")}>
            <summary className="py-2 text-lg">{name}</summary>
            <div className="space-y-5 pb-8">
              {name === "Listening" && (
                <>
                  {audioFailed && <p role="alert" className="border border-pillar bg-paper p-4">The lesson was created, but not every audio was uploaded. Add the missing ones here.</p>}
                  <p className="text-muted">Each audio has its own script, one turn per line. Audio 1 is also the dialogue students practise later in the lesson.</p>
                  {list.map((t, i) => (
                    <AudioFrame
                      key={t.id}
                      n={i + 1}
                      script={typing?.id === t.id ? typing.text : scriptText(t.dialogue)}
                      onScript={(text) => { setTyping({ id: t.id, text }); setList(list.map((x) => (x === t ? { ...t, dialogue: parseScript(text) } : x))); }}
                      onBlur={() => setTyping(null)}
                      onUp={i > 0 ? () => setList(list.with(i - 1, t).with(i, list[i - 1])) : undefined}
                      onRemove={list.length > 1 || audio[t.id] || t.dialogue.length ? () => setList(list.filter((x) => x !== t)) : undefined}
                    >
                      {audio[t.id] ? <audio src={audio[t.id]} controls className="w-full" /> : <p>No audio yet. Students will hear the browser voice.</p>}
                      <ActionForm action={uploadAudio.bind(null, id, t.id)} submit={audio[t.id] ? "Replace audio" : "Upload audio"} pendingText="Uploading" className="flex flex-wrap items-end gap-3 [&_.btn]:border [&_.btn]:border-soot [&_.btn]:bg-transparent [&_.btn]:text-soot">
                        <FileInput name="audio" accept=".mp3,.m4a,.wav" label=".mp3, .m4a or .wav file, up to 4 MB" />
                      </ActionForm>
                    </AudioFrame>
                  ))}
                  <button type="button" className="btn-ghost" onClick={() => setList([...list, newTrack()])}>Add another audio</button>
                </>
              )}
              {name === "A.R.E" && (data.are.keywords.length < 10 || data.are.patterns.length < 2) && (
                <p>Students learn the keywords with cards and a quiz before they speak. Aim for at least 10 keywords and 2 sentence patterns. This lesson has {data.are.keywords.length} and {data.are.patterns.length}.</p>
              )}
              {keys.map((k) => (
                <div key={k}>
                  {keys.length > 1 && <h2 className="mb-2 font-sans text-lg font-bold">{LABEL[k]}</h2>}
                  <Field value={data[k] as Json} label={LABEL[k] ?? name} path={k} uncertain={uncertain} onChange={(v) => setData({ ...data, [k]: v })} />
                </div>
              ))}
            </div>
          </details>
        ))}
        <details>
          <summary className="py-2 text-lg">Teacher only</summary>
          <div className="pb-8"><Field value={priv as unknown as Json} label="" path="" uncertain={[]} onChange={(v) => setPriv(v as unknown as LessonPrivate)} /></div>
        </details>
        {sourceText && (
          <details>
            <summary className="py-2 text-lg">Original plan</summary>
            <pre className="pb-8 font-sans whitespace-pre-wrap">{sourceText}</pre>
          </details>
        )}
      </div>

      <section className="my-10">
        <h2 className="mb-3">Assign to students</h2>
        <div className="flex flex-wrap gap-x-8">
          {students.map((s) => (
            <label key={s.id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="students" className="size-5" checked={chosen.includes(s.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s.id] : chosen.filter((x) => x !== s.id))} />
              {s.display_name}
            </label>
          ))}
          {!students.length && <p>No students yet. Add one on the Lessons page.</p>}
        </div>
        {parts}
        {unpublish}
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-soot bg-stone px-4 py-3">
        {dirty ? <button type="button" className="btn-ghost" disabled={pending} onClick={() => go("preview")}>Save and preview</button> : <Link href={`/teacher/lessons/${id}/preview`} className="btn-ghost">Preview</Link>}
        {!published && <button type="button" className="btn-ghost" disabled={pending || !dirty} onClick={() => go("save")}>Save</button>}
        {/* A published lesson has one save: content and students together, straight to the student. */}
        <button type="button" className="btn" disabled={pending || (published && !dirty)} onClick={() => go("publish")}>{published ? "Save for students" : "Publish"}</button>
        <p role="status" className={`min-w-0 flex-1 basis-40 ${state?.error ? "text-pillar-deep" : ""}`}>{pending ? "Saving" : state?.error ?? (dirty ? "Unsaved changes" : state?.ok)}</p>
      </div>
    </div>
  );
}
