import { it } from "node:test";
import assert from "node:assert/strict";
import { LessonData } from "./lesson-schema";
import { parseScript, scriptText, tracks, withScripts, withTracks } from "./script";

const read = (s: string) => parseScript(s).map((t) => [t.speaker, t.text]);
it("reads turns, wrapped lines, bold names, Windows line ends and names on their own line", () => {
  assert.deepEqual(read("**Anna:** Hi!\r\n\r\nTom (tired): I got up\r\nat 7:30 today.\r\nMrs. Lan:\r\nWhat I mean is this: sleep."), [
    ["Anna", "Hi!"],
    ["Tom (tired)", "I got up at 7:30 today."],
    ["Mrs. Lan", "What I mean is this: sleep."],
  ]);
});
it("keeps every line of a script without names", () => {
  assert.deepEqual(read("At 7:30 I get up.\nThen I eat."), [["Narrator", "At 7:30 I get up."], ["Narrator", "Then I eat."]]);
  assert.deepEqual(read(" \n"), []);
});
it("text made from a dialogue reads back the same", () => {
  const d = parseScript("Anna: Hi: you?\nTom: Fine.");
  assert.deepEqual(parseScript(scriptText(d)), d);
});
it("pasted scripts replace the copied ones; without them the lesson keeps its own under the ids of the frames", () => {
  const d = LessonData.parse({ title: "A", dialogue: parseScript("Ai: one"), moreAudio: [{ id: "audio-2", dialogue: parseScript("Ai: two") }] });
  const read = (x: LessonData) => tracks(x).map((t) => [t.id, scriptText(t.dialogue)]);
  assert.deepEqual(read(withScripts(d, [{ id: "main", script: "Me: 1" }, { id: "a-1", script: "" }])), [["main", "Me: 1"], ["a-1", ""]]);
  assert.deepEqual(read(withScripts(d, [{ id: "x", script: " " }])), [["x", "Ai: one"], ["audio-2", "Ai: two"]]);
  assert.deepEqual(read(withTracks(d, tracks(d).reverse())), [["audio-2", "Ai: two"], ["main", "Ai: one"]]);
});
