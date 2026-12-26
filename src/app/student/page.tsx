import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, vnDay } from "@/lib/db";
import { activitiesFor, lessonData, REVIEW_ORDER, type LessonRow } from "@/lib/lessons";
import { isWordId } from "@/lib/srs";
import { lessonSteps, PART_LABEL, type Part } from "@/lib/steps";
import { LessonWindow } from "@/components/LessonWindow";

export default async function StudentHome() {
  const u = await requireUser("student");
  const rows = await all<LessonRow>(
    "select l.* from lessons l join assignments a on a.lesson_id = l.id where a.student_id = ? and l.status = 'published' order by l.id desc",
    u.id,
  );
  const lessons = await Promise.all(rows.map(async (l) => {
    const [activities, done, dueChunks] = await Promise.all([
      activitiesFor(l.id, true),
      all<{ t: string; last: string }>("select activity_type t, max(created_at) last from attempts where student_id = ? and lesson_id = ? group by activity_type", u.id, l.id),
      all<{ chunk_id: string }>("select chunk_id from chunk_progress where student_id = ? and lesson_id = ? and due_at <= unixepoch('subsec') * 1000", u.id, l.id),
    ]);
    const enabled = activities.map((a) => a.type);
    const dueWords = dueChunks.filter((c) => isWordId(c.chunk_id)).length;
    const due = dueChunks.length - dueWords;
    const tried = done.map((d) => d.t);
    return { id: l.id, title: l.title, enabled, done, tried, due, dueWords, ...lessonSteps(lessonData(l), enabled, tried) };
  }));

  // The newest lesson with something left; when everything is done, the newest one to review.
  const now = lessons.find((l) => l.next) ?? lessons[0];
  if (!now)
    return (
      <div className="night">
        <div className="wrap space-y-3 py-16"><h1>Hello, {u.display_name}</h1><p>Your teacher has not given you a lesson yet.</p></div>
      </div>
    );

  // FR-C3: review in a fixed order, cards when chunks or words are due, others when not done today.
  const today = vnDay();
  const doneToday = new Set(now.done.filter((d) => vnDay(new Date(d.last.replace(" ", "T") + "Z")) === today).map((d) => d.t));
  const review = REVIEW_ORDER.find((t) => now.enabled.includes(t) && (t === "flashcards" ? now.due > 0 : t === "wordcards" ? now.dueWords > 0 : !doneToday.has(t))) as Part | undefined;
  const part = now.next ?? review;
  const due = lessons.find((l) => l.due > 0 && l.enabled.includes("flashcards"));
  const others = lessons.filter((l) => l !== now);

  return (
    <>
      <div className="night">
        <div className="wrap grid items-center gap-8 py-8 md:grid-cols-[1fr_minmax(0,34rem)] md:py-14">
          <div className="space-y-5">
            <h1>{now.title}</h1>
            <p className="text-lg">{now.next ? `Next: ${PART_LABEL[now.next]}` : part ? `All steps done. Good to review: ${PART_LABEL[part]}` : "All done for today. Great work!"}</p>
            <Link href={`/student/lessons/${now.id}${part ? `#${part}` : ""}`} className="btn px-8 text-lg">{!now.next ? "Review" : now.tried.length ? "Continue" : "Start"}</Link>
          </div>
          <LessonWindow
            steps={now.steps}
            current={now.steps.find((s) => now.next && s.parts.includes(now.next))?.id}
            href={(s) => `/student/lessons/${now.id}#${s.parts.find((x) => !now.tried.includes(x)) ?? s.parts[0]}`}
          />
        </div>
      </div>
      <div className="wrap space-y-8 py-8">
        {due && part !== "flashcards" && (
          <p><Link href={`/student/lessons/${due.id}#flashcards`} className="link">Review {due.due} {due.due === 1 ? "chunk" : "chunks"} from {due.title}</Link></p>
        )}
        {others.length > 0 && (
          <section>
            <h2 className="mb-3">Other lessons</h2>
            <ul className="ruled border-y border-rule/60">
              {others.map((l) => {
                const n = l.steps.filter((s) => s.done).length;
                return (
                  <li key={l.id}>
                    <Link href={`/student/lessons/${l.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 py-2 hover:underline">
                      <b>{l.title}</b>
                      <span className="text-muted">{!l.next ? "Finished" : l.tried.length ? `${n} of ${l.steps.length} steps done` : "New"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
