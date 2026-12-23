import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";

const TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav" };

/** Lesson audio from the database, for the teacher and for students who have a published lesson that uses it. */
export async function GET(req: Request, ctx: RouteContext<"/api/files/[name]">) {
  const { name } = await ctx.params;
  const u = await currentUser();
  const allowed =
    u &&
    (u.role === "teacher" ||
      (await one("select 1 from lesson_audio f join lessons l on l.id = f.lesson_id join assignments a on a.lesson_id = l.id where f.name = ? and a.student_id = ? and l.status = 'published'", name, u.id)));
  const file = allowed ? await one<{ data: ArrayBuffer }>("select data from audio where name = ?", name) : undefined;
  if (!file) return new Response("Not found", { status: 404 });

  const size = file.data.byteLength;
  // A name is never reused, so the browser may keep the audio and not ask the database again.
  const headers = { "content-type": TYPES[name.split(".").at(-1)!], "cache-control": "private, max-age=31536000, immutable", "accept-ranges": "bytes" };
  // Range support so the audio player can seek.
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m || !(m[1] || m[2])) return new Response(file.data, { headers });
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  return new Response(file.data.slice(start, end + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}` } });
}
