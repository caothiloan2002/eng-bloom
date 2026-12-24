import { audioResponse } from "@/lib/audio-response";
import { currentUser } from "@/lib/auth";
import { findRecording } from "@/lib/recordings";

/** The sound of one talk, for the teacher and the student who spoke. Never cached: it must be gone when it is deleted. */
export async function GET(req: Request, ctx: RouteContext<"/api/recordings/[id]">) {
  const u = await currentUser();
  const talk = u && (await findRecording(Number((await ctx.params).id), u));
  return talk ? audioResponse(req, talk.data, talk.type, "private, no-store") : new Response("Not found", { status: 404 });
}
