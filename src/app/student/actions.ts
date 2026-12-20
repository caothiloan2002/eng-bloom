"use server";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { one, run, UPLOAD_DIR } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { llm, takeAiQuota } from "@/lib/ai";
import { getLesson, lessonData } from "@/lib/lessons";
import { review, type ChunkState } from "@/lib/srs";
import { speakingMetrics, type Segment, type SpeakingMetrics } from "@/lib/speech";

/** Students must be assigned; teachers are allowed through for preview and nothing is saved for them. */
async function assignedLesson(lessonId: number) {
  const u = await requireUser();
  if (u.role === "teacher") return u;
  const ok = one(
    "select 1 from assignments a join lessons l on l.id = a.lesson_id where a.lesson_id = ? and a.student_id = ? and l.status = 'published'",
    lessonId,
    u.id,
  );
  if (!ok) throw new Error("This lesson is not assigned to you.");
  return u;
}

export async function reviewChunk(lessonId: number, chunkId: string, correct: boolean) {
  const u = await assignedLesson(lessonId);
  if (u.role === "teacher") return correct ? "learning" : "new";
  const prev =
    one<ChunkState>(
      "select state, streak, due_at, last_correct_at from chunk_progress where student_id = ? and lesson_id = ? and chunk_id = ?",
      u.id,
      lessonId,
      chunkId,
    ) ?? { state: "new", streak: 0, due_at: 0, last_correct_at: 0 };
  const s = review(prev, correct);
  run(
    `insert into chunk_progress (student_id, lesson_id, chunk_id, state, streak, due_at, last_correct_at) values (?, ?, ?, ?, ?, ?, ?)
     on conflict (student_id, lesson_id, chunk_id) do update set state = excluded.state, streak = excluded.streak, due_at = excluded.due_at, last_correct_at = excluded.last_correct_at`,
    u.id,
    lessonId,
    chunkId,
    s.state,
    s.streak,
    s.due_at,
    s.last_correct_at,
  );
  return s.state;
}

export async function saveAttempt(lessonId: number, type: string, score: number | null, details: unknown) {
  const u = await assignedLesson(lessonId);
  if (u.role === "teacher") return;
  run("insert into attempts (student_id, lesson_id, activity_type, score, details) values (?, ?, ?, ?, ?)", u.id, lessonId, type, score, JSON.stringify(details));
  revalidatePath(`/student/lessons/${lessonId}`);
}

/** FR-A5 */
export async function setVoiceConsent(give: boolean) {
  const u = await requireUser("student");
  run("update users set voice_consent_at = ? where id = ?", give ? new Date().toISOString() : null, u.id);
  revalidatePath("/student", "layout");
}

const Feedback = z.object({
  hasAnswer: z.boolean(),
  hasReason: z.boolean(),
  hasExample: z.boolean(),
  praise: z.string(),
  tips: z.array(z.string()).max(3),
});
export type OpinionResult = { metrics: SpeakingMetrics; feedback: z.infer<typeof Feedback> | null; note?: string };

/** FR-E3/E4/E5/E7: Opinion Talk. Metrics by code; LLM only checks A.R.E and writes ≤3 kind tips. */
export async function scoreOpinion(lessonId: number, form: FormData): Promise<OpinionResult> {
  const u = await assignedLesson(lessonId);
  const d = lessonData(getLesson(lessonId)!);
  const segments = JSON.parse(String(form.get("segments") || "[]")) as Segment[];
  const metrics = speakingMetrics(segments, d.opinion.keywords, d.chunks.map((c) => c.phrase));
  if (u.role === "teacher") return { metrics, feedback: null, note: "Preview mode: nothing is saved and no AI is called. Students get AI feedback here." };
  if (!u.parent_consent || !u.voice_consent_at) throw new Error("Voice recording is not allowed yet.");
  const transcript = segments.map((s) => s.text).join(" ");

  let audioPath: string | null = null;
  const audio = form.get("audio") as File | null;
  if (audio?.size) {
    audioPath = `rec-${u.id}-${randomUUID()}${audio.type.includes("mp4") ? ".m4a" : ".webm"}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, audioPath), Buffer.from(await audio.arrayBuffer()));
  }

  let feedback: OpinionResult["feedback"] = null;
  let note: string | undefined;
  if (metrics.wordCount < 5) note = "I could not hear you clearly. Please try again a little closer to the microphone.";
  else if (!process.env.AI_MODEL) note = undefined; // AI feedback is optional: numbers by code are still saved and shown
  else if (!takeAiQuota(u.id)) note = "You have used all your AI turns for today. Your numbers are saved. Try again tomorrow for feedback!";
  else {
    try {
      feedback = await llm(
        `You coach a shy Vietnamese grade-10 student (A1-A2 speaking). Check whether their 1-minute opinion has Answer, Reason, Example.
Write "praise": one specific thing they did well, using the numbers given. "tips": at most 3 short tips in simple A2 English, kind tone, never scold.
Do NOT count anything yourself; use the provided metrics.`,
        JSON.stringify({ prompt: d.opinion.prompt, transcript, metrics, targetKeywords: d.opinion.targetKeywords }),
        Feedback,
      );
    } catch (e) {
      note = (e as Error).message;
    }
  }
  const are = feedback ? [feedback.hasAnswer, feedback.hasReason, feedback.hasExample].filter(Boolean).length : null;
  run(
    "insert into attempts (student_id, lesson_id, activity_type, score, details, audio_path) values (?, ?, 'opinion', ?, ?, ?)",
    u.id,
    lessonId,
    metrics.continuousSec,
    JSON.stringify({ metrics, are, feedback, transcript }),
    audioPath,
  );
  revalidatePath(`/student/lessons/${lessonId}`);
  return { metrics, feedback, note };
}
