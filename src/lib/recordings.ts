import "server-only";
import type { User } from "./auth";
import { batch, one, run } from "./db";

/** The sound of student talks, kept 30 days. The app promises this to students and parents: change the texts too. */
const FRESH = "created_at >= datetime('now', '-30 days')";
const DROP_OLD: [string] = [`delete from recordings where not (${FRESH})`];
/** For a select on attempts: 1 when its sound can still be played. */
export const HAS_SOUND = `exists (select 1 from recordings r where r.attempt_id = attempts.id and r.${FRESH})`;

export const dropOldRecordings = () => run(...DROP_OLD);
export const keepRecording = (attemptId: number, type: string, data: Uint8Array) =>
  batch(DROP_OLD, ["insert into recordings (attempt_id, type, data) values (?, ?, ?)", attemptId, type, data]);

/** Only the teacher and the student who spoke can get it. */
export const findRecording = (attemptId: number, u: Pick<User, "id" | "role">) =>
  one<{ type: string; data: ArrayBuffer }>(
    `select r.type, r.data from recordings r join attempts a on a.id = r.attempt_id where a.id = ? and r.${FRESH} and (? = 'teacher' or a.student_id = ?)`,
    attemptId,
    u.role,
    u.id,
  );

/** After the student or the parents take back their consent. */
export const dropRecordingsOf = (studentId: number) => run("delete from recordings where attempt_id in (select id from attempts where student_id = ?)", studentId);
