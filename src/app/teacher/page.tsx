import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { ACTIVITY_LABEL } from "@/lib/lessons";
import { listLessons } from "@/lib/library";
import { scoreText } from "@/lib/speech";
import { when } from "@/lib/steps";
import { createStudent, resetStudentPassword, toggleStudent } from "./actions";
import { LessonLibrary } from "./LessonLibrary";

export default async function TeacherHome() {
  await requireUser("teacher");
  const students = await all<{ id: number; login: string; display_name: string; parent_consent: number; disabled: number; last: string | null }>(
    `select u.id, u.login, u.display_name, u.parent_consent, u.disabled,
            (select max(created_at) from attempts a where a.student_id = u.id) last
     from users u where role = 'student' order by u.id`,
  );
  const talks = await all<{ id: number; name: string; title: string; created_at: string; activity_type: string; score: number | null; said: string | null }>(
    `select a.id, u.display_name name, l.title, a.created_at, a.activity_type, a.score, json_extract(a.details, '$.transcript') said from attempts a
     join users u on u.id = a.student_id join lessons l on l.id = a.lesson_id
     where a.activity_type in ('opinion', 'are', 'homework') order by a.id desc limit 10`,
  );

  return (
    <div className="wrap space-y-12 py-8 sm:py-12">
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h1>Lessons</h1>
          <Link href="/teacher/lessons/new" className="btn">New lesson</Link>
        </div>
        <LessonLibrary lessons={await listLessons()} />
      </section>

      <section>
        <h2 className="mb-4">Students</h2>
        <div className="ruled border-y border-rule/60">
          {students.map((s) => (
            <details key={s.id}>
              <summary className="py-2">
                {s.display_name}
                <span className="ml-3 font-normal text-muted">
                  {s.disabled ? "Account locked" : s.last ? `Last practised ${when(s.last)}` : "Has not practised yet"}
                  {!s.parent_consent && ", no recording consent"}
                </span>
              </summary>
              <div className="space-y-4 pb-6">
                <p>Username: <b>{s.login}</b></p>
                <div className="flex flex-wrap items-center gap-3">
                  <form action={toggleStudent.bind(null, s.id, "parent_consent")}>
                    <button className="btn-ghost">{s.parent_consent ? "Withdraw recording consent" : "Parent agreed to recording"}</button>
                  </form>
                  <form action={toggleStudent.bind(null, s.id, "disabled")}>
                    <button className="btn-ghost">{s.disabled ? "Unlock account" : "Lock account"}</button>
                  </form>
                </div>
                <form action={resetStudentPassword.bind(null, s.id)} className="flex max-w-md flex-wrap items-end gap-3">
                  <label className="flex-1">New temporary password<input name="password" className="input mt-1" minLength={6} required autoComplete="off" /></label>
                  <button className="btn-ghost">Reset</button>
                </form>
              </div>
            </details>
          ))}
          <details>
            <summary className="py-2 underline underline-offset-4">Add a student</summary>
            <ActionForm action={createStudent} submit="Create account" pendingText="Creating" className="max-w-md space-y-3 pb-6">
              <label className="block">Display name<input name="name" className="input mt-1" autoComplete="off" /></label>
              <label className="block">Username<input name="login" className="input mt-1" autoComplete="off" required /></label>
              <label className="block">Temporary password<input name="password" className="input mt-1" autoComplete="off" required /></label>
              <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="consent" className="size-5" />A parent agreed to voice recording</label>
            </ActionForm>
          </details>
        </div>
      </section>

      <section>
        <h2 className="mb-4">Recent talks</h2>
        <ul className="ruled border-y border-rule/60">
          {talks.map((r) => (
            <li key={r.id} className="grid items-center gap-x-6 gap-y-1 py-3 md:grid-cols-[1fr_1fr_2fr]">
              <span><b>{r.name}</b> <span className="text-muted">{when(r.created_at)}</span></span>
              <span>{ACTIVITY_LABEL[r.activity_type]}: {scoreText(r.activity_type, r.score)}<span className="block text-muted">{r.title}</span></span>
              {r.said && <span>“{r.said}”</span>}
            </li>
          ))}
          {!talks.length && <li className="py-4">No talks yet.</li>}
        </ul>
      </section>
    </div>
  );
}
