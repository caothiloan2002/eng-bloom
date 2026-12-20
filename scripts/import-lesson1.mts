// One-off, no-AI import of the Lesson 1 plan: node --conditions=react-server --env-file=.env.local --import tsx scripts/import-lesson1.ts <file.docx>
import fs from "node:fs";
import path from "node:path";
import mammoth from "mammoth";
import { db, run, one, UPLOAD_DIR } from "../src/lib/db";
import { LessonData, LessonPrivate } from "../src/lib/lesson-schema";

const file = process.argv[2];
if (!file) throw new Error("usage: import-lesson1.ts <file.docx>");
const kw = [
  ["time-consuming", "takes a lot of time"], ["academic pressure", "stress from school work"], ["flexible schedule", "you choose your own time"],
  ["burnout", "being too tired to continue"], ["self-discipline", "making yourself study"], ["stay focused", "keep your attention on one thing"],
] as const;
const Q = "Is taking extra classes better than self-studying at home?";

const data = LessonData.parse({
  title: "Lesson 1: Catching Up After Class",
  level: "Grade 10 · B1 vocabulary · A1 speaking · 90 minutes",
  objectives: [
    "Use 4 chunks naturally: How did... go?, I'm just glad..., Do you feel like..., Come over",
    "Speak for 1 minute and give your opinion with A.R.E, using at least 3 keywords",
  ],
  thisOrThat: [
    "Math or Literature?", "Morning class or Afternoon class?", "Group study or Self-study?",
    "Online learning or In-person learning (at school)?", "Strict teacher (easy exams) or Funny teacher (hard exams)?",
  ],
  listeningQuestions: [
    "What exam did Frank just finish, and how did he feel about it?",
    "How did Linda's presentation go? Did Frank help her?",
    "What is their plan for tomorrow, and what time will they meet?",
  ],
  // Right option = teacher's model answer; distractors are drafted by Claude: the teacher should review them in the editor.
  listeningQuiz: [
    { question: "What exam did Frank just finish, and how did he feel about it?", answer: 0, explain: "Frank finished his physics exam. He said: \"Not bad. I'm just glad it's over!\"",
      options: ["A physics exam. It was not bad, and he is glad it is over.", "A math exam. He is worried about it.", "A physics exam. He is angry about it.", "An English exam. He is bored."] },
    { question: "How did Linda's presentation go? Did Frank help her?", answer: 1, explain: "Linda said: \"It went really well. Thanks for helping me with it!\"",
      options: ["It went badly. Frank did not help.", "It went really well. Frank helped her.", "It went well. Linda did it alone.", "She forgot her presentation."] },
    { question: "What is their plan for tomorrow, and what time will they meet?", answer: 2, explain: "They will study math together at Linda's house. Linda said: \"Come over around 10:00, after breakfast.\"",
      options: ["Play games at Frank's house at 10:00.", "Study physics at school after lunch.", "Study math at Linda's house at about 10:00. Frank brings his notes.", "Go shopping at 10:00. Linda brings her notes."] },
  ],
  dialogue: [
    ["Linda", "Hey! How did your physics exam go?"],
    ["Frank", "Not bad, thanks. I'm just glad it's over! How about you — how'd your presentation go?"],
    ["Linda", "Oh, it went really well. Thanks for helping me with it!"],
    ["Frank", "No problem. So ... do you feel like studying tomorrow for our math exam?"],
    ["Linda", "Yeah, sure! Come over around 10:00, after breakfast."],
    ["Frank", "All right. I'll bring my notes."],
  ].map(([speaker, text]) => ({ speaker, text, startSec: null, endSec: null })),
  pronunciationNotes: [
    "\"I'm just glad...\": stress the word glad (just adds a feeling of relief).",
    "\"How'd your presentation...\": link the sounds naturally, /howdj-yer/, do not read word by word.",
  ],
  chunks: [
    { id: "how-did-go", phrase: "How did... go?", meaning: "Asking how something went", example: "How did your exam go?" },
    { id: "im-just-glad", phrase: "I'm just glad...", meaning: "Saying you feel relieved", example: "I'm just glad it's over!" },
    { id: "do-you-feel-like", phrase: "Do you feel like...", meaning: "Asking if someone wants to do something", example: "Do you feel like studying tomorrow?" },
    { id: "come-over", phrase: "Come over", meaning: "Visit someone at their place", example: "Come over around 10:00, after breakfast." },
  ],
  are: {
    answers: ["In my opinion, [extra classes / self-studying] is much better.", "Honestly, both have pros and cons, but I prefer [extra classes / self-studying]."],
    reasons: [
      "Taking too many extra classes is really time-consuming and puts us under academic pressure.",
      "Studying at home gives me a flexible schedule, so I can avoid burnout.",
      "Self-studying requires strong self-discipline, which is really hard for me.",
      "Going to extra classes helps me stay focused and ask teachers when I get stuck.",
    ],
    examples: ["For example, when I study [Math / English / Physics], I usually [...]."],
    keywords: kw.map(([word, meaning]) => ({ word, meaning })),
  },
  roleplay: {
    context: "Two friends meet right after the Physics exam at school.",
    studentRole: "You have just finished the exam. You feel relieved and want to invite your friend for milk tea or some fun to relax.",
    aiRole: "Your friend is panicking: tomorrow is the Math exam and they have not studied anything. They refuse to go out and ask you to come over to study.",
    minChunks: 2,
  },
  opinion: { prompt: Q, keywords: kw.map(([w]) => w), targetKeywords: 3 },
  upgrades: [],
  homework: [
    { title: "Wednesday: Shadowing (5 minutes)", instructions: "Listen to the audio again and record yourself reading the whole dialogue. Link the sounds in how'd your and stress the word glad." },
    { title: "Sunday: 1-minute voice message", instructions: "Record exactly 60 seconds answering: \"What is the most stressful thing about being a 10th grader?\". Do not read from paper. It is OK to hesitate. Use at least 2 keywords: time-consuming, academic pressure, flexible schedule, burnout, self-discipline, stay focused." },
  ],
  slides: [
    { title: "Slide 1 — This or That: School Edition", body: "1. Math or Literature?\n2. Morning class or Afternoon class?\n3. Group study or Self-study?\n4. Online learning or In-person learning (at school)?\n5. Strict teacher (easy exams) or Funny teacher (hard exams)?" },
    { title: "Slide 2 — Listen & Catch the Main Idea", body: "1. What exam did Frank just finish, and how did he feel about it?\n2. How did Linda's presentation go? Did Frank help her?\n3. What is their plan for tomorrow, and what time will they meet?" },
    { title: "Slide 3A — Disappearing Dialogue: Level 1 (che ~35%)", body: "Dialogue with about 35% of the words hidden (built from the original dialogue)." },
    { title: "Slide 3B — Disappearing Dialogue: Level 2 (chunks and keywords only)", body: "Dialogue with only the chunks and keywords left." },
    { title: "Slide 4 — Think & Build: A.R.E", body: `Question: "${Q}"\nA – Answer: choose 1 opening sentence\nR – Reason: choose 2 reasons\nE – Example: For example, when I study [Math / English / Physics], I usually [...]` },
    { title: "Slide 5 — Role-play Challenge", body: "Situation: two friends meet after the Physics exam. Challenge: use at least 2 phrases: I'm just glad it's over | Do you feel like... | Come over" },
    { title: "Slide 6 — 1-Minute Opinion Talk", body: `Question: "${Q}"\nA: In my opinion... / Honestly, I prefer...\nR: ${kw.map(([w]) => w).join(" • ")}\nE: For example, when I study...` },
  ],
  uncertain: [],
});

