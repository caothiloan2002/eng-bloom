import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { activitiesFor, generateActivities, getLesson, lessonData } from "@/lib/lessons";
import { LessonView } from "@/app/student/lessons/[id]/LessonView";

/** Teacher sees exactly what a student sees (FR: teacher preview). Nothing is saved from here. */
export default async function PreviewLesson({ params }: PageProps<"/teacher/lessons/[id]/preview">) {
  await requireUser("teacher");
  const id = Number((await params).id);
  const l = await getLesson(id);
  if (!l) notFound();
  if (!(await activitiesFor(id, false)).length) await generateActivities(id);
  const activities = Object.fromEntries((await activitiesFor(id, true)).map((a) => [a.type, JSON.parse(a.payload)]));

  return (
    <>
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-x-6 border-b border-soot bg-bulb px-4">
        <span className="py-2">You see what a student sees. Scores and talks here are not saved.</span>
        <Link href={`/teacher/lessons/${id}`} className="link ml-auto">Back to editing</Link>
      </div>
      <LessonView
        lessonId={id}
        data={lessonData(l)}
        activities={activities}
        progress={{}}
        tried={[]}
        history={[]}
        audioUrl={l.audio_path ? `/api/files/${l.audio_path}` : null}
        canRecord
        voiceConsent
      />
    </>
  );
}
