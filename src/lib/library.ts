import "server-only";
import { randomUUID } from "node:crypto";
import { all, batch, run } from "./db";
import { getLesson, lessonData, lessonPrivate } from "./lessons";
import type { LessonData, LessonPrivate } from "./lesson-schema";
import { tracks } from "./script";

export type LibraryLesson = { id: number; title: string; level: string; status: "draft" | "published"; students: number; attempts: number };

/** Every lesson for the teacher's library, newest first. `attempts` is the student work that a delete would remove. */
export const listLessons = () =>
  all<LibraryLesson>(
    `select l.id, l.title, coalesce(json_extract(l.data, '$.level'), '') level, l.status,
            (select count(*) from assignments a where a.lesson_id = l.id) students,
            (select count(*) from attempts t where t.lesson_id = l.id) attempts
     from lessons l order by l.id desc`,
  );

function uniqueIds<T extends { id: string }>(items: T[], ...taken: string[]) {
  const seen = new Set(taken);
  return items.map((x) => {
    const id = x.id && !seen.has(x.id) ? x.id : randomUUID();
    seen.add(id);
    return { ...x, id };
  });
}

/** Chunk progress and audio are keyed by id, so a blank or repeated id gets its own; other ids never change (FR-B8). */
export const withIds = (data: LessonData): LessonData => ({ ...data, chunks: uniqueIds(data.chunks), moreAudio: uniqueIds(data.moreAudio, data.audioId) });

/** Adds a draft lesson and returns its id. */
export async function createLesson(l: { data: LessonData; private: LessonPrivate }, from: { sourceName?: string | null; sourceText?: string | null } = {}) {
  return Number(
    (await run(
      "insert into lessons (title, source_name, source_text, data, private) values (?, ?, ?, ?, ?)",
      l.data.title,
      from.sourceName ?? null,
      from.sourceText ?? null,
      JSON.stringify(withIds(l.data)),
      JSON.stringify(l.private),
    )).lastInsertRowid,
  );
}

/** Copies the content as a new draft that uses the same stored audio. Students, their progress and their talks stay with the original. */
export async function duplicateLesson(id: number) {
  const l = await getLesson(id);
  if (!l) return null;
  const data = lessonData(l);
  const copy = await createLesson({ data: { ...data, title: `${data.title} (copy)` }, private: lessonPrivate(l) }, { sourceName: l.source_name, sourceText: l.source_text });
  await run("insert into lesson_audio (lesson_id, track, name) select ?, track, name from lesson_audio where lesson_id = ?", copy, id);
  return copy;
}

/** Removes audio that no lesson points at any more. */
const DROP_UNUSED_AUDIO: [string] = ["delete from audio where not exists (select 1 from lesson_audio where name = audio.name)"];

/** Stores the audio of one track, in place of its old one. */
export function setAudio(id: number, track: string, ext: string, data: Uint8Array) {
  const name = randomUUID() + ext;
  return batch(["insert into audio (name, data) values (?, ?)", name, data], ["insert or replace into lesson_audio (lesson_id, track, name) values (?, ?, ?)", id, track, name], DROP_UNUSED_AUDIO);
}

/** Saves the edited content, and forgets the audio of tracks the teacher removed. */
export function updateLesson(id: number, data: LessonData, priv: LessonPrivate) {
  const kept = tracks(data).map((t) => t.id);
  return batch(
    ["update lessons set title = ?, data = ?, private = ?, version = version + 1, updated_at = datetime('now') where id = ?", data.title, JSON.stringify(data), JSON.stringify(priv), id],
    [`delete from lesson_audio where lesson_id = ? and track not in (${kept.map(() => "?").join(",")})`, id, ...kept],
    DROP_UNUSED_AUDIO,
  );
}

/** Deletes a lesson with all student progress and talks for it. Cannot be undone. */
export const deleteLesson = (id: number) =>
  batch(
    ["delete from chunk_progress where lesson_id = ?", id],
    ["delete from recordings where attempt_id in (select id from attempts where lesson_id = ?)", id],
    ["delete from attempts where lesson_id = ?", id],
    ["delete from activities where lesson_id = ?", id],
    ["delete from assignments where lesson_id = ?", id],
    ["delete from lesson_audio where lesson_id = ?", id],
    ["delete from lessons where id = ?", id],
    DROP_UNUSED_AUDIO,
  );
