import "server-only";
import fs from "node:fs";
import { createClient, type Client } from "@libsql/client";
import { hashPassword } from "./password";

const SCHEMA = `
create table if not exists users (
  id integer primary key,
  role text not null check (role in ('teacher','student')),
  login text not null unique,
  display_name text not null,
  pw_hash text not null,
  must_change_pw integer not null default 0,
  parent_consent integer not null default 0,
  voice_consent_at text,
  disabled integer not null default 0,
  failed integer not null default 0,
  locked_until integer not null default 0
);
create table if not exists lessons (
  id integer primary key,
  title text not null,
  status text not null default 'draft' check (status in ('draft','published')),
  version integer not null default 1,
  source_name text,
  source_text text,
  audio_path text,         -- not used any more: open() moves it to lesson_audio
  data text not null,      -- LessonData json (student-visible)
  private text not null,   -- LessonPrivate json (teacher only, never sent to students)
  updated_at text not null default (datetime('now'))
);
create table if not exists audio (
  name text primary key,   -- random id + file extension
  data blob not null
);
create table if not exists lesson_audio (
  lesson_id integer not null references lessons(id) on delete cascade,
  track text not null,     -- LessonData audioId or moreAudio[].id
  name text not null,      -- audio.name; a duplicated lesson points at the same audio
  primary key (lesson_id, track)
);
create table if not exists activities (
  id integer primary key,
  lesson_id integer not null references lessons(id) on delete cascade,
  type text not null,
  payload text not null,
  enabled integer not null default 1,
  unique (lesson_id, type)
);
create table if not exists assignments (
  lesson_id integer not null references lessons(id) on delete cascade,
  student_id integer not null references users(id) on delete cascade,
  primary key (lesson_id, student_id)
);
create table if not exists chunk_progress (
  student_id integer not null,
  lesson_id integer not null,
  chunk_id text not null,
  state text not null default 'new',
  streak integer not null default 0,
  due_at integer not null default 0,
  last_correct_at integer not null default 0,
  primary key (student_id, lesson_id, chunk_id)
);
create table if not exists attempts (
  id integer primary key,
  student_id integer not null,
  lesson_id integer not null,
  activity_type text not null,
  score real,
  details text,
  created_at text not null default (datetime('now'))
);
create table if not exists recordings (
  attempt_id integer primary key, -- the talk; see recordings.ts for who may listen and for how long
  type text not null,
  data blob not null,
  created_at text not null default (datetime('now'))
);
create table if not exists ai_usage (
  user_id integer not null,
  day text not null,
  count integer not null default 0,
  primary key (user_id, day)
);
`;

declare global {
  var __db: Promise<Client> | undefined;
}

/** Turso when TURSO_DATABASE_URL is set (Vercel), otherwise a SQLite file in ./data. Same client, same SQL. */
function connect() {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  if (process.env.VERCEL) throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN: Vercel cannot keep a local database file.");
  fs.mkdirSync("data", { recursive: true });
  return createClient({ url: "file:data/engbloom.db" });
}

async function open() {
  const db = connect();
  await db.executeMultiple(SCHEMA);
  const { TEACHER_EMAIL, TEACHER_PASSWORD } = process.env;
  if (TEACHER_EMAIL && TEACHER_PASSWORD && !(await db.execute("select 1 from users where role = 'teacher'")).rows.length) {
    await db.execute({
      sql: "insert or ignore into users (role, login, display_name, pw_hash) values ('teacher', ?, 'Teacher', ?)",
      args: [TEACHER_EMAIL.toLowerCase(), hashPassword(TEACHER_PASSWORD)],
    });
  }
  // Lessons from when each had a single audio.
  await db.batch(
    ["insert or ignore into lesson_audio (lesson_id, track, name) select id, 'main', audio_path from lessons where audio_path is not null", "update lessons set audio_path = null where audio_path is not null"],
    "write",
  );
  // Installs seeded before the UI became English-only.
  await db.execute("update users set display_name = 'Teacher' where role = 'teacher' and display_name = 'Giáo viên'");
  return db;
}

/** Opened on first use. A failed start is not remembered, so the next request tries again. */
const db = () =>
  (globalThis.__db ??= open().catch((e) => {
    globalThis.__db = undefined;
    throw e;
  }));

type Arg = string | number | null | Uint8Array;
export type Row = Record<string, string | number | null>;
export const run = async (sql: string, ...args: Arg[]) => (await db()).execute({ sql, args });
// Rows also carry numeric keys and a length: copy them into the plain objects React can pass to Client Components.
export const all = async <T = Row>(sql: string, ...args: Arg[]) => (await run(sql, ...args)).rows.map((r) => ({ ...r }) as T);
export const one = async <T = Row>(sql: string, ...args: Arg[]) => (await all<T>(sql, ...args)).at(0);
/** All statements succeed, or none does. */
export const batch = async (...statements: [string, ...Arg[]][]) => (await db()).batch(statements.map(([sql, ...args]) => ({ sql, args })), "write");

/** Vietnam calendar day, used for AI quota and streaks. */
export const vnDay = (d = new Date()) =>
  new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
