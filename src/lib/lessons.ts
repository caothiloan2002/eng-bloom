import "server-only";
import { z } from "zod";
import { all, batch, one } from "./db";
import { llm } from "./ai";
import { LessonData, LessonPrivate, ParsedLesson } from "./lesson-schema";
import { maskLine } from "./speech";
import { scriptText, tracks } from "./script";
import { buildChunkQuiz } from "./quiz";
import { wordCards } from "./srs";
import { SPEAKING_RULES } from "./lesson-prompt";

export type LessonRow = {
  id: number;
  title: string;
  status: "draft" | "published";
  version: number;
  source_name: string | null;
  source_text: string | null;
  data: string;
  private: string;
};

export const getLesson = (id: number) => one<LessonRow>("select * from lessons where id = ?", id);
/** Address of each uploaded audio, by track id. */
export const audioUrls = async (id: number) =>
  Object.fromEntries((await all<{ track: string; name: string }>("select track, name from lesson_audio where lesson_id = ?", id)).map((r) => [r.track, `/api/files/${r.name}`]));
export const lessonData = (l: LessonRow) => LessonData.parse(JSON.parse(l.data));
export const lessonPrivate = (l: LessonRow) => LessonPrivate.parse(JSON.parse(l.private));

const PARSE_PROMPT = `You convert an English Speaking 1-1 lesson plan (written by a Vietnamese teacher, may mix Vietnamese and English) into structured data.
Rules:
- Copy content verbatim from the plan. NEVER invent chunks, answers, dialogue lines or questions that are not in the plan.
- "data" is shown to students. "private" is teacher-only: suggested teacher lines/scripts, model answers to listening questions, pedagogy notes (e.g. Delayed Error Correction), the role-play plot twist, counter-argument questions for the opinion talk.
- chunks[].id: short stable slug of the phrase, e.g. "how-did-go". meaning in Vietnamese as written. example: an example sentence from the plan, or "" if none.
- dialogue: one item per turn, in order, startSec/endSec null. audioId: "main". If the plan has more than one audio script, "dialogue" is the first and "moreAudio" has one item for each of the others.
- slides: the slides shown to students (Slide 1..N), title + body text.
- opinion.keywords: the A.R.E keywords the student should use. targetKeywords from the lesson goal (default 3).
- Two parts may be new, because students cannot do them without: if you write any of it yourself, add "are.keywords", "are.patterns" or "roleplay" to data.uncertain.
${SPEAKING_RULES}
- If another section is missing or you are unsure about a field, leave it empty and add its path (e.g. "chunks[2].example") to data.uncertain.`;

export async function parseLessonText(text: string) {
  return llm(PARSE_PROMPT, text.slice(0, 60_000), ParsedLesson);
}

const Quiz = z.object({
  questions: z.array(
    z.object({ question: z.string(), options: z.array(z.string()).length(4), correct: z.number().int().min(0).max(3), explain: z.string() }),
  ),
});
export type QuizPayload = z.infer<typeof Quiz>;

/**
 * FR-D1: build the activity set once at publish time and store it. Everything is built by code from the approved lesson;
 * the AI is only a fallback to draft the listening quiz when the teacher has not written one. Returns a warning if that fallback failed.
 */
export async function generateActivities(lessonId: number): Promise<string | null> {
  let warning: string | null = null;
  const l = (await getLesson(lessonId))!;
  const d = lessonData(l);
  const p = lessonPrivate(l);
  const protectedPhrases = [...d.chunks.map((c) => c.phrase), ...d.opinion.keywords, ...d.are.keywords.map((k) => k.word)];

  const acts: Record<string, unknown> = {
    flashcards: { chunks: d.chunks },
    disappearing: {
      levels: ([1, 2] as const).map((level) => ({
        level,
        lines: d.dialogue.map((t) => ({ speaker: t.speaker, tokens: maskLine(t.text, protectedPhrases, level) })),
      })),
    },
    are: d.are,
    opinion: { prompt: d.opinion.prompt, keywords: d.opinion.keywords, target: d.opinion.targetKeywords },
    roleplay: d.roleplay,
  };

  const written = d.listeningQuiz
    .filter((q) => q.options.length >= 2 && q.options[q.answer])
    .map((q) => ({ question: q.question, options: q.options, correct: q.answer, explain: q.explain }));
  const chunkQuiz = buildChunkQuiz(d.chunks);
  if (chunkQuiz.length) acts.chunkquiz = { questions: chunkQuiz };
  const words = wordCards(d.are.keywords);
  if (words.length) acts.wordcards = { words };
  const wordQuiz = buildChunkQuiz(words, "word");
  if (wordQuiz.length) acts.wordquiz = { questions: wordQuiz };
  if (written.length) acts.quiz = { questions: written };
  else if (d.listeningQuestions.length) {
    try {
    const quiz = await llm(
      `Write a multiple-choice listening quiz for Vietnamese A1-A2 speaking students. One question per listening question given.
Exactly 4 options each, exactly ONE correct (it must match the teacher's model answer), 3 plausible distractors drawn from the dialogue context, short simple-English explanation. Do not add facts outside the dialogue.`,
      JSON.stringify({
        dialogues: tracks(d).map((t) => scriptText(t.dialogue)),
        questions: d.listeningQuestions,
        modelAnswers: p.listeningAnswers,
      }),
      Quiz,
    );
    acts.quiz = quiz;
    } catch (e) {
      warning = `The listening quiz could not be created (${(e as Error).message}). Students will see the list of questions instead.`;
    }
  }

  const types = Object.keys(acts);
  await batch(
    [`delete from activities where lesson_id = ? and type not in (${types.map(() => "?").join(",")})`, lessonId, ...types],
    ...Object.entries(acts).map(([type, payload]): [string, number, string, string] => [
      `insert into activities (lesson_id, type, payload) values (?, ?, ?)
       on conflict (lesson_id, type) do update set payload = excluded.payload`,
      lessonId,
      type,
      JSON.stringify(payload),
    ]),
  );
  return warning;
}

export const ACTIVITY_LABEL: Record<string, string> = {
  quiz: "Listening quiz",
  flashcards: "Chunk flashcards",
  chunkquiz: "Chunk quiz",
  disappearing: "Disappearing Dialogue",
  wordcards: "Word flashcards",
  wordquiz: "Word quiz",
  are: "Build an A.R.E answer",
  opinion: "1-minute Opinion Talk",
  roleplay: "Role-play card",
  homework: "Homework: read the dialogue",
};
/** Order used by "Review today" (FR-C3). */
export const REVIEW_ORDER = ["quiz", "flashcards", "chunkquiz", "disappearing", "wordcards", "wordquiz", "are", "opinion"];

export async function activitiesFor(lessonId: number, onlyEnabled: boolean) {
  return (await all<{ id: number; type: string; payload: string; enabled: number }>(
    `select id, type, payload, enabled from activities where lesson_id = ? ${onlyEnabled ? "and enabled = 1" : ""}`,
    lessonId,
  )).sort((a, b) => Object.keys(ACTIVITY_LABEL).indexOf(a.type) - Object.keys(ACTIVITY_LABEL).indexOf(b.type));
}
