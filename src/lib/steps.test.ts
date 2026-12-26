import { it } from "node:test";
import assert from "node:assert/strict";
import { lessonSteps, when } from "./steps";

const content = { dialogue: [1], homework: [1], upgrades: [] };
const all = ["quiz", "flashcards", "chunkquiz", "disappearing", "wordcards", "wordquiz", "are", "opinion", "roleplay"];
const lit = (r: ReturnType<typeof lessonSteps>) => r.steps.filter((s) => s.done).map((s) => s.id);

it("lights a step only when all its scored parts are tried, and finds what is next", () => {
  assert.equal(lessonSteps(content, all, []).next, "quiz");
  const r = lessonSteps(content, all, ["quiz", "flashcards"]);
  assert.deepEqual(lit(r), ["listen"]);
  assert.equal(r.next, "chunkquiz");
  const end = lessonSteps(content, all, [...all, "homework"].filter((t) => t !== "roleplay"));
  assert.equal(end.next, null);
  assert.equal(lit(end).length, 5);
});
it("leaves out what the teacher turned off", () => {
  const r = lessonSteps({ dialogue: [], homework: [], upgrades: [] }, ["flashcards"], []);
  assert.deepEqual(r.steps.map((s) => s.id), ["chunks"]);
  const noQuiz = lessonSteps(content, ["flashcards"], ["flashcards", "homework"]);
  assert.equal(noQuiz.next, null); // Listen is still shown for the audio but nothing is left to do there
  assert.equal(noQuiz.steps[0].done, false);
});
it("formats database time for Vietnam", () => assert.equal(when("2026-12-23 18:05:09"), "24/12 01:05"));
