"use client";
import { useEffect, useState } from "react";
import type { LessonData } from "@/lib/lesson-schema";
import { SpeakButton } from "@/components/SpeakButton";
import { AreBuilder, Disappearing, Flashcards, ListenDialogue, OpinionTalk, Quiz } from "./activities";

const FILTERS = ["All", "Listening", "Dialogue", "Chunks", "Speaking", "Role-play", "Homework"] as const;
type Filter = (typeof FILTERS)[number];

export type Props = {
  lessonId: number;
  data: LessonData;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  activities: Record<string, any>;
  progress: Record<string, { state: string; due: number }>;
  history: { id: number; activity_type: string; score: number | null; created_at: string; audio_path: string | null }[];
  audioUrl: string | null;
  canRecord: boolean;
  voiceConsent: boolean;
};

function Section({ id, title, group, filter, children }: { id: string; title: string; group: Filter | Filter[]; filter: Filter; children: React.ReactNode }) {
  if (filter !== "All" && ![group].flat().includes(filter)) return null;
  return (
    <section id={id} className="card scroll-mt-20 space-y-3">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function LessonView(p: Props) {
  const { data: d, activities: a } = p;
  const [filter, setFilter] = useState<Filter>("All");
  const [showScript, setShowScript] = useState(false);
  const key = `eb-filter-${p.lessonId}`;

  // Remember the chosen filter. Deep links (#type from "Review today") show everything.
  useEffect(() => {
    const saved = localStorage.getItem(key) as Filter | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && FILTERS.includes(saved) && !location.hash) setFilter(saved);
  }, [key]);
  const choose = (f: Filter) => {
    setFilter(f);
    localStorage.setItem(key, f);
  };

  const recordProps = { lessonId: p.lessonId, canRecord: p.canRecord, voiceConsent: p.voiceConsent };

  return (
    <div className="space-y-5">
      <h1>{d.title}</h1>
      {d.objectives.length > 0 && <p className="text-sm text-slate-600">🎯 Goals: {d.objectives.join(" · ")}</p>}
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap gap-2 bg-rose-50/90 px-1 py-2 backdrop-blur">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => choose(f)} className={`rounded-full px-3 py-1 text-sm ${filter === f ? "bg-rose-600 text-white" : "bg-white border"}`}>
            {f}
          </button>
        ))}
      </div>

      {d.thisOrThat.length > 0 && (
        <Section id="warmup" title="1. Warm-up: This or That" group="Speaking" filter={filter}>
          <ul className="list-disc pl-6">{d.thisOrThat.map((q, i) => <li key={i}>{q}</li>)}</ul>
        </Section>
      )}

      <Section id="quiz" title="2a. Listen and catch the main idea" group={["Listening", "Dialogue"]} filter={filter}>
        {p.audioUrl ? <audio src={p.audioUrl} controls className="w-full" /> : <ListenDialogue dialogue={d.dialogue} />}
        <button type="button" className="btn-ghost" onClick={() => setShowScript(!showScript)} aria-expanded={showScript}>
          {showScript ? "🙈 Hide script" : "👁 Show script"}
        </button>
        {showScript && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
            <pre className="whitespace-pre-wrap font-sans">{d.dialogue.map((t) => `${t.speaker}: ${t.text}`).join("\n")}</pre>
            {d.pronunciationNotes.length > 0 && <p className="rounded bg-amber-50 p-2">🗣️ {d.pronunciationNotes.join(" · ")}</p>}
          </div>
        )}
        {a.quiz ? <Quiz lessonId={p.lessonId} type="quiz" questions={a.quiz.questions} transcript={d.dialogue} /> : <ul className="list-decimal pl-6">{d.listeningQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul>}
      </Section>

      <Section id="flashcards" title="2b. Chunks" group="Chunks" filter={filter}>
        <div className="grid gap-2 sm:grid-cols-2">
          {d.chunks.map((c) => (
            <div key={c.id} className="rounded-lg border p-3">
              <SpeakButton text={c.phrase} className="font-semibold text-rose-700" label={`Listen to ${c.phrase}`}>{c.phrase}</SpeakButton>
              <div className="text-sm">{c.meaning}</div>
              {c.example && <div className="text-sm italic text-slate-500">{c.example}</div>}
              <div className="mt-1 text-xs text-slate-400">{{ known: "Known", learning: "Learning" }[p.progress[c.id]?.state ?? ""] ?? "New"}</div>
            </div>
          ))}
        </div>
        {a.flashcards && <Flashcards lessonId={p.lessonId} chunks={d.chunks} progress={p.progress} />}
        {a.chunkquiz && (
          <div id="chunkquiz" className="mt-2 space-y-2 border-t pt-3">
            <h3 className="font-semibold">Chunk quiz</h3>
            <Quiz lessonId={p.lessonId} type="chunkquiz" questions={a.chunkquiz.questions} />
          </div>
        )}
      </Section>

      {a.disappearing && (
        <Section id="disappearing" title="3a. Disappearing Dialogue" group="Dialogue" filter={filter}>
          <Disappearing lessonId={p.lessonId} levels={a.disappearing.levels} />
        </Section>
      )}

      <Section id="are" title="3b. The A.R.E framework" group="Speaking" filter={filter}>
        {a.are ? <AreBuilder lessonId={p.lessonId} are={a.are} /> : <p className="text-sm text-slate-500">No A.R.E framework in this lesson.</p>}
      </Section>

      {a.roleplay && (
        <Section id="roleplay" title="4a. Role-play with a Twist" group="Role-play" filter={filter}>
          <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
            <p><b>Situation:</b> {a.roleplay.context}</p>
            <p><b>Your role:</b> {a.roleplay.studentRole}</p>
            <p><b>You are talking to:</b> {a.roleplay.aiRole}</p>
            <p>Use at least {a.roleplay.minChunks} chunks from this lesson.</p>
          </div>
          <p className="text-xs text-slate-500">Voice role-play with AI is coming in a later version. Practise with your teacher for now.</p>
        </Section>
      )}

      {a.opinion && (
        <Section id="opinion" title="4b. 1-minute Opinion Talk" group="Speaking" filter={filter}>
          <OpinionTalk {...recordProps} opinion={a.opinion} history={p.history.filter((h) => h.activity_type === "opinion")} />
        </Section>
      )}

      {d.upgrades.length > 0 && (
        <Section id="upgrades" title="5a. Sentence Upgrade" group="Speaking" filter={filter}>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th>Before</th><th>After</th><th>Note</th></tr></thead>
            <tbody>
              {d.upgrades.map((u, i) => (
                <tr key={i} className="border-t align-top">
                  <td className="py-1 text-slate-500 line-through">{u.before}</td>
                  <td><SpeakButton text={u.after} className="text-left font-medium">{u.after}</SpeakButton></td>
                  <td>{u.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {d.homework.length > 0 && (
        <Section id="homework" title="5b. Homework" group="Homework" filter={filter}>
          {d.homework.map((h, i) => (
            <div key={i} className="rounded-lg border p-3"><b>{h.title}</b><p className="text-sm">{h.instructions}</p></div>
          ))}
          <p className="text-xs text-slate-500">Submitting recordings for homework is coming in a later version.</p>
        </Section>
      )}
    </div>
  );
}
