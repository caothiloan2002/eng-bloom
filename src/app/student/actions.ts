"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { one, run } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { llm, takeAiQuota } from "@/lib/ai";
import { activitiesFor, getLesson, lessonData } from "@/lib/lessons";
import { dropRecordingsOf, keepRecording } from "@/lib/recordings";
import { review, type ChunkState } from "@/lib/srs";
import { areCount, areSignals, dialogueProgress, readTokens, SPEAK_TYPES, speakingMetrics, type AreCheck, type DialogueLine, type SpeakingMetrics } from "@/lib/speech";

/** Students must be assigned; teachers are allowed through for preview and nothing is saved for them. */
async function assignedLesson(lessonId: number) {
  const u = await requireUser();
  if (u.role === "teacher") return u;
  const ok = await one(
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
    (await one<ChunkState>(
      "select state, streak, due_at, last_correct_at from chunk_progress where student_id = ? and lesson_id = ? and chunk_id = ?",
      u.id,
      lessonId,
      chunkId,
    )) ?? { state: "new", streak: 0, due_at: 0, last_correct_at: 0 };
  const s = review(prev, correct);
  await run(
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
  await run("insert into attempts (student_id, lesson_id, activity_type, score, details) values (?, ?, ?, ?, ?)", u.id, lessonId, type, score, JSON.stringify(details));
  revalidatePath(`/student/lessons/${lessonId}`);
}

/** FR-A5 */
export async function setVoiceConsent(give: boolean) {
  const u = await requireUser("student");
  await run("update users set voice_consent_at = ? where id = ?", give ? new Date().toISOString() : null, u.id);
  if (!give) await dropRecordingsOf(u.id);
  revalidatePath("/student", "layout");
}

const Segments = z.array(z.object({ text: z.string(), start: z.number(), end: z.number() }));
export type SpeakResult = {
  /** null in teacher preview: nothing was saved. */
  attemptId: number | null;
  metrics: SpeakingMetrics;
  are: AreCheck;
  read: { got: number; total: number } | null;
  note?: string;
};

/** Saves one speaking attempt with its numbers, all computed by code (FR-E1, E3, E9). For opinion/are also the sound, which never goes to an AI. AI feedback is a separate step: coachAttempt. */
export async function saveRecording(lessonId: number, form: FormData): Promise<SpeakResult> {
  const u = await assignedLesson(lessonId);
  const d = lessonData((await getLesson(lessonId))!);
  const type = z.enum(SPEAK_TYPES).parse(form.get("type"));
  const segments = Segments.parse(JSON.parse(String(form.get("segments") || "[]")));
  const transcript = segments.map((s) => s.text).join(" ");
  const keywords = type === "are" ? d.are.keywords.map((k) => k.word) : d.opinion.keywords;
  const metrics = speakingMetrics(segments, keywords, d.chunks.map((c) => c.phrase));
  const are = areSignals(transcript, keywords);

  let lines: DialogueLine[] | undefined;
  if (type === "homework") lines = d.dialogue.map((t) => ({ speaker: t.speaker, tokens: readTokens(t.text) }));
  if (type === "disappearing") {
    const payload = JSON.parse((await activitiesFor(lessonId, true)).find((a) => a.type === type)?.payload ?? "{}") as { levels?: { level: number; lines: DialogueLine[] }[] };
    lines = payload.levels?.find((l) => l.level === Number(form.get("level")))?.lines;
    if (!lines) throw new Error("This activity is not available.");
  }
  const progress = lines && dialogueProgress(lines, transcript);
  const read = progress ? { got: progress.got, total: progress.total } : null;
  if (u.role === "teacher") return { attemptId: null, metrics, are, read, note: "Preview mode: nothing is saved and no AI is called. Students get AI corrections here." };

  if (!lines) {
    if (!transcript) throw new Error("No words were heard. Please record again.");
    if (!u.parent_consent || !u.voice_consent_at) throw new Error("Voice recording is not allowed yet.");
  }

  const score = read ? read.got / Math.max(1, read.total) : type === "are" ? areCount(are) : metrics.continuousSec;
  const attemptId = Number(
    (await run(
      "insert into attempts (student_id, lesson_id, activity_type, score, details) values (?, ?, ?, ?, ?)",
      u.id,
      lessonId,
      type,
      score,
      // Reading activities need no recording consent, so only their numbers are kept, not the student's words.
      JSON.stringify({ metrics, are, read, level: form.get("level"), transcript: lines ? undefined : transcript }),
    )).lastInsertRowid,
  );
  // The talk is saved already: a problem with the sound must not lose it.
  const kept = !!lines || (await keepSound(attemptId, form.get("audio")).catch((e) => console.error("keepSound", e)));
  revalidatePath(`/student/lessons/${lessonId}`);
  const note = metrics.wordCount < 5 ? "I could not hear you clearly. Please try again a little closer to the microphone." : kept ? undefined : "Your talk is saved, but without the sound.";
  return { attemptId, metrics, are, read, note };
}

async function keepSound(attemptId: number, audio: FormDataEntryValue | null) {
  // The type is sent back to browsers later, so only these two are accepted.
  const type = audio instanceof File && audio.type.match(/^audio\/(webm|mp4)/)?.[0];
  if (!type || !audio.size || audio.size > 4 * 1024 * 1024) return false;
  await keepRecording(attemptId, type, new Uint8Array(await audio.arrayBuffer()));
  return true;
}

const Coach = z.object({
  hasAnswer: z.boolean(),
  hasReason: z.boolean(),
  hasExample: z.boolean(),
  praise: z.string(),
  tips: z.array(z.string()).max(3),
  sentences: z.array(z.object({ said: z.string(), correct: z.string(), upgrade: z.string(), why: z.string() })),
});
export type Coach = z.infer<typeof Coach>;

/** FR-E4/E5/E7: corrects a saved talk sentence by sentence. Can be called again later if AI was off or failed. */
export async function coachAttempt(attemptId: number): Promise<{ coach: Coach | null; note?: string }> {
  const u = await requireUser("student");
  const a = await one<{ lesson_id: number; activity_type: string; score: number | null; details: string }>(
    "select lesson_id, activity_type, score, details from attempts where id = ? and student_id = ? and activity_type in ('opinion', 'are')",
    attemptId,
    u.id,
  );
  if (!a) throw new Error("Talk not found.");
  await assignedLesson(a.lesson_id);
  const details = JSON.parse(a.details) as { metrics?: SpeakingMetrics; transcript?: string; coach?: Coach };
  if (details.coach) return { coach: details.coach };
  if (!details.transcript || (details.metrics?.wordCount ?? 0) < 5) return { coach: null, note: "There are not enough words in this talk to correct." };
  if (!process.env.AI_MODEL) return { coach: null, note: "AI corrections are not turned on yet. Your talk is saved, so you can ask for corrections later." };
  if (!(await takeAiQuota(u.id))) return { coach: null, note: "You have used all your AI turns for today. Your talk is saved. Ask for corrections tomorrow!" };

  const d = lessonData((await getLesson(a.lesson_id))!);
  let coach: Coach;
  try {
    coach = await llm(
      `You coach a shy Vietnamese grade-10 student (A1-A2 speaking). You get an automatic transcript of their spoken opinion. It has no punctuation and may contain recognition mistakes.
1. Check whether the talk has an Answer, a Reason and an Example.
2. "sentences": split the WHOLE transcript into sentences, in order. For each one: "said" = the student's own words copied from the transcript; "correct" = the same sentence with only the grammar and word mistakes fixed (same text if it is already right); "upgrade" = a more natural B1 version with the same meaning, using a lesson chunk or keyword only where it fits; "why" = one short reason in simple A2 English. Never correct punctuation or capital letters. Never add ideas the student did not say.
3. "praise": one specific thing they did well, using the numbers given. "tips": at most 3 short tips in simple A2 English, kind tone, never scold.
Do NOT count anything yourself; use the provided metrics.`,
      JSON.stringify({ prompt: d.opinion.prompt, transcript: details.transcript.slice(0, 8000), metrics: details.metrics, keywords: d.opinion.keywords, chunks: d.chunks.map((c) => c.phrase) }),
      Coach,
    );
  } catch (e) {
    console.error("coachAttempt", e);
    return { coach: null, note: "The AI coach is not available right now. Your talk is saved, so you can ask for corrections later." };
  }
  const are: AreCheck = { answer: coach.hasAnswer, reason: coach.hasReason, example: coach.hasExample };
  await run("update attempts set details = ?, score = ? where id = ?", JSON.stringify({ ...details, are, coach }), a.activity_type === "are" ? areCount(are) : a.score, attemptId);
  revalidatePath(`/student/lessons/${a.lesson_id}`);
  return { coach };
}
