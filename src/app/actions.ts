"use server";
import { redirect } from "next/navigation";
import { one, run } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { currentUser, endSession, startSession } from "@/lib/auth";

export type FormState = { error?: string; ok?: string } | undefined;

/** Students log in with a username; the teacher with an email. Both live in users.login (FR-A1, FR-A3). */
export async function login(_: FormState, form: FormData): Promise<FormState> {
  const loginName = String(form.get("login") || "").trim().toLowerCase();
  const pw = String(form.get("password") || "");
  const u = await one<{ id: number; pw_hash: string; locked_until: number; disabled: number; must_change_pw: number; role: string }>(
    "select id, pw_hash, locked_until, disabled, must_change_pw, role from users where login = ?",
    loginName,
  );
  if (u && u.locked_until > Date.now()) return { error: "Too many wrong attempts. Please try again in 15 minutes." };
  if (!u || u.disabled || !verifyPassword(pw, u.pw_hash)) {
    // Counted by the database, so parallel guesses cannot slip under the limit of 5.
    if (u) await run("update users set failed = case when failed >= 4 then 0 else failed + 1 end, locked_until = case when failed >= 4 then ? else 0 end where id = ?", Date.now() + 15 * 60_000, u.id);
    return { error: "Wrong username or password." };
  }
  await run("update users set failed = 0, locked_until = 0 where id = ?", u.id);
  await startSession(u.id);
  redirect(u.must_change_pw ? "/change-password" : u.role === "teacher" ? "/teacher" : "/student");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) redirect("/login");
  const pw = String(form.get("password") || "");
  if (pw.length < 8) return { error: "The password needs at least 8 characters." };
  if (pw !== form.get("confirm")) return { error: "The two passwords do not match." };
  await run("update users set pw_hash = ?, must_change_pw = 0 where id = ?", hashPassword(pw), u.id);
  redirect(u.role === "teacher" ? "/teacher" : "/student");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
