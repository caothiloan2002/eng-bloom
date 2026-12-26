/** Spaced repetition for chunks (FR-D5): new → learning → known after 3 correct reviews ≥1 day apart. */
export type ChunkState = { state: "new" | "learning" | "known"; streak: number; due_at: number; last_correct_at: number };

const DAY = 86400_000;
const INTERVALS = [1, 2, 4, 8]; // days after 1st, 2nd, 3rd, 4th+ correct review

export function review(s: ChunkState, correct: boolean, now = Date.now()): ChunkState {
  if (!correct) return { state: s.state === "new" ? "learning" : s.state === "known" ? "learning" : s.state, streak: 0, due_at: now + 10 * 60_000, last_correct_at: s.last_correct_at };
  // A correct answer on the same day as the previous correct one does not count toward "known".
  const counts = now - s.last_correct_at >= DAY || s.streak === 0;
  const streak = counts ? s.streak + 1 : s.streak;
  return {
    state: streak >= 3 ? "known" : "learning",
    streak,
    due_at: now + INTERVALS[Math.min(streak, INTERVALS.length) - 1] * DAY,
    last_correct_at: counts ? now : s.last_correct_at,
  };
}

export const isDue = (s: ChunkState | undefined, now = Date.now()) => !s || s.due_at <= now;

/** The words for the opinion as cards. They share chunk_progress with the chunks, so their ids carry a mark. */
const WORD = "w:";
export const isWordId = (id: string) => id.startsWith(WORD);
export const wordCards = (keywords: { word: string; meaning: string; example: string }[]) =>
  keywords.filter((k) => k.word.trim()).map((k) => ({ id: WORD + k.word.trim().toLowerCase(), phrase: k.word, meaning: k.meaning, example: k.example }));
