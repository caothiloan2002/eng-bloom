import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import { one, run, vnDay } from "./db";

/** One OpenAI-compatible client for every provider: 9router locally, Gemini/other later via env. */
const client = new OpenAI({
  baseURL: process.env.AI_BASE_URL || "http://localhost:20128/v1",
  apiKey: process.env.AI_API_KEY || "none",
});

export class AiError extends Error {}

/** Ask for JSON matching `schema`; retry once on invalid output (SRS §8). */
export async function llm<T extends z.ZodType>(system: string, user: string, schema: T): Promise<z.infer<T>> {
  const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.chat.completions
      .create({
        model: process.env.AI_MODEL || "",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `${system}\n\nReply with ONE JSON object only, no markdown, matching this JSON Schema:\n${jsonSchema}`,
          },
          { role: "user", content: lastErr ? `${user}\n\nYour previous reply was invalid: ${lastErr}` : user },
        ],
      })
      .catch((e: Error) => {
        throw new AiError(`Không gọi được AI (${e.message}). Kiểm tra 9router và AI_MODEL.`);
      });
    const text = (res.choices[0]?.message?.content ?? "").replace(/^```(json)?|```$/gm, "").trim();
    try {
      const parsed = schema.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
      lastErr = parsed.error.message.slice(0, 500);
    } catch (e) {
      lastErr = (e as Error).message;
    }
  }
  throw new AiError("AI trả về dữ liệu không hợp lệ. Hãy thử lại sau hoặc làm hoạt động không dùng AI.");
}

/** FR-E7: per-student daily AI quota. Returns false when exhausted. */
export function takeAiQuota(userId: number) {
  const limit = Number(process.env.AI_DAILY_LIMIT || 40);
  const day = vnDay();
  const row = one<{ count: number }>("select count from ai_usage where user_id = ? and day = ?", userId, day);
  if ((row?.count ?? 0) >= limit) return false;
  run(
    "insert into ai_usage (user_id, day, count) values (?, ?, 1) on conflict (user_id, day) do update set count = count + 1",
    userId,
    day,
  );
  return true;
}
