import { z } from "zod";
import { LessonData, LessonPrivate } from "./lesson-schema";

// Strict: a misspelled or foreign section must be reported, not silently dropped from the lesson.
const LessonJson = z.strictObject({ data: LessonData.strict(), private: LessonPrivate.strict().prefault({}) });

/** Accepts {data, private} or just the student-visible lesson. Throws an Error the teacher can read. */
export function parseLessonJson(text: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`The JSON has a syntax error: ${(e as Error).message}`);
  }
  const r = LessonJson.safeParse(raw && typeof raw === "object" && "data" in raw ? raw : { data: raw });
  if (!r.success) throw new Error(`The JSON does not match the lesson format:\n${z.prettifyError(r.error)}`);
  return r.data;
}

/** The last complete ```json block in a chat reply. */
export const lastJsonBlock = (text: string) => [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].at(-1)?.[1].trim();
