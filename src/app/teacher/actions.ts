"use server";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, run, UPLOAD_DIR } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { extractText } from "@/lib/extract";
import { generateActivities, getLesson, parseLessonText } from "@/lib/lessons";
import { LessonData, LessonPrivate } from "@/lib/lesson-schema";
import type { FormState } from "../actions";

const MB = 1024 * 1024;

export async function createStudent(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const login = String(form.get("login") || "").trim().toLowerCase();
  const name = String(form.get("name") || "").trim();
  const pw = String(form.get("password") || "");
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) return { error: "Tên đăng nhập 3-30 ký tự: chữ thường, số, . _ -" };
  if (pw.length < 6) return { error: "Mật khẩu tạm cần ít nhất 6 ký tự." };
  try {
    run(
      "insert into users (role, login, display_name, pw_hash, must_change_pw, parent_consent) values ('student', ?, ?, ?, 1, ?)",
      login,
      name || login,
      hashPassword(pw),
      form.get("consent") ? 1 : 0,
    );
  } catch {
    return { error: "Tên đăng nhập đã tồn tại." };
  }
  revalidatePath("/teacher");
  return { ok: `Đã tạo ${login}. Học sinh sẽ đổi mật khẩu ở lần đăng nhập đầu.` };
}

export async function toggleStudent(id: number, field: "parent_consent" | "disabled") {
  await requireUser("teacher");
  run(`update users set ${field} = 1 - ${field} where id = ? and role = 'student'`, id);
  revalidatePath("/teacher");
}

export async function resetStudentPassword(id: number, form: FormData) {
  await requireUser("teacher");
  const pw = String(form.get("password") || "");
  if (pw.length >= 6) run("update users set pw_hash = ?, must_change_pw = 1, failed = 0, locked_until = 0 where id = ? and role = 'student'", hashPassword(pw), id);
  revalidatePath("/teacher");
}

function saveUpload(file: File, buf: Buffer) {
  const name = `${randomUUID()}${path.extname(file.name).toLowerCase()}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return name;
}

/** FR-B1, B2, B7: upload plan → extract text → AI parse → draft lesson. */
export async function uploadLesson(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const file = form.get("file") as File | null;
  if (!file || !file.size) return { error: "Chọn file giáo án." };
  if (!/\.(docx|pdf)$/i.test(file.name)) return { error: "Chỉ nhận file .docx hoặc .pdf." };
  if (file.size > 20 * MB) return { error: "File vượt quá 20 MB." };
  const buf = Buffer.from(await file.arrayBuffer());
  let id: number;
  try {
    const text = await extractText(file.name, buf);
    if (text.trim().length < 50) return { error: "Không đọc được chữ trong file (file scan ảnh?)." };
    const parsed = await parseLessonText(text);
    saveUpload(file, buf);
    id = Number(
      run(
        "insert into lessons (title, source_name, source_text, data, private) values (?, ?, ?, ?, ?)",
        parsed.data.title || file.name,
        file.name,
        text,
        JSON.stringify(parsed.data),
        JSON.stringify(parsed.private),
      ).lastInsertRowid,
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect(`/teacher/lessons/${id}`);
}

/** FR-B4: save teacher edits. Progress is keyed by chunk id so editing a meaning keeps it (FR-B8). */
export async function saveLesson(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  let data, priv;
  try {
    data = LessonData.parse(JSON.parse(String(form.get("data"))));
    priv = LessonPrivate.parse(JSON.parse(String(form.get("private"))));
  } catch (e) {
    return { error: `Dữ liệu không hợp lệ: ${(e as Error).message.slice(0, 300)}` };
  }
  run(
    "update lessons set title = ?, data = ?, private = ?, version = version + 1, updated_at = datetime('now') where id = ?",
    data.title,
    JSON.stringify(data),
    JSON.stringify(priv),
    id,
  );
  if (getLesson(id)?.status === "published") {
    try {
      await generateActivities(id);
    } catch (e) {
      return { error: `Đã lưu, nhưng sinh lại hoạt động lỗi: ${(e as Error).message}` };
    }
  }
  revalidatePath(`/teacher/lessons/${id}`);
  return { ok: "Đã lưu." };
}

/** FR-B5: dialogue audio; per-turn start/end seconds are edited in the review screen. */
export async function uploadAudio(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const file = form.get("audio") as File | null;
  if (!file || !file.size || !/\.(mp3|m4a|wav)$/i.test(file.name)) return { error: "Chọn file .mp3, .m4a hoặc .wav." };
  if (file.size > 20 * MB) return { error: "File vượt quá 20 MB." };
  run("update lessons set audio_path = ? where id = ?", saveUpload(file, Buffer.from(await file.arrayBuffer())), id);
  revalidatePath(`/teacher/lessons/${id}`);
  return { ok: "Đã tải audio." };
}

/** FR-B6 + FR-D1: generate activities, publish, assign to chosen students. */
export async function publishLesson(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireUser("teacher");
  const students = form.getAll("students").map(Number);
  let warning: string | null = null;
  try {
    warning = await generateActivities(id);
  } catch (e) {
    return { error: (e as Error).message };
  }
  db.exec("begin");
  run("update lessons set status = 'published' where id = ?", id);
  run("delete from assignments where lesson_id = ?", id);
  for (const s of students) run("insert into assignments (lesson_id, student_id) values (?, ?)", id, s);
  db.exec("commit");
  revalidatePath(`/teacher/lessons/${id}`);
  return { ok: `Đã xuất bản cho ${students.length} học sinh.${warning ? " ⚠️ " + warning : ""}` };
}

export async function unpublishLesson(id: number) {
  await requireUser("teacher");
  run("update lessons set status = 'draft' where id = ?", id);
  revalidatePath(`/teacher/lessons/${id}`);
}

export async function toggleActivity(id: number, lessonId: number) {
  await requireUser("teacher");
  run("update activities set enabled = 1 - enabled where id = ?", id);
  revalidatePath(`/teacher/lessons/${lessonId}`);
}
