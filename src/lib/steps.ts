/** The five windows of a lesson. Pure: shared by the student home page and the lesson page. */
export const PART_LABEL = {
  quiz: "Listen and answer",
  flashcards: "Say the chunks",
  chunkquiz: "Chunk quiz",
  disappearing: "Disappearing dialogue",
  wordcards: "Learn the words",
  wordquiz: "Word quiz",
  are: "Build your opinion",
  opinion: "Opinion talk",
  roleplay: "Role-play",
  homework: "Read it aloud",
} as const;
export type Part = keyof typeof PART_LABEL;

const STEPS: { id: string; label: string; parts: Part[] }[] = [
  { id: "listen", label: "Listen", parts: ["quiz"] },
  { id: "chunks", label: "Chunks", parts: ["flashcards", "chunkquiz"] },
  { id: "dialogue", label: "Dialogue", parts: ["disappearing"] },
  { id: "speak", label: "Speak", parts: ["wordcards", "wordquiz", "are", "opinion", "roleplay"] },
  { id: "homework", label: "Homework", parts: ["homework"] },
];
export type Step = { id: string; label: string; parts: Part[]; done: boolean };

type Content = { dialogue: unknown[]; homework: unknown[]; upgrades: unknown[] };

/**
 * `enabled`: activity types the teacher left on. `tried`: types the student has at least one attempt for.
 * A step is done when every part with a result is tried; the role-play card has none, so it never blocks.
 */
export function lessonSteps(content: Content, enabled: string[], tried: string[]) {
  const scored = new Set([...enabled.filter((t) => t !== "roleplay"), ...(content.homework.length && content.dialogue.length ? ["homework"] : [])]);
  const shown = (p: Part) => scored.has(p) || (p === "quiz" && content.dialogue.length > 0) || (p === "roleplay" && (enabled.includes("roleplay") || content.upgrades.length > 0));
  const left = (p: Part) => scored.has(p) && !tried.includes(p);
  const steps: Step[] = STEPS.map((s) => ({ ...s, parts: s.parts.filter(shown) }))
    .filter((s) => s.parts.length)
    .map((s) => ({ ...s, done: s.parts.some((p) => scored.has(p)) && !s.parts.some(left) }));
  return { steps, next: steps.flatMap((s) => s.parts).find(left) ?? null };
}

/** Database time (UTC "YYYY-MM-DD HH:MM:SS") as Vietnam "DD/MM HH:MM"; plain string work so server and browser agree. */
export function when(utc: string) {
  const d = new Date(new Date(utc.replace(" ", "T") + "Z").getTime() + 7 * 3600_000).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${d.slice(11, 16)}`;
}
