import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one } from "./db";

export type User = {
  id: number;
  role: "teacher" | "student";
  login: string;
  display_name: string;
  must_change_pw: number;
  parent_consent: number;
  voice_consent_at: string | null;
  disabled: number;
};

const COOKIE = "eb_session";
/** Until this moment students agreed to "your voice is never stored". Older consent does not count, so they are asked again. */
const VOICE_KEPT_SINCE = "2026-12-24T11:16:02.950Z";
const secret = () => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  // The fallback is in the source code: on a public site anyone could sign in as the teacher with it.
  if (process.env.VERCEL) throw new Error("Set SESSION_SECRET on Vercel.");
  return "dev-only-secret-change-me";
};
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("hex");

export async function startSession(userId: number) {
  const exp = Date.now() + 14 * 86400_000;
  const v = `${userId}.${exp}`;
  (await cookies()).set(COOKIE, `${v}.${sign(v)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(exp),
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, mac] = raw.split(".");
  const expected = sign(`${id}.${exp}`);
  if (!mac || mac.length !== expected.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  const u = await one<User>(
    "select id, role, login, display_name, must_change_pw, parent_consent, case when voice_consent_at >= ? then voice_consent_at end voice_consent_at, disabled from users where id = ?",
    VOICE_KEPT_SINCE,
    Number(id),
  );
  return u && !u.disabled ? u : null;
}

export async function requireUser(role?: User["role"]) {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.must_change_pw) redirect("/change-password");
  if (role && u.role !== role) redirect("/");
  return u;
}
