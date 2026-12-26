import { z } from "zod";

const Dialogue = z.array(
  z.object({
    speaker: z.string(),
    text: z.string(),
    startSec: z.number().nullable().default(null),
    endSec: z.number().nullable().default(null),
  }),
);

/** Student-visible lesson content (SRS §4). */
export const LessonData = z.object({
  title: z.string(),
  level: z.string().default(""),
  objectives: z.array(z.string()).default([]),
  thisOrThat: z.array(z.string()).default([]),
  listeningQuestions: z.array(z.string()).default([]),
  /** Multiple-choice listening quiz; `answer` is the index of the right option (options are shuffled on the client). */
  listeningQuiz: z
    .array(z.object({ question: z.string(), options: z.array(z.string()), answer: z.number().int().default(0), explain: z.string().default("") }))
    .default([]),
  /** Script of the first audio, which is also the dialogue the student practises. Its mp3 is stored under `audioId`. */
  dialogue: Dialogue.default([]),
  audioId: z.string().default("main"),
  /** Further audios, for listening only. Use tracks() in script.ts to read all of them. */
  moreAudio: z.array(z.object({ id: z.string(), dialogue: Dialogue.default([]) })).default([]),
  pronunciationNotes: z.array(z.string()).default([]),
  chunks: z
    .array(z.object({ id: z.string(), phrase: z.string(), meaning: z.string(), example: z.string().default("") }))
    .default([]),
  are: z
    .object({
      answers: z.array(z.string()).default([]),
      reasons: z.array(z.string()).default([]),
      examples: z.array(z.string()).default([]),
      /** Learned with flashcards and a quiz before the student speaks. */
      keywords: z.array(z.object({ word: z.string(), meaning: z.string(), example: z.string().default("") })).default([]),
      /** Sentence patterns; "..." is the part the student fills in. */
      patterns: z.array(z.object({ pattern: z.string(), meaning: z.string().default(""), example: z.string().default("") })).default([]),
    })
    .default({ answers: [], reasons: [], examples: [], keywords: [], patterns: [] }),
  roleplay: z
    .object({ context: z.string(), studentRole: z.string(), aiRole: z.string(), tasks: z.array(z.string()).default([]), starter: z.string().default(""), minChunks: z.number().default(2) })
    .default({ context: "", studentRole: "", aiRole: "", tasks: [], starter: "", minChunks: 2 }),
  opinion: z
    .object({ prompt: z.string(), keywords: z.array(z.string()).default([]), targetKeywords: z.number().default(3) })
    .default({ prompt: "", keywords: [], targetKeywords: 3 }),
  upgrades: z.array(z.object({ before: z.string(), after: z.string(), note: z.string().default("") })).default([]),
  homework: z.array(z.object({ title: z.string(), instructions: z.string() })).default([]),
  slides: z.array(z.object({ title: z.string(), body: z.string() })).default([]),
  /** Field paths the AI was unsure about (FR-B2), shown highlighted in review. */
  uncertain: z.array(z.string()).default([]),
});
export type LessonData = z.infer<typeof LessonData>;

/** Teacher-only content (FR-B3). Stored in a separate column, never sent to student pages. */
export const LessonPrivate = z.object({
  listeningAnswers: z.array(z.string()).default([]),
  teacherScript: z.array(z.string()).default([]),
  pedagogyNotes: z.array(z.string()).default([]),
  roleplayTwist: z.string().default(""),
  counterQuestions: z.array(z.string()).default([]),
});
export type LessonPrivate = z.infer<typeof LessonPrivate>;

export const ParsedLesson = z.object({ data: LessonData, private: LessonPrivate });
