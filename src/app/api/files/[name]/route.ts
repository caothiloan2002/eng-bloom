import fs from "node:fs";
import path from "node:path";
import { currentUser } from "@/lib/auth";
import { one, UPLOAD_DIR } from "@/lib/db";

const TYPES: Record<string, string> = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".webm": "audio/webm" };

/** Serves lesson audio to assigned students and recordings only to their owner + teacher. */
export async function GET(req: Request, ctx: RouteContext<"/api/files/[name]">) {
  const { name } = await ctx.params;
  const u = await currentUser();
  if (!u || !/^[\w.-]+$/.test(name)) return new Response("Not found", { status: 404 });
  if (u.role !== "teacher") {
    const allowed = name.startsWith("rec-")
      ? one("select 1 from attempts where audio_path = ? and student_id = ?", name, u.id)
      : one(
          "select 1 from lessons l join assignments a on a.lesson_id = l.id where l.audio_path = ? and a.student_id = ? and l.status = 'published'",
          name,
          u.id,
        );
    if (!allowed) return new Response("Not found", { status: 404 });
  }
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const buf = fs.readFileSync(file);
  const headers = {
    "content-type": TYPES[path.extname(name)] ?? "application/octet-stream",
    "cache-control": "private, max-age=3600",
    "accept-ranges": "bytes",
  };
  // Range support so the audio player can seek.
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
    if (start > end || start >= buf.length) return new Response(null, { status: 416, headers: { "content-range": `bytes */${buf.length}` } });
    return new Response(buf.subarray(start, end + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${buf.length}` } });
  }
  return new Response(buf, { headers });
}
