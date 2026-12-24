import { audioResponse } from "@/lib/audio-response";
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

  // A name is never reused, so the browser may keep the audio and not ask the database again.
  return audioResponse(req, file.data, TYPES[name.split(".").at(-1)!], "private, max-age=31536000, immutable");
}
