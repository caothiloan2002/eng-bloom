import { it } from "node:test";
import assert from "node:assert/strict";
import { parseScript, scriptText } from "./script";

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
