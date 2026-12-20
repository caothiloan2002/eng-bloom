import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, vnDay } from "@/lib/db";
import { ACTIVITY_LABEL, REVIEW_ORDER } from "@/lib/lessons";

export default async function StudentHome() {
  const u = await requireUser("student");
  const lessons = all<{ id: number; title: string }>(
    "select l.id, l.title from lessons l join assignments a on a.lesson_id = l.id where a.student_id = ? and l.status = 'published' order by l.id desc",
    u.id,
  );
  const today = vnDay();
  const rows = lessons.map((l) => {
    const enabled = all<{ type: string }>("select type from activities where lesson_id = ? and enabled = 1 and type != 'roleplay'", l.id).map((r) => r.type);
    const done = all<{ activity_type: string; last: string }>(
      "select activity_type, max(created_at) last from attempts where student_id = ? and lesson_id = ? group by activity_type",
      u.id,
      l.id,
    );
    const doneSet = new Set(done.map((d) => d.activity_type));
    const doneToday = new Set(done.filter((d) => vnDay(new Date(d.last.replace(" ", "T") + "Z")) === today).map((d) => d.activity_type));
    const due = all("select 1 from chunk_progress where student_id = ? and lesson_id = ? and due_at <= unixepoch('subsec') * 1000", u.id, l.id).length;
    const pct = enabled.length ? Math.round((enabled.filter((t) => doneSet.has(t)).length / enabled.length) * 100) : 0;
    // FR-C3: suggest by fixed order; flashcards when chunks are due or never studied, others when not done today.
    const suggest = REVIEW_ORDER.filter((t) => enabled.includes(t) && (t === "flashcards" ? due > 0 || !doneSet.has(t) : !doneToday.has(t)));
    return { ...l, pct, suggest };
  });
  const suggestions = rows.flatMap((r) => r.suggest.map((t) => ({ lesson: r, type: t }))).slice(0, 5);

  return (
    <div className="space-y-6">
      <section className="card">
        <h2 className="mb-3">🌸 Review today</h2>
        {suggestions.length ? (
          <ol className="space-y-2">
            {suggestions.map((s, i) => (
              <li key={i}>
                <Link href={`/student/lessons/${s.lesson.id}#${s.type}`} className="flex items-center justify-between rounded-lg border p-3 hover:bg-rose-50">
                  <span>{i + 1}. {ACTIVITY_LABEL[s.type]}</span>
                  <span className="text-xs text-slate-500">{s.lesson.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-slate-500">You have finished today&apos;s review. Great job! 🎉</p>
        )}
      </section>
      <section className="card">
        <h2 className="mb-3">Your lessons</h2>
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/student/lessons/${r.id}`} className="block rounded-lg border p-3 hover:bg-rose-50">
                <div className="flex justify-between">
                  <b>{r.title}</b>
                  <span className="text-sm">{r.pct === 0 ? "Not started" : r.pct === 100 ? "Completed" : "In progress"}</span>
                </div>
                <div className="mt-2 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-rose-500" style={{ width: `${r.pct}%` }} /></div>
              </Link>
            </li>
          ))}
          {!rows.length && <li className="text-slate-500">Your teacher has not assigned a lesson yet.</li>}
        </ul>
      </section>
    </div>
  );
}
