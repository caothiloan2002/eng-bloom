import { it } from "node:test";
import assert from "node:assert/strict";
import { lastJsonBlock, parseLessonJson } from "./lesson-json";

it("parses a flat lesson and a {data, private} lesson", () => {
  assert.equal(parseLessonJson('{"title":"A"}').data.title, "A");
  const l = parseLessonJson('{"data":{"title":"B"},"private":{"roleplayTwist":"x"}}');
  assert.equal(l.private.roleplayTwist, "x");
  assert.deepEqual(l.data.chunks, []);
});
it("rejects broken JSON, unknown sections and wrong types", () => {
  assert.throws(() => parseLessonJson("{"), /syntax error/);
  assert.throws(() => parseLessonJson('{"title":"A","vocabulary":[]}'), /vocabulary/);
  assert.throws(() => parseLessonJson('{"data":{"title":"A","chunks":[{"id":"x"}]}}'), /phrase/);
  assert.throws(() => parseLessonJson("null"));
});
it("takes the last complete block", () => {
  assert.equal(lastJsonBlock('a\n```json\n{"a":1}\n```\nb\n```json\n{"a":2}\n```'), '{"a":2}');
  assert.equal(lastJsonBlock('still writing\n```json\n{"a":'), undefined);
});
