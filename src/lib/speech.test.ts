import { describe, it } from "node:test";
import assert from "node:assert/strict";
const expect = (a: unknown) => ({ toBe: (b: unknown) => assert.equal(a, b), toEqual: (b: unknown) => assert.deepEqual(a, b) });
import { areSignals, containsPhrase, dialogueProgress, maskLine, readTokens, speakingMetrics, spokenIndices } from "./speech";
import { review } from "./srs";

describe("speakingMetrics", () => {
  it("computes continuous time, hesitations, keywords, chunks", () => {
    const m = speakingMetrics(
      [
        { text: "I think exams are stressful", start: 0, end: 4 },
        { text: "um because we study a lot", start: 6, end: 10 }, // gap 2s → hesitation, still continuous
        { text: "for example how did your test go", start: 15, end: 19 }, // gap 5s → new run
      ],
      ["stressful", "study", "relax"],
      ["How did... go?", "Come over"],
    );
    expect(m.continuousSec).toBe(10);
    expect(m.hesitations).toBe(3); // filler + two long gaps
    expect(m.keywordsUsed).toEqual(["stressful", "study"]);
    expect(m.chunksUsed).toEqual(["How did... go?"]);
    expect(m.wordCount).toBe(17);
  });
});

describe("containsPhrase", () => {
  it("matches split chunks in order only", () => {
    expect(containsPhrase("How'd your test go yesterday", "How did... go?")).toBe(false);
    expect(containsPhrase("how did the exam go", "How did... go?")).toBe(true);
    expect(containsPhrase("go how did", "How did... go?")).toBe(false);
    expect(containsPhrase("we'd like three tickets for the 7:30 show please", "We'd like [two] tickets for the [time] show, please.")).toBe(true);
    expect(containsPhrase("would you mind moving over", "Would you mind + V-ing...?")).toBe(true);
    expect(containsPhrase("would you move over", "Would you mind + V-ing...?")).toBe(false);
  });
});

describe("maskLine", () => {
  const line = "I'm so glad you could come over after class today Frank";
  it("level 1 hides about 35% and never hides protected words", () => {
    const t = maskLine(line, ["Come over"], 1);
    expect(t.filter((x) => x.hidden).length).toBe(Math.round(t.length * 0.35));
    expect(t.find((x) => x.word === "come")!.hidden).toBe(false);
  });
  it("level 2 keeps only protected words", () => {
    const t = maskLine(line, ["Come over"], 2);
    expect(t.filter((x) => !x.hidden).map((x) => x.word)).toEqual(["come", "over"]);
  });
});

describe("spokenIndices", () => {
  it("reveals only words actually said", () => {
    const hit = spokenIndices("How did your test go?", "how did your go");
    expect([...hit]).toEqual([0, 1, 2, 4]);
  });
  it("survives a repeated start and matches times and hyphens", () => {
    expect([...spokenIndices("Come over around 10:00", "come over um sorry let me start again come over around 10:00")]).toEqual([0, 1, 2, 3]);
    expect([...spokenIndices("so time-consuming", "so time consuming")]).toEqual([0, 1]);
    expect(spokenIndices("Come over", "").size).toBe(0);
  });
  it("accepts the recognizer's spelling of contractions", () => {
    expect(spokenIndices("How'd it go? All right. I'll come", "how did it go alright I will come").size).toBe(7);
    expect([...spokenIndices("I'll bring my notes", "I'll bring my nose")]).toEqual([0, 1, 2]);
  });
});

describe("dialogueProgress", () => {
  const lines = ["How did your exam go?", "Not bad, thanks.", "I'll bring my notes."].map((t) => ({ speaker: "A", tokens: readTokens(t) }));
  it("follows one continuous recording through all lines", () => {
    expect(dialogueProgress(lines, "").line).toBe(0);
    expect(dialogueProgress(lines, "how did your").line).toBe(0);
    expect(dialogueProgress(lines, "how did your exam go").line).toBe(1);
    const skipped = dialogueProgress(lines, "how did your exam go i'll bring my notes");
    expect(skipped.line).toBe(3);
    expect(skipped.got).toBe(9);
    expect(skipped.total).toBe(12);
  });
});

describe("areSignals", () => {
  it("finds answer, reason and example", () => {
    expect(areSignals("In my opinion self-studying is better because I feel free. For example, when I study math", [])).toEqual({ answer: true, reason: true, example: true });
    expect(areSignals("self-studying needs self-discipline", ["self-discipline"])).toEqual({ answer: false, reason: true, example: false });
  });
});

describe("srs review", () => {
  const fresh = { state: "new" as const, streak: 0, due_at: 0, last_correct_at: 0 };
  it("becomes known after 3 correct answers on different days", () => {
    let s = review(fresh, true, 0);
    s = review(s, true, 86400_000);
    expect(s.state).toBe("learning");
    s = review(s, true, 2 * 86400_000);
    expect(s.state).toBe("known");
  });
  it("same-day repeats do not count, wrong answer gives short due", () => {
    let s = review(fresh, true, 1000);
    s = review(s, true, 2000);
    expect(s.streak).toBe(1);
    s = review(s, false, 3000);
    expect(s.streak).toBe(0);
    expect(s.due_at).toBe(3000 + 600_000);
  });
});

import { buildChunkQuiz, shuffleQuestions } from "./quiz";
describe("quiz", () => {
  const chunks = [
    { phrase: "How did... go?", meaning: "...thế nào?", example: "How did your exam go?" },
    { phrase: "Come over", meaning: "ghé chơi", example: "" },
    { phrase: "I'm just glad...", meaning: "mình mừng là", example: "" },
  ];
  it("builds chunk questions with the right answer first and unique options", () => {
    const qs = buildChunkQuiz(chunks);
    expect(qs.length).toBe(3);
    for (const q of qs) {
      expect(q.correct).toBe(0);
      expect(new Set(q.options).size).toBe(q.options.length);
      assert.ok(q.options.length >= 3);
    }
    expect(buildChunkQuiz(chunks.slice(0, 2)).length).toBe(0);
    // Every item must also turn up as a wrong option, or a long list could be guessed.
    const many = Array.from({ length: 10 }, (_, i) => ({ phrase: `p${i}`, meaning: `m${i}`, example: "" }));
    const wrong = new Set(buildChunkQuiz(many, "word").flatMap((q) => q.options.slice(1).map((o) => o.slice(1))));
    expect(wrong.size).toBe(10);
  });
  it("shuffling keeps the correct answer", () => {
    for (const q of shuffleQuestions(buildChunkQuiz(chunks), () => 0.3)) {
      const base = buildChunkQuiz(chunks).find((b) => b.question === q.question)!;
      expect(q.options[q.correct]).toBe(base.options[0]);
    }
  });
});
