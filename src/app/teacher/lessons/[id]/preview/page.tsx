import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { activitiesFor, generateActivities, getLesson, lessonData } from "@/lib/lessons";
import { LessonView } from "@/app/student/lessons/[id]/LessonView";

/** Teacher sees exactly what a student sees (FR: teacher "xem trước"). Nothing is saved from here. */
export default async function PreviewLesson({ params }: PageProps<"/teacher/lessons/[id]/preview">) {
  await requireUser("teacher");
  const id = Number((await params).id);
  const l = getLesson(id);
  if (!l) notFound();
  if (!activitiesFor(id, false).length) await generateActivities(id);
  const activities = Object.fromEntries(activitiesFor(id, true).map((a) => [a.type, JSON.parse(a.payload)]));

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 flex items-center gap-3 rounded-xl bg-amber-100 p-3 text-sm shadow">
        <span>👁 Xem trước như học sinh. Không lưu điểm, tiến độ hay ghi âm; không gọi AI.</span>
        <Link href={`/teacher/lessons/${id}`} className="btn-ghost ml-auto">← Về trang duyệt</Link>
      </div>
      <LessonView
        lessonId={id}
        data={lessonData(l)}
        activities={activities}
        progress={{}}
        history={[]}
        audioUrl={l.audio_path ? `/api/files/${l.audio_path}` : null}
        canRecord
        voiceConsent
      />
    </div>
  );
}
