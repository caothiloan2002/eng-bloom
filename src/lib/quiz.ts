/** Pure quiz helpers (pattern from nihongo-bloom): questions are built by code from stored lesson data, no AI. */

export type Question = { question: string; options: string[]; correct: number; explain: string };

export function shuffle<T>(arr: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Shuffle each question's options and keep `correct` pointing at the right one. Run on the client after mount. */
export function shuffleQuestions(qs: readonly Question[], rand: () => number = Math.random): Question[] {
  return shuffle(qs, rand).map((q) => {
    const right = q.options[q.correct];
    const options = shuffle(q.options, rand);
    return { ...q, options, correct: options.indexOf(right) };
  });
}

/** Chunk or word quiz: meaning → pick the phrase, phrase → pick the meaning. Wrong options are the items that follow in the list. Needs ≥ 3 items. */
export function buildChunkQuiz(chunks: readonly { phrase: string; meaning: string; example: string }[], noun = "chunk"): Question[] {
  if (chunks.length < 3) return [];
  return chunks.map((c, i) => {
    const byMeaning = i % 2 === 0;
    const pick = (x: (typeof chunks)[number]) => (byMeaning ? x.phrase : x.meaning);
    const wrong = [...chunks.slice(i + 1), ...chunks.slice(0, i)].map(pick).filter((x) => x !== pick(c)).slice(0, 3);
    return {
      question: byMeaning ? `Which ${noun} means: "${c.meaning}"?` : `What does "${c.phrase}" mean?`,
      options: [pick(c), ...wrong],
      correct: 0,
      explain: c.example ? `${c.phrase} → ${c.meaning}. Example: ${c.example}` : `${c.phrase} → ${c.meaning}`,
    };
  });
}

export const percent = (score: number, total: number) => Math.round((score / Math.max(1, total)) * 100);

export function resultMessage(pct: number) {
  if (pct >= 90) return "Excellent! You really know this part.";
  if (pct >= 70) return "Well done! Review the few mistakes and you are set.";
  if (pct >= 50) return "Not bad. Read the explanations and try again.";
  return "No worries! Listen to the dialogue again and try once more.";
}
