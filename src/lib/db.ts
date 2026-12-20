import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "./password";

export const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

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
  audio_path text,
  data text not null,      -- LessonData json (student-visible)
  private text not null,   -- LessonPrivate json (teacher only, never sent to students)
  updated_at text not null default (datetime('now'))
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
  audio_path text,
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
  var __db: DatabaseSync | undefined;
}

function open() {
  const db = new DatabaseSync(path.join(DATA_DIR, "engbloom.db"));
  db.exec("pragma journal_mode = wal; pragma foreign_keys = on;");
  db.exec(SCHEMA);
  const { TEACHER_EMAIL, TEACHER_PASSWORD } = process.env;
  const hasTeacher = db.prepare("select 1 from users where role='teacher'").get();
  if (!hasTeacher && TEACHER_EMAIL && TEACHER_PASSWORD) {
    db.prepare(
      "insert or ignore into users (role, login, display_name, pw_hash) values ('teacher', ?, 'Giáo viên', ?)",
    ).run(TEACHER_EMAIL.toLowerCase(), hashPassword(TEACHER_PASSWORD));
  }
  return db;
}

export const db = (globalThis.__db ??= open());

export type Row = Record<string, string | number | null>;
// node:sqlite returns null-prototype rows, which React refuses to pass to Client Components: copy them into plain objects.
const plain = <T>(r: unknown) => (r ? ({ ...(r as object) } as T) : undefined);
export const one = <T = Row>(sql: string, ...args: (string | number | null)[]) => plain<T>(db.prepare(sql).get(...args));
export const all = <T = Row>(sql: string, ...args: (string | number | null)[]) => db.prepare(sql).all(...args).map((r) => plain<T>(r) as T);
export const run = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).run(...args);

/** Vietnam calendar day, used for AI quota and streaks. */
export const vnDay = (d = new Date()) =>
  new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
