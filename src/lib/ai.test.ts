import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";

test("Google keys and Groq models take turns, and a failed call goes to the next one", async () => {
  Object.assign(process.env, { AI_BASE_URL: "https://google.test/v1", AI_MODEL: "g", GEMINI_API_KEY_1: "k1", GEMINI_API_KEY_2: "k2", GEMINI_API_KEY_3: "k3", GROQ_API_KEY: "q", GROQ_MODEL: "q1,q2" });
  const calls: string[] = [];
  let down: string[] = [];
  globalThis.fetch = async (_url, init) => {
    const key = new Headers(init?.headers).get("authorization")!.replace("Bearer ", "");
    const who = key === "q" ? JSON.parse(String(init?.body)).model : key;
    calls.push(who);
    return down.includes(who)
      ? Response.json({ error: { message: "quota" } }, { status: 429 })
      : Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
  };
  const { llm, AiError } = await import("./ai");
  const ask = async () => {
    calls.length = 0;
    await llm("s", "u", z.object({ ok: z.boolean() }));
    return calls.join();
  };
  for (const who of ["k1", "q1", "k2", "q2", "k3"]) assert.equal(await ask(), who);
  down = ["k1", "q1"];
  assert.equal(await ask(), "k1,q1,k2");
  down = ["k1", "k2", "k3", "q1"];
  assert.equal(await ask(), "q1,k2,q2");
  down = ["k1", "k2", "k3", "q1", "q2"];
  await assert.rejects(ask, AiError);
  assert.equal(calls.join(), "k2,q2,k3,k1,q1");
});
