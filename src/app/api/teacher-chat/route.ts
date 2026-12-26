import { createGoogle } from "@ai-sdk/google";
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from "ai";
import { z } from "zod";
import { nextGeminiKey } from "@/lib/ai";
import { currentUser } from "@/lib/auth";
import { ParsedLesson } from "@/lib/lesson-schema";
import { SPEAKING_RULES } from "@/lib/lesson-prompt";

const INSTRUCTIONS = `You help a Vietnamese English teacher build 1-1 Speaking lessons (grade 10, B1 vocabulary, A1 speaking). Reply in simple English, briefly.
When the teacher pastes JSON or notes, or asks for a lesson, answer with ONE complete lesson in a single \`\`\`json block that matches the JSON Schema below, then at most 3 short lines on what you drafted or were unsure about.
- When the teacher asks for a change, send the whole updated lesson again, not a fragment.
- Copy the teacher's content verbatim into the right fields, whatever shape their JSON has. Write new content only for what they ask you to write, and tell them which parts are new.
- The lesson follows the teacher's plan. An audio script is only its listening part: it fills "dialogue" and the listening questions, and never replaces the plan's topic, chunks or speaking tasks.
- "data" is shown to students and is in English. "private" is teacher-only: model answers, teacher script, pedagogy notes, the role-play twist, counter questions. Never put those in "data".
- chunks[].id: short stable unique slug, e.g. "how-did-go". listeningQuiz[].answer: index of the right option, 4 options each. dialogue startSec/endSec: null. audioId: "main". With more than one audio script, "dialogue" is the first and "moreAudio" has one item for each of the others.
${SPEAKING_RULES}
- Unknown field: leave it empty and add its path to data.uncertain.
JSON Schema:
${JSON.stringify(z.toJSONSchema(ParsedLesson))}`;

/** Teacher-only Gemini chat that drafts lesson JSON. It never writes to the database: createLessonFromJson does, after validation. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (u?.role !== "teacher" || u.must_change_pw) return new Response("Only the teacher can use this chat.", { status: 403 });
  const apiKey = nextGeminiKey();
  if (!apiKey) return new Response("GEMINI_API_KEY_1 is missing. Get a free key at aistudio.google.com/apikey, add it to .env.local, then restart the app.", { status: 503 });

  const { messages, scripts = [] }: { messages: UIMessage[]; scripts?: string[] } = await req.json();
  const given = scripts.filter((s) => s.trim());
  const result = streamText({
    model: createGoogle({ apiKey })(process.env.GEMINI_MODEL || "gemini-3.8-flash"),
    instructions: given.length
      ? `${INSTRUCTIONS}\n\nThe teacher's audio scripts. Copy them word for word and write the listening questions about them.\n${given.map((s, i) => `Audio script ${i + 1}:\n${s.trim()}`).join("\n\n")}`
      : INSTRUCTIONS,
    messages: await convertToModelMessages(messages),
    abortSignal: req.signal,
  });
  return createUIMessageStreamResponse({
    // Only the teacher sees this, and "quota exceeded" or "model not found" is what they need to know.
    stream: toUIMessageStream({ stream: result.stream, onError: (e) => `Gemini error: ${e instanceof Error ? e.message : String(e)}` }),
  });
}
