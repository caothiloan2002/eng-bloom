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
  const { createLesson, deleteLesson, duplicateLesson, listLessons, setAudio } = await import("./library");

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
  await setAudio(id, ".mp3", new Uint8Array([1, 2]));
  await setAudio(id, ".mp3", new Uint8Array([7, 0, 255]));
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
  await deleteLesson(copy);
  assert.equal((await audio()).length, 0);
});

it("stops giving AI turns at the daily limit, even for parallel requests", async () => {
  process.env.AI_DAILY_LIMIT = "3";
  const { takeAiQuota } = await import("./ai");
  const turns = await Promise.all(Array.from({ length: 5 }, () => takeAiQuota(9)));
  assert.equal(turns.filter(Boolean).length, 3);
});
