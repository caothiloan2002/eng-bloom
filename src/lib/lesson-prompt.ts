/** What the speaking part needs from every lesson; shared by the plan reader, the teacher chat and the copied prompt. */
export const SPEAKING_RULES = `- "are.keywords": at least 10 words or short phrases the student can use to answer the opinion question, each with a meaning and a short example sentence. "are.patterns": at least 2 sentence patterns for the same answer, with "..." for the part the student fills in. Copy those of the plan first; if it has fewer, add easy B1 ones.
- "roleplay" must be clear without the teacher. "context": where and when it happens, who meets and what the problem is, in 2-4 short sentences. "studentRole" starts with "You are" and says what the student wants. "aiRole" describes the partner to the student and says what the partner wants. "tasks": 3 or 4 steps the student does, in order. "starter": the first sentence the student says. Keep the secret twist only in "private".`;

const added = (name: string, text: string) => text.trim() && `\n${name}:\n${text.trim()}\n`;

/**
 * Copied by the teacher into gemini.google.com. The lesson follows the plan; the mp3 is only its listening part.
 * The example must stay valid: lesson-json.test.ts checks it.
 */
export const lessonPrompt = (plan: string, scripts: string[]) => {
  const given = scripts.filter((s) => s.trim());
  return `Turn my lesson plan into a 1-1 English speaking lesson.
${plan.trim() ? "The plan is at the end of this message." : "The plan is in the file I attach. If there is no file, write a lesson about: [write your topic here]."}
- The whole lesson follows the plan. Copy its goals, chunks, questions, speaking tasks and homework as they are written.
- If the plan leaves a part out, write that part to fit the topic of the plan.
${SPEAKING_RULES}
- Model answers, teacher lines, teaching notes and the role-play twist go only in "private".
${given.length ? `- The audio scripts at the end are only the listening part. Copy ${given.length > 1 ? 'script 1 into "dialogue" and each of the others into "moreAudio", as { "id": "audio-2", "dialogue": [...] }' : 'the script into "dialogue"'}, word for word. If the plan has no listening questions, write 4 about ${given.length > 1 ? "each script" : "the script"}. Everything else still follows the plan, not the scripts.` : '- "dialogue" is the dialogue of the plan, word for word. If the plan has none, write 6 turns.'}
The student is in grade 10: B1 vocabulary, A1 speaking.

Answer with ONE json block that has exactly the structure of the example below. Do not rename or add fields.
- "data" is shown to the student and is in English, but keep Vietnamese meanings of chunks and keywords. "private" is only for the teacher.
- "answer" is the position of the right option, counted from 0. Give 4 options.
- Every chunk needs its own "id".

\`\`\`json
{
  "data": {
    "title": "Lesson 2: Weekend Plans",
    "level": "Grade 10, B1 vocabulary, A1 speaking",
    "objectives": ["Talk about weekend plans"],
    "thisOrThat": ["Stay home or go out?"],
    "dialogue": [{ "speaker": "Anna", "text": "Any plans for the weekend?" }],
    "listeningQuiz": [{ "question": "What does Anna ask about?", "options": ["The weekend", "An exam", "A trip", "A film"], "answer": 0, "explain": "She says: Any plans for the weekend?" }],
    "pronunciationNotes": ["Stress the word plans."],
    "chunks": [{ "id": "any-plans-for", "phrase": "Any plans for...", "meaning": "Asking about someone's plans", "example": "Any plans for tonight?" }],
    "are": {
      "answers": ["In my opinion, staying home is better."],
      "reasons": ["I can relax after a busy week."],
      "examples": ["For example, last Sunday I watched a film with my family."],
      "keywords": [{ "word": "relax", "meaning": "rest and feel calm", "example": "I relax at home on Sundays." }],
      "patterns": [{ "pattern": "I prefer ... because ...", "meaning": "say your choice and the reason", "example": "I prefer staying home because I can relax." }]
    },
    "roleplay": {
      "context": "It is Friday afternoon. You meet your friend at the school gate. You both have a free weekend, but you want different things.",
      "studentRole": "You are bored at home. You want to go out with your friend.",
      "aiRole": "Your friend is tired and wants to stay home.",
      "tasks": ["Ask about your friend's plans.", "Invite your friend to go out.", "Your friend says no. Ask why.", "Agree on a plan you both like."],
      "starter": "Hi! Any plans for the weekend?",
      "minChunks": 2
    },
    "opinion": { "prompt": "Is it better to stay home or go out at the weekend?", "keywords": ["relax"], "targetKeywords": 3 },
    "upgrades": [{ "before": "I very like it.", "after": "I really like it.", "note": "Use really, not very, before a verb." }],
    "homework": [{ "title": "Shadowing", "instructions": "Read the dialogue aloud for 5 minutes." }]
  },
  "private": {
    "listeningAnswers": ["The weekend."],
    "teacherScript": ["Tell me one reason."],
    "pedagogyNotes": ["Do not interrupt to correct mistakes."],
    "roleplayTwist": "It starts to rain.",
    "counterQuestions": ["What if you have homework?"]
  }
}
\`\`\`
${added("Lesson plan", plan)}${given.map((s, i) => added(`Audio script ${i + 1}`, s)).join("")}`;
};
