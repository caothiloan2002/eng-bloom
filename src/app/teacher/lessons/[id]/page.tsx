import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { ACTIVITY_LABEL, activitiesFor, getLesson, lessonData, lessonPrivate } from "@/lib/lessons";
import { ActionForm } from "@/components/ActionForm";
import { publishLesson, toggleActivity, unpublishLesson, uploadAudio } from "../../actions";
import { LessonEditor } from "./LessonEditor";

export default async function ReviewLesson({ params }: PageProps<"/teacher/lessons/[id]">) {
  await requireUser("teacher");
  const id = Number((await params).id);
  const l = getLesson(id);
  if (!l) notFound();
  const students = all<{ id: number; display_name: string; assigned: number }>(
    "select u.id, u.display_name, exists(select 1 from assignments a where a.lesson_id = ? and a.student_id = u.id) assigned from users u where role = 'student' and disabled = 0",
    id,
  );
  const acts = activitiesFor(id, false);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1>{l.title}</h1>
        <Link href={`/teacher/lessons/${id}/preview`} className="btn">👁 Xem như học sinh</Link>
        <a href="#publish" className="btn-ghost">👥 Gán học sinh</a>
        <span className="rounded bg-slate-100 px-2 text-sm">{l.status === "published" ? "Đã xuất bản" : "Nháp"} · v{l.version}</span>
      </div>

      <LessonEditor
        id={id}
        sourceText={l.source_text ?? ""}
        data={lessonData(l)}
        priv={lessonPrivate(l)}
        audioUrl={l.audio_path ? `/api/files/${l.audio_path}` : null}
      />

      <section className="card space-y-3">
        <h2>Audio hội thoại</h2>
        <ActionForm action={uploadAudio.bind(null, id)} submit={l.audio_path ? "Thay audio" : "Tải audio"} className="flex flex-wrap items-center gap-3">
          <input type="file" name="audio" accept=".mp3,.m4a,.wav" className="input max-w-xs" required />
        </ActionForm>
        <p className="text-xs text-slate-500">Nghe audio và xem script ở khung phía trên.</p>
      </section>

      <section id="publish" className="card scroll-mt-4 space-y-3">
        <h2>Xuất bản và gán học sinh</h2>
        <ActionForm action={publishLesson.bind(null, id)} submit={l.status === "published" ? "Cập nhật gán + sinh lại hoạt động" : "Xuất bản"} pendingText="Đang sinh hoạt động...">
          <div className="flex flex-wrap gap-4">
            {students.map((s) => (
              <label key={s.id} className="flex items-center gap-2"><input type="checkbox" name="students" value={s.id} defaultChecked={!!s.assigned} /> {s.display_name}</label>
            ))}
            {!students.length && <span className="text-sm text-slate-500">Chưa có học sinh.</span>}
          </div>
        </ActionForm>
        {l.status === "published" && (
          <form action={unpublishLesson.bind(null, id)}><button className="btn-ghost">Gỡ xuất bản (ẩn ngay với học sinh)</button></form>
        )}
      </section>

      {acts.length > 0 && (
        <section className="card space-y-3">
          <h2>Hoạt động đã sinh</h2>
          {acts.map((a) => (
            <details key={a.id} className="rounded-lg border p-3">
              <summary className="flex cursor-pointer items-center justify-between">
                <span className={a.enabled ? "" : "line-through opacity-60"}>{ACTIVITY_LABEL[a.type] ?? a.type}</span>
                <form action={toggleActivity.bind(null, a.id, id)}><button className="btn-ghost">{a.enabled ? "Tắt" : "Bật"}</button></form>
              </summary>
              <pre className="mt-2 max-h-80 overflow-auto rounded bg-slate-50 p-2 text-xs">{JSON.stringify(JSON.parse(a.payload), null, 2)}</pre>
            </details>
          ))}
          <p className="text-xs text-slate-500">Muốn AI sinh lại: sửa nội dung và Lưu, hoặc bấm “Cập nhật gán + sinh lại hoạt động”.</p>
        </section>
      )}
    </div>
  );
}
