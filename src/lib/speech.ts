/** Pure speech helpers shared by client and server. All numbers are computed here, never by the LLM (SRS §8). */

export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** A transcript segment from the browser recognizer: text with start/end seconds since recording began. */
export type Segment = { text: string; start: number; end: number };

const FILLERS = new Set(["um", "uh", "er", "ah", "hmm", "erm", "uhm"]);

/** "How did... go?" → ["how did", "go"]: every part must appear, in order. "[two]" and "+ V-ing" are gaps too. */
function phraseParts(phrase: string) {
  return phrase
    .split(/\.\.\.|…|\[[^\]]*\]|\+\s*\S+/)
    .map((p) => norm(p).join(" "))
    .filter(Boolean);
}

export function containsPhrase(text: string, phrase: string) {
  const hay = ` ${norm(text).join(" ")} `;
  let from = 0;
  for (const part of phraseParts(phrase)) {
    const i = hay.indexOf(` ${part} `, from);
    if (i < 0) return false;
    from = i + part.length;
  }
  return phraseParts(phrase).length > 0;
}

export type SpeakingMetrics = {
  continuousSec: number;
  keywordsUsed: string[];
  wpm: number;
  hesitations: number;
  chunksUsed: string[];
  wordCount: number;
};

export function speakingMetrics(segments: Segment[], keywords: string[], chunks: string[]): SpeakingMetrics {
  const segs = segments.filter((s) => norm(s.text).length).sort((a, b) => a.start - b.start);
  const text = segs.map((s) => s.text).join(" ");
  const words = norm(text);
  let continuous = 0;
  let hesitations = words.filter((w) => FILLERS.has(w)).length;
  let runStart = segs[0]?.start ?? 0;
  for (let i = 0; i < segs.length; i++) {
    const gap = i ? segs[i].start - segs[i - 1].end : 0;
    if (gap > 1.5) hesitations++;
    if (gap > 3) runStart = segs[i].start;
    continuous = Math.max(continuous, segs[i].end - runStart);
  }
  const spoken = segs.length ? segs[segs.length - 1].end - segs[0].start : 0;
  const realWords = words.filter((w) => !FILLERS.has(w)).length;
  return {
    continuousSec: Math.round(continuous),
    keywordsUsed: keywords.filter((k) => containsPhrase(text, k)),
    wpm: spoken > 0 ? Math.round((realWords / spoken) * 60) : 0,
    hesitations,
    chunksUsed: chunks.filter((c) => containsPhrase(text, c)),
    wordCount: realWords,
  };
}

export type MaskedToken = { word: string; hidden: boolean };

/** Disappearing Dialogue (FR-D6). Level 1 hides ~35% (longest non-protected words); level 2 keeps only chunks and keywords. */
export function maskLine(text: string, protectedPhrases: string[], level: 1 | 2): MaskedToken[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  const keep = new Set(protectedPhrases.flatMap(norm));
  const candidates = tokens.map((t, i) => ({ i, w: norm(t).join("") })).filter((c) => c.w && !keep.has(c.w));
  let hide: Set<number>;
  if (level === 2) hide = new Set(candidates.map((c) => c.i));
  else {
    const n = Math.round(tokens.length * 0.35);
    hide = new Set([...candidates].sort((a, b) => b.w.length - a.w.length || a.i - b.i).slice(0, n).map((c) => c.i));
  }
  return tokens.map((word, i) => ({ word, hidden: hide.has(i) }));
}

/** Speech recognition writes "how'd" as "how did" or "all right" as "alright": compare stems so a good reading is not marked wrong. */
const spokenWords = (s: string) => norm(s.replace(/\balright\b/gi, "all right")).map((w) => w.replace(/(n't|'(ll|m|re|ve|d|s))$/, "") || w);

/** Which token indices of `line` did the student say? Longest in-order match, so repeated, extra or skipped words do no harm (FR-D9). */
export function spokenIndices(line: string, transcript: string): Set<number> {
  const target = line.split(/\s+/).filter(Boolean).flatMap((t, i) => spokenWords(t).map((w) => ({ w, i })));
  const said = spokenWords(transcript);
  const n = target.length;
  const m = said.length;
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let a = n - 1; a >= 0; a--)
    for (let b = m - 1; b >= 0; b--) best[a][b] = target[a].w === said[b] ? best[a + 1][b + 1] + 1 : Math.max(best[a + 1][b], best[a][b + 1]);
  const hit = new Set<number>();
  let a = 0;
  let b = 0;
  while (a < n && b < m) {
    if (target[a].w === said[b]) {
      hit.add(target[a].i);
      a++;
      b++;
    } else if (best[a][b + 1] >= best[a + 1][b]) b++; // on a tie keep the earliest word of the line
    else a++;
  }
  return hit;
}

export type DialogueLine = { speaker: string; tokens: MaskedToken[] };

/** Every real word counts: used for reading the whole dialogue aloud. */
export const readTokens = (text: string): MaskedToken[] =>
  text.split(/\s+/).filter(Boolean).map((word) => ({ word, hidden: norm(word).length > 0 }));

/** How many hidden words of the whole dialogue were said, and which line the student has reached. */
export function dialogueProgress(lines: DialogueLine[], heard: string) {
  const tokens = lines.flatMap((l) => l.tokens);
  const hits = spokenIndices(tokens.map((t) => t.word).join(" "), heard);
  let line = 0;
  let base = 0;
  lines.forEach((l, k) => {
    const said = l.tokens.filter((_, i) => hits.has(base + i)).length;
    // Two words are needed so that one stray match does not jump ahead.
    if (said >= Math.min(2, l.tokens.length)) line = hits.has(base + l.tokens.length - 1) ? k + 1 : k;
    base += l.tokens.length;
  });
  return { hits, line, got: tokens.filter((t, i) => t.hidden && hits.has(i)).length, total: tokens.filter((t) => t.hidden).length };
}

export type AreCheck = { answer: boolean; reason: boolean; example: boolean };

/**
 * A.R.E check by signal words, so there is a score without AI.
 * shortcut: misses an answer/reason/example said without these phrases; the AI check replaces it when AI is on.
 */
export function areSignals(text: string, keywords: string[]): AreCheck {
  const t = norm(text).join(" ");
  return {
    answer: /\b(in my opinion|i (really |strongly )?(think|believe|prefer|agree|disagree)|honestly)\b/.test(t),
    reason: /\b(because|the reason|that's why|so (i|we|you|they)|(helps?|gives?|makes?) (me|us|you|students))\b/.test(t) || keywords.some((k) => containsPhrase(text, k)),
    example: /\b(for example|for instance|such as|when i)\b/.test(t),
  };
}
export const areCount = (a: AreCheck) => [a.answer, a.reason, a.example].filter(Boolean).length;

/** Speaking activities. Only opinion and are keep audio; homework and disappearing use speech-to-text alone. */
export const SPEAK_TYPES = ["opinion", "are", "homework", "disappearing"] as const;
export type SpeakType = (typeof SPEAK_TYPES)[number];
/** What `attempts.score` means depends on the activity: seconds, parts out of 3, or a 0-1 share. */
export const scoreText = (type: string, score: number | null) =>
  score === null ? "—" : type === "opinion" ? `${score}s` : type === "are" ? `${score}/3` : `${Math.round(score * 100)}%`;
