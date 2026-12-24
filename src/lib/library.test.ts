import { it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LessonData, LessonPrivate } from "./lesson-schema";

// db.ts opens ./data under the working directory: point it at a throwaway folder before it loads.
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), "eb-test-")));

it("creates, duplicates and deletes lessons without touching the other copy", async () => {
  const { all, one, run } = await import("./db");
  const { createLesson, deleteLesson, duplicateLesson, listLessons, setAudio, updateLesson } = await import("./library");

  const chunk = { phrase: "Come over", meaning: "ghé chơi", example: "" };
  const data = LessonData.parse({ title: "Weekend plans", level: "B1", chunks: [{ ...chunk, id: "come-over" }, { ...chunk, id: "" }, { ...chunk, id: "come-over" }] });
  const id = await createLesson({ data, private: LessonPrivate.parse({ roleplayTwist: "secret" }) });

  const ids = JSON.parse((await one<{ data: string }>("select data from lessons where id = ?", id))!.data).chunks.map((c: { id: string }) => c.id);
  assert.equal(ids[0], "come-over");
  assert.ok(ids[1]);
  assert.equal(new Set(ids).size, 3);

  await run("insert into users (id, role, login, display_name, pw_hash) values (9, 'student', 's', 'S', 'x')");
  await run("insert into assignments (lesson_id, student_id) values (?, 9)", id);
  await run("insert into chunk_progress (student_id, lesson_id, chunk_id) values (9, ?, 'come-over')", id);
  await run("insert into attempts (student_id, lesson_id, activity_type) values (9, ?, 'opinion')", id);

  const audio = () => all<{ name: string; data: ArrayBuffer }>("select name, data from audio");
  await setAudio(id, "main", ".mp3", new Uint8Array([1, 2]));
  await setAudio(id, "main", ".mp3", new Uint8Array([7, 0, 255]));
  const copy = (await duplicateLesson(id))!;
  const stored = await audio();
  assert.equal(stored.length, 1, "replaced audio is gone, and a copy stores nothing new");
  assert.deepEqual([...new Uint8Array(stored[0].data)], [7, 0, 255]);
  assert.equal(await duplicateLesson(999), null);
  assert.deepEqual(await listLessons(), [
    { id: copy, title: "Weekend plans (copy)", level: "B1", status: "draft", students: 0, attempts: 0 },
    { id, title: "Weekend plans", level: "B1", status: "draft", students: 1, attempts: 1 },
  ]);
  assert.match((await one<{ private: string }>("select private from lessons where id = ?", copy))!.private, /secret/);

  await deleteLesson(id);
  assert.deepEqual((await listLessons()).map((l) => l.id), [copy]);
  assert.equal((await all("select 1 from attempts union all select 1 from chunk_progress union all select 1 from assignments")).length, 0);
  assert.equal((await audio()).length, 1, "the copy still uses this audio");

  await setAudio(copy, "b", ".mp3", new Uint8Array([5]));
  assert.equal((await audio()).length, 2, "two audios in one lesson");
  await updateLesson(copy, LessonData.parse({ title: "T", audioId: "b" }), LessonPrivate.parse({}));
  assert.deepEqual((await audio()).map((a) => [...new Uint8Array(a.data)]), [[5]], "saving without a track drops only its audio");
  await deleteLesson(copy);
  assert.equal((await audio()).length, 0);
  assert.equal((await all("select 1 from lesson_audio")).length, 0);
});

it("lets only the teacher and the student who spoke hear a talk, for 30 days", async () => {
  const { all, run } = await import("./db");
  const { dropOldRecordings, dropRecordingsOf, findRecording, keepRecording } = await import("./recordings");
  const { deleteLesson } = await import("./library");
  await run("insert into lessons (id, title, data, private) values (40, 'T', '{}', '{}')");
  for (const [id, student] of [[1, 9], [2, 9], [3, 8]]) {
    await run("insert into attempts (id, student_id, lesson_id, activity_type) values (?, ?, 40, 'opinion')", id, student);
    await keepRecording(id, "audio/webm", new Uint8Array([id]));
  }
  const heard = async (id: number, u: { id: number; role: "teacher" | "student" }) => !!(await findRecording(id, u));
  assert.equal(await heard(1, { id: 9, role: "student" }), true);
  assert.equal(await heard(1, { id: 8, role: "student" }), false);
  assert.equal(await heard(1, { id: 100, role: "teacher" }), true);

  await run("update recordings set created_at = datetime('now', '-31 days') where attempt_id = 1");
  assert.equal(await heard(1, { id: 100, role: "teacher" }), false, "too old, even before it is deleted");
  await dropOldRecordings();
  const left = async () => (await all<{ id: number }>("select attempt_id id from recordings order by 1")).map((r) => r.id);
  assert.deepEqual(await left(), [2, 3]);
  await dropRecordingsOf(9);
  assert.deepEqual(await left(), [3]);
  await deleteLesson(40);
  assert.deepEqual(await left(), []);
});

it("stops giving AI turns at the daily limit, even for parallel requests", async () => {
  process.env.AI_DAILY_LIMIT = "3";
  const { takeAiQuota } = await import("./ai");
  const turns = await Promise.all(Array.from({ length: 5 }, () => takeAiQuota(9)));
  assert.equal(turns.filter(Boolean).length, 3);
});

it("moves the single audio of an old lesson to its first track, once", async () => {
  const { all, run } = await import("./db");
  await run("insert into lessons (id, title, data, private, audio_path) values (50, 'Old', '{}', '{}', 'old.mp3')");
  for (let i = 0; i < 2; i++) {
    globalThis.__db = undefined; // as after a restart
    assert.deepEqual(await all("select track, name from lesson_audio where lesson_id = 50"), [{ track: "main", name: "old.mp3" }]);
  }
});