const priv = LessonPrivate.parse({
  listeningAnswers: [
    "Physics exam — Not bad, he is just glad it's over.",
    "It went really well. Yes, Frank helped her with it.",
    "Study together for their math exam at Linda's house around 10:00 (after breakfast); Frank will bring his notes.",
  ],
  teacherScript: [
    "\"Trong lớp mình có 2 luật thôi: Một là khi em đang nói, cô/thầy sẽ không ngắt lời sửa lỗi để em nói cho trôi chảy. Hai là em được phép nói vấp, được phép quên từ. Cuối giờ mình mới cùng nhau nâng cấp câu cho hay hơn nhé!\"",
  ],
  pedagogyNotes: [
    "Delayed Error Correction (Chặng 4, 25 phút): tuyệt đối không ngắt lời sửa lỗi. Chỉ ghi nhanh 3 câu HS khựng hoặc sai rõ nhất vào bảng Sentence Upgrade ở Chặng 5.",
    "This or That: chỉ hỏi thêm đúng 1 câu \"Why?\" hoặc \"Tell me one reason.\"; không sửa ngữ pháp, chỉ nghe để nắm tốc độ nói và lỗi phát âm hay gặp.",
    "Blind Listening: không mở PDF; bật audio 2 lần, lần 2 dừng ngay sau câu chứa đáp án.",
  ],
  roleplayTwist: "GV đóng bạn đang cực kỳ hoảng loạn vì mai thi Toán mà chưa học gì: từ chối đi chơi và đòi HS qua nhà ôn bài hộ. HS phải thuyết phục hoặc tìm giải pháp vẹn đôi đường (vừa uống trà sữa vừa ôn bài).",
  counterQuestions: [
    "What if a student is too lazy to study at home without a teacher?",
    "How many hours a week do you think is enough for extra classes?",
  ],
});

const text = (await mammoth.extractRawText({ path: file })).value;
fs.copyFileSync(file, path.join(UPLOAD_DIR, "source-lesson1.docx"));
const existing = one<{ id: number }>("select id from lessons where source_name = ?", path.basename(file));
if (existing) {
  run("update lessons set title = ?, data = ?, private = ?, source_text = ?, version = version + 1 where id = ?", data.title, JSON.stringify(data), JSON.stringify(priv), text, existing.id);
  console.log("updated lesson", existing.id);
} else {
  const id = run(
    "insert into lessons (title, source_name, source_text, data, private) values (?, ?, ?, ?, ?)",
    data.title, path.basename(file), text, JSON.stringify(data), JSON.stringify(priv),
  ).lastInsertRowid;
  console.log("created draft lesson", id);
}
db.close();
