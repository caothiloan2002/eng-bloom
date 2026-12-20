import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { Replay } from "@/components/Replay";
import { createStudent, resetStudentPassword, toggleStudent, uploadLesson } from "./actions";

export default async function TeacherHome() {
  await requireUser("teacher");
  const students = all<{ id: number; login: string; display_name: string; parent_consent: number; disabled: number; voice_consent_at: string | null; last: string | null }>(
    `select u.id, u.login, u.display_name, u.parent_consent, u.disabled, u.voice_consent_at,
            (select max(created_at) from attempts a where a.student_id = u.id) last
     from users u where role = 'student' order by u.id`,
  );
  const lessons = all<{ id: number; title: string; status: string; n: number }>(
    "select l.id, l.title, l.status, (select count(*) from assignments a where a.lesson_id = l.id) n from lessons l order by l.id",
  );

  const recordings = all<{ id: number; name: string; title: string; created_at: string; score: number | null; audio_path: string }>(
    `select a.id, u.display_name name, l.title, a.created_at, a.score, a.audio_path from attempts a
     join users u on u.id = a.student_id join lessons l on l.id = a.lesson_id
     where a.audio_path is not null order by a.id desc limit 10`,
  );

  return (
    <div className="space-y-6">
    <div className="grid gap-6 md:grid-cols-2">
      <section className="card space-y-4">
        <h2>Thư viện buổi học</h2>
        <ul className="divide-y">
          {lessons.map((l) => (
            <li key={l.id} className="flex items-center justify-between py-2">
              <Link href={`/teacher/lessons/${l.id}`} className="font-medium text-rose-700 hover:underline">{l.title}</Link>
              <Link href={`/teacher/lessons/${l.id}/preview`} className="btn-ghost ml-auto mr-3">👁 Xem trước</Link>
              <span className="text-xs text-slate-500">{l.status === "published" ? `Đã xuất bản · ${l.n} HS` : "Nháp"}</span>
            </li>
          ))}
          {!lessons.length && <li className="py-2 text-sm text-slate-500">Chưa có buổi nào.</li>}
        </ul>
        <ActionForm action={uploadLesson} submit="Upload và để AI tách" pendingText="AI đang tách giáo án (có thể mất 1-2 phút)...">
          <input type="file" name="file" accept=".docx,.pdf" className="input" required />
          <p className="text-xs text-slate-500">.docx hoặc .pdf, tối đa 20 MB. Bạn sẽ duyệt nội dung trước khi học sinh thấy.</p>
        </ActionForm>
      </section>

      <section className="card space-y-4">
        <h2>Học sinh</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th>Học sinh</th><th>Đồng ý PH</th><th>Ôn gần nhất</th><th /></tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id} className={`border-t align-top ${s.disabled ? "opacity-50" : ""}`}>
                <td className="py-2">{s.display_name}<div className="text-xs text-slate-500">{s.login}</div></td>
                <td>
                  <form action={toggleStudent.bind(null, s.id, "parent_consent")}>
                    <button className="btn-ghost">{s.parent_consent ? "✅ Có" : "⛔ Chưa"}</button>
                  </form>
                </td>
                <td className="text-xs">{s.last ?? "—"}</td>
                <td className="space-y-1">
                  <form action={toggleStudent.bind(null, s.id, "disabled")}>
                    <button className="btn-ghost">{s.disabled ? "Mở lại" : "Vô hiệu"}</button>
                  </form>
                  <form action={resetStudentPassword.bind(null, s.id)} className="flex gap-1">
                    <input name="password" placeholder="MK tạm mới" className="input !py-1 text-xs" minLength={6} />
                    <button className="btn-ghost">Đặt</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ActionForm action={createStudent} submit="Tạo tài khoản học sinh">
          <input name="name" className="input" placeholder="Tên hiển thị" />
          <input name="login" className="input" placeholder="Tên đăng nhập" required />
          <input name="password" className="input" placeholder="Mật khẩu tạm" required />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consent" /> Đã có đồng ý của phụ huynh cho ghi âm</label>
        </ActionForm>
      </section>
    </div>
      <section className="card space-y-3">
        <h2>Bản ghi âm gần đây</h2>
        {recordings.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 text-sm">
            <span className="w-32 font-medium">{r.name}</span>
            <span className="w-56 text-slate-500">{r.title} · {r.created_at}</span>
            <span>{r.score ?? 0}s liên tục</span>
            <Replay src={`/api/files/${r.audio_path}`} className="h-8 max-w-xs" />
          </div>
        ))}
        {!recordings.length && <p className="text-sm text-slate-500">Chưa có bản ghi âm nào.</p>}
      </section>
    </div>
  );
}
