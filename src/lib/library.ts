import "server-only";
import { randomUUID } from "node:crypto";
import { all, batch, run } from "./db";
import { getLesson, lessonData, lessonPrivate } from "./lessons";
import type { LessonData, LessonPrivate } from "./lesson-schema";

export type LibraryLesson = { id: number; title: string; level: string; status: "draft" | "published"; students: number; attempts: number };

/** Every lesson for the teacher's library, newest first. `attempts` is the student work that a delete would remove. */
export const listLessons = () =>
  all<LibraryLesson>(
    `select l.id, l.title, coalesce(json_extract(l.data, '$.level'), '') level, l.status,
            (select count(*) from assignments a where a.lesson_id = l.id) students,
            (select count(*) from attempts t where t.lesson_id = l.id) attempts
     from lessons l order by l.id desc`,
  );

/** Chunk progress is keyed by id, so a new chunk with a blank or repeated id gets its own; existing ids never change (FR-B8). */
export function withChunkIds(data: LessonData): LessonData {
  const seen = new Set<string>();
  const chunks = data.chunks.map((c) => {
    const id = c.id && !seen.has(c.id) ? c.id : randomUUID();
    seen.add(id);
    return { ...c, id };
  });
  return { ...data, chunks };
}

/** Adds a draft lesson and returns its id. */
export async function createLesson(
  l: { data: LessonData; private: LessonPrivate },
  from: { sourceName?: string | null; sourceText?: string | null; audioPath?: string | null } = {},
) {
  return Number(
    (await run(
      "insert into lessons (title, source_name, source_text, audio_path, data, private) values (?, ?, ?, ?, ?, ?)",
      l.data.title,
      from.sourceName ?? null,
      from.sourceText ?? null,
      from.audioPath ?? null,
      JSON.stringify(withChunkIds(l.data)),
      JSON.stringify(l.private),
    )).lastInsertRowid,
  );
}

/** Copies the content as a new draft that uses the same stored audio. Students, their progress and their talks stay with the original. */
export async function duplicateLesson(id: number) {
  const l = await getLesson(id);
  if (!l) return null;
  const data = lessonData(l);
  return createLesson(
    { data: { ...data, title: `${data.title} (copy)` }, private: lessonPrivate(l) },
    { sourceName: l.source_name, sourceText: l.source_text, audioPath: l.audio_path },
  );
}

/** Removes audio that no lesson points at any more. */
const DROP_UNUSED_AUDIO: [string] = ["delete from audio where not exists (select 1 from lessons where audio_path = audio.name)"];

/** Stores the dialogue audio of a lesson, in place of the old one. */
export function setAudio(id: number, ext: string, data: Uint8Array) {
  const name = randomUUID() + ext;
  return batch(["insert into audio (name, data) values (?, ?)", name, data], ["update lessons set audio_path = ? where id = ?", name, id], DROP_UNUSED_AUDIO);
}

/** Deletes a lesson with all student progress and talks for it. Cannot be undone. */
export const deleteLesson = (id: number) =>
  batch(
    ["delete from chunk_progress where lesson_id = ?", id],
    ["delete from attempts where lesson_id = ?", id],
    ["delete from activities where lesson_id = ?", id],
    ["delete from assignments where lesson_id = ?", id],
    ["delete from lessons where id = ?", id],
    DROP_UNUSED_AUDIO,
  );
