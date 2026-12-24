import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import { one, vnDay } from "./db";

// maxRetries 0: the next provider is the retry. Overloaded models can hang, so do not wait the default 10 minutes.
const provider = (baseURL: string, apiKey: string, model: string) => ({ model, client: new OpenAI({ baseURL, apiKey, maxRetries: 0, timeout: 60_000 }) });
const geminiKeys = [1, 2, 3].flatMap((n) => process.env[`GEMINI_API_KEY_${n}`] || []);
const google = geminiKeys.map((key) => provider(process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/", key, process.env.AI_MODEL || ""));
// Groq counts its free daily quota per model, so each model adds more calls.
const groqKey = process.env.GROQ_API_KEY;
const groq = groqKey
  ? (process.env.GROQ_MODEL || "openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b").split(/,\s*/).map((model) => provider(process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1", groqKey, model))
  : [];
// Google and Groq alternate, so when one company is overloaded the other answers next.
const providers = Array.from({ length: Math.max(google.length, groq.length) }, (_, i) => [google[i], groq[i]]).flat().filter(Boolean);
let turn = 0;

/** The next Google key for the teacher chat, undefined when none is set. */
export const nextGeminiKey = (): string | undefined => geminiKeys[turn++ % geminiKeys.length];

export class AiError extends Error {}

/** All Google keys and Groq models take turns. When one fails (quota, outage) the next one answers. */
async function ask(messages: OpenAI.ChatCompletionMessageParam[]) {
  const first = turn++ % providers.length;
  const errors: string[] = [];
  for (const { client, model } of [...providers.slice(first), ...providers.slice(0, first)]) {
    try {
      return await client.chat.completions.create({ model, temperature: 0.2, response_format: { type: "json_object" }, messages });
    } catch (e) {
      errors.push(`${model}: ${(e as Error).message}`);
      console.warn("AI provider failed, trying the next one.", errors.at(-1));
    }
  }
  throw new AiError(`Could not reach the AI (${errors.join("; ") || "no API key is set"}). Check the AI settings in .env.local.`);
}

/** Ask for JSON matching `schema`; retry once on invalid output (SRS §8). */
export async function llm<T extends z.ZodType>(system: string, user: string, schema: T): Promise<z.infer<T>> {
  const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await ask([
      {
        role: "system",
        content: `${system}\n\nReply with ONE JSON object only, no markdown, matching this JSON Schema:\n${jsonSchema}`,
      },
      { role: "user", content: lastErr ? `${user}\n\nYour previous reply was invalid: ${lastErr}` : user },
    ]);
    const text = (res.choices[0]?.message?.content ?? "").replace(/^```(json)?|```$/gm, "").trim();
    try {
      const parsed = schema.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
      lastErr = parsed.error.message.slice(0, 500);
    } catch (e) {
      lastErr = (e as Error).message;
    }
  }
  throw new AiError("The AI sent back an invalid answer. Try again later, or use an activity that does not need AI.");
}

/** FR-E7: per-student daily AI quota. Returns false when exhausted. One statement, so parallel requests cannot pass the limit. */
export async function takeAiQuota(userId: number) {
  const taken = await one(
    "insert into ai_usage (user_id, day, count) values (?, ?, 1) on conflict (user_id, day) do update set count = count + 1 where count < ? returning count",
    userId,
    vnDay(),
    Number(process.env.AI_DAILY_LIMIT || 40),
  );
  return !!taken;
}
