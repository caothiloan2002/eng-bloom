import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { activitiesFor, getLesson, lessonData } from "@/lib/lessons";
import { LessonView } from "./LessonView";

export default async function StudentLesson({ params }: PageProps<"/student/lessons/[id]">) {
  const u = await requireUser("student");
  const id = Number((await params).id);
  const assigned = await one("select 1 from assignments a join lessons l on l.id = a.lesson_id where a.lesson_id = ? and a.student_id = ? and l.status = 'published'", id, u.id);
  const l = await getLesson(id);
  if (!assigned || !l) notFound();
  // Only the student-visible `data` column is read here; `private` (teacher-only) never leaves the server (FR-B3).
  const data = lessonData(l);
  const activities = Object.fromEntries((await activitiesFor(id, true)).map((a) => [a.type, JSON.parse(a.payload)]));
  const progress = Object.fromEntries(
    (await all<{ chunk_id: string; state: string; due: number }>("select chunk_id, state, due_at <= unixepoch('subsec') * 1000 as due from chunk_progress where student_id = ? and lesson_id = ?", u.id, id)).map((r) => [r.chunk_id, r]),
  );
  const history = (await all<{ id: number; activity_type: string; score: number | null; created_at: string; details: string }>(
    "select id, activity_type, score, created_at, details from attempts where student_id = ? and lesson_id = ? and activity_type in ('opinion', 'are') order by id desc limit 20",
    u.id,
    id,
  )).map(({ details, ...h }) => ({ ...h, coach: JSON.parse(details || "{}").coach ?? null }));

  const tried = (await all<{ t: string }>("select distinct activity_type t from attempts where student_id = ? and lesson_id = ?", u.id, id)).map((r) => r.t);

  return (
    <LessonView
      lessonId={id}
      data={data}
      activities={activities}
      progress={progress}
      tried={tried}
      history={history}
      audioUrl={l.audio_path ? `/api/files/${l.audio_path}` : null}
      canRecord={!!u.parent_consent}
      voiceConsent={!!u.voice_consent_at}
    />
  );
}
