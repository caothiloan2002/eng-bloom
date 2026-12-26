// Copy one lesson (content, audio, activities; no students or their work) from data/engbloom.db to Turso, all or nothing:
// node --conditions=react-server --env-file=.env.local --import tsx scripts/copy-lesson.mts <lessonId>
import assert from "node:assert/strict";
import { createClient, type Row } from "@libsql/client";
import { all, batch, one } from "../src/lib/db";

const id = Number(process.argv[2]);
if (!id) throw new Error("usage: copy-lesson.mts <lessonId>");
if (!process.env.TURSO_DATABASE_URL) throw new Error("TURSO_DATABASE_URL is empty: there is nowhere to copy to.");

const READ = {
  lessons: "select * from lessons where id = ?",
  audio: "select * from audio where name in (select name from lesson_audio where lesson_id = ?) order by name",
  lesson_audio: "select * from lesson_audio where lesson_id = ? order by track",
  activities: "select lesson_id, type, payload, enabled from activities where lesson_id = ? order by type",
};
const local = createClient({ url: "file:data/engbloom.db" });
const rows: [string, Row[]][] = [];
for (const [table, sql] of Object.entries(READ)) rows.push([table, (await local.execute({ sql, args: [id] })).rows]);
if (!rows[0][1].length) throw new Error(`Lesson ${id} is not in data/engbloom.db.`);

// The lesson keeps its id, so running this twice stops here instead of making a second copy.
const taken = await one<{ title: string }>("select title from lessons where id = ?", id);
if (taken) throw new Error(`Turso already has lesson ${id} (${taken.title}). Nothing was changed.`);

await batch(
  ...rows.flatMap(([table, list]) =>
    list.map((r): Parameters<typeof batch>[0] => {
      const cols = Object.keys(r);
      return [`insert into ${table} (${cols.join(", ")}) values (${cols.map(() => "?").join(", ")})`, ...cols.map((c) => (r[c] instanceof ArrayBuffer ? new Uint8Array(r[c]) : (r[c] as string | number | null)))];
    }),
  ),
);
for (const [table, list] of rows) {
  assert.deepEqual(await all(READ[table as keyof typeof READ], id), list.map((r) => ({ ...r })), `${table} differs after the copy`);
  console.log(table, list.length, "copied and compared");
}
