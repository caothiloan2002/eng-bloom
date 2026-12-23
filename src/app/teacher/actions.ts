"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { batch, run } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { extractText } from "@/lib/extract";
import { activitiesFor, generateActivities, parseLessonText } from "@/lib/lessons";
import { LessonData, LessonPrivate } from "@/lib/lesson-schema";
import { parseLessonJson } from "@/lib/lesson-json";
import * as library from "@/lib/library";
import type { FormState } from "../actions";

const MB = 1024 * 1024; // Vercel refuses requests above 4.5 MB

export async function createStudent(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const login = String(form.get("login") || "").trim().toLowerCase();
  const name = String(form.get("name") || "").trim();
  const pw = String(form.get("password") || "");
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) return { error: "The username needs 3-30 characters: lowercase letters, numbers, . _ -" };
  if (pw.length < 6) return { error: "The temporary password needs at least 6 characters." };
  try {
    await run(
      "insert into users (role, login, display_name, pw_hash, must_change_pw, parent_consent) values ('student', ?, ?, ?, 1, ?)",
      login,
      name || login,
      hashPassword(pw),
      form.get("consent") ? 1 : 0,
    );
  } catch {
    return { error: "This username is already taken." };
  }
  revalidatePath("/teacher");
  return { ok: `Created ${login}. They will choose a new password at first login.` };
}

export async function toggleStudent(id: number, field: "parent_consent" | "disabled") {
  await requireUser("teacher");
  await run(`update users set ${field} = 1 - ${field} where id = ? and role = 'student'`, id);
  revalidatePath("/teacher");
}

export async function resetStudentPassword(id: number, form: FormData) {
  await requireUser("teacher");
  const pw = String(form.get("password") || "");
  if (pw.length >= 6) await run("update users set pw_hash = ?, must_change_pw = 1, failed = 0, locked_until = 0 where id = ? and role = 'student'", hashPassword(pw), id);
  revalidatePath("/teacher");
}

/** FR-B1, B2, B7: upload plan → extract text → AI parse → draft lesson. */
export async function uploadLesson(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const file = form.get("file") as File | null;
  if (!file || !file.size) return { error: "Choose a lesson plan file." };
  if (!/\.(docx|pdf)$/i.test(file.name)) return { error: "Only .docx and .pdf files are supported." };
  if (file.size > 4 * MB) return { error: "The file is larger than 4 MB." };
  const buf = Buffer.from(await file.arrayBuffer());
  let id: number;
  try {
    const text = await extractText(file.name, buf);
    if (text.trim().length < 50) return { error: "No text could be read from this file. Is it a scanned image?" };
    const parsed = await parseLessonText(text);
    parsed.data.title ||= file.name;
    id = await library.createLesson(parsed, { sourceName: file.name, sourceText: text });
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect(`/teacher/lessons/${id}`);
}

async function readAudio(file: File | null) {
  const ext = file?.name.match(/\.(mp3|m4a|wav)$/i)?.[0].toLowerCase();
  if (!file?.size || !ext) throw new Error("Choose an .mp3, .m4a or .wav file.");
  if (file.size > 4 * MB) throw new Error("The file is larger than 4 MB.");
  return [ext, new Uint8Array(await file.arrayBuffer())] as const;
}

/** Draft lesson from JSON, pasted by the teacher or drafted in the Gemini chat, with its mp3 if one was chosen. */
export async function createLessonFromJson(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  let id: number;
  try {
    const audio = form.has("audio") ? await readAudio(form.get("audio") as File) : null;
    id = await library.createLesson(parseLessonJson(String(form.get("json") || "")));
    if (audio) await library.setAudio(id, ...audio);
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect(`/teacher/lessons/${id}`);
}

/** Draft lesson with only a title, to fill in by hand. */
export async function createBlankLesson(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const title = String(form.get("title") || "").trim();
  if (!title) return { error: "Give the lesson a title." };
  redirect(`/teacher/lessons/${await library.createLesson({ data: LessonData.parse({ title }), private: LessonPrivate.parse({}) })}`);
}

export async function duplicateLesson(id: number) {
  await requireUser("teacher");
  const copy = await library.duplicateLesson(id);
  revalidatePath("/teacher");
  if (copy) redirect(`/teacher/lessons/${copy}`);
}

export async function removeLesson(id: number) {
  await requireUser("teacher");
  await library.deleteLesson(id);
  revalidatePath("/teacher");
}

/** Checks and stores the edited lesson; returns an error message, or null. */
async function storeLesson(id: number, form: FormData) {
  let data, priv;
  try {
    data = library.withChunkIds(LessonData.parse(JSON.parse(String(form.get("data")))));
    priv = LessonPrivate.parse(JSON.parse(String(form.get("private"))));
  } catch (e) {
    return `The lesson could not be saved: ${(e as Error).message.slice(0, 300)}`;
  }
  if (!data.title.trim()) return "Give the lesson a title.";
  await run(
    "update lessons set title = ?, data = ?, private = ?, version = version + 1, updated_at = datetime('now') where id = ?",
    data.title,
    JSON.stringify(data),
    JSON.stringify(priv),
    id,
  );
  return null;
}

/** FR-B4: save teacher edits. Progress is keyed by chunk id so editing a meaning keeps it (FR-B8). */
export async function saveLesson(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const error = await storeLesson(id, form);
  if (error) return { error };
  // A previewed draft has activities too, and they must follow the edit.
  if ((await activitiesFor(id, false)).length) {
    try {
      await generateActivities(id);
    } catch (e) {
      return { error: `Saved, but the activities could not be updated: ${(e as Error).message}` };
    }
  }
  revalidatePath(`/teacher/lessons/${id}`);
  return { ok: "Saved." };
}

/** FR-B5: dialogue audio; played in the Listen step. */
export async function uploadAudio(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  try {
    await library.setAudio(id, ...(await readAudio(form.get("audio") as File | null)));
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath(`/teacher/lessons/${id}`);
  return { ok: "Audio uploaded." };
}

/** FR-B6 + FR-D1: save what is on screen, generate activities, publish, assign to chosen students. */
export async function publishLesson(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const error = await storeLesson(id, form);
  if (error) return { error };
  const students = form.getAll("students").map(Number);
  let warning: string | null = null;
  try {
    warning = await generateActivities(id);
  } catch (e) {
    return { error: (e as Error).message };
  }
  await batch(
    ["update lessons set status = 'published' where id = ?", id],
    ["delete from assignments where lesson_id = ?", id],
    ...students.map((s): [string, number, number] => ["insert into assignments (lesson_id, student_id) values (?, ?)", id, s]),
  );
  revalidatePath(`/teacher/lessons/${id}`);
  return { ok: `Published to ${students.length} ${students.length === 1 ? "student" : "students"}.${warning ? " Note: " + warning : ""}` };
}

export async function unpublishLesson(id: number) {
  await requireUser("teacher");
  await run("update lessons set status = 'draft' where id = ?", id);
  revalidatePath(`/teacher/lessons/${id}`);
}

export async function toggleActivity(id: number, lessonId: number) {
  await requireUser("teacher");
  await run("update activities set enabled = 1 - enabled where id = ?", id);
  revalidatePath(`/teacher/lessons/${lessonId}`);
}
