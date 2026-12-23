import type { LessonData } from "./lesson-schema";

type Dialogue = LessonData["dialogue"];
const NO_NAME = "Narrator";

/** One audio of a lesson with its script. The mp3 is in lesson_audio under this id. */
export type Track = LessonData["moreAudio"][number];
export const newTrack = (): Track => ({ id: `a-${Date.now().toString(36)}`, dialogue: [] });
export const tracks = (d: LessonData): Track[] => [{ id: d.audioId, dialogue: d.dialogue }, ...d.moreAudio];
export const withTracks = (d: LessonData, [first = newTrack(), ...rest]: Track[]): LessonData => ({ ...d, audioId: first.id, dialogue: first.dialogue, moreAudio: rest });

/** Scripts the teacher pasted win over the ones the AI copied, so the words always match the audio. */
export function withScripts(d: LessonData, frames: { id: string; script: string }[]): LessonData {
  if (frames.some((f) => f.script.trim())) return withTracks(d, frames.map((f) => ({ id: f.id, dialogue: parseScript(f.script) })));
  const own = tracks(d);
  return withTracks(d, [...frames.map((f, i) => ({ id: f.id, dialogue: own[i]?.dialogue ?? [] })), ...own.slice(frames.length)]);
}

export const scriptText = (d: Dialogue) => d.map((t) => (t.speaker ? `${t.speaker}: ${t.text}` : t.text)).join("\n");

/**
 * "Anna: Hi!" starts a turn. A line without a name continues the turn above, because scripts copied from a PDF are wrapped.
 * shortcut: a name has at most 3 words, so "What I mean is this: ..." stays text; raise it if a real name is longer.
 */
export function parseScript(text: string): Dialogue {
  const turns: Dialogue = [];
  for (const raw of text.split("\n")) {
    const line = raw.replaceAll("**", "").trim();
    if (!line) continue;
    // Not before a digit: "At 7:30" is a time.
    const m = line.match(/^(\p{L}[^:!?(]{0,29}(?:\([^)]*\))?)\s*:(?!\d)\s*(.*)$/u);
    const prev = turns.at(-1);
    if (m && m[1].split("(")[0].trim().split(/\s+/).length <= 3) turns.push({ speaker: m[1].trim(), text: m[2], startSec: null, endSec: null });
    else if (prev && prev.speaker !== NO_NAME) prev.text = `${prev.text} ${line}`.trim();
    else turns.push({ speaker: NO_NAME, text: line, startSec: null, endSec: null });
  }
  return turns;
}
