# SRS summary: Eng Bloom MVP

Condensed from the SRS Claude Doc (https://claude.ai/artifact/RZ4w7Gq3GgLshLCAbGHwsi). Priority M/S/C = Must/Should/Could.
Phase column: **1** = done in phase 1 (localhost), **2** = next, **3** = later.

## Key facts
- 1 teacher, 2-3 students (grade 10, B1 vocab / A1 speaking), laptop first. Lesson 1 "Catching Up After Class" is the reference plan.
- Lesson structure: Lesson → 5 stages → activities → content. Lesson 1 must parse to: 4 chunks, 6 dialogue turns, 3 listening questions, 6 slides, 2 homework tasks.
- Teacher-only: suggested lines, model answers, pedagogy notes (Delayed Error Correction). Never shown to students.
- Golden rules: don't interrupt a student speaking; errors corrected after. No red scores; always offer retry. Activities work without AI when quota is out. AI never invents chunks/answers outside the approved plan.
- Voice data of minors: parent consent flag (FR-A2) + user voice consent (FR-A5); only student + teacher can listen; retention 12 months (proposal).

## Functional requirements
| FR | Requirement | P | Acceptance | Phase |
|---|---|---|---|---|
| A1 | Teacher email+password login | M | wrong 5× → temporary lock | 1 |
| A2 | Teacher creates student (username, temp pw) + parent-consent flag | M | no consent → no recording | 1 |
| A3 | Student must change password on first login | M | redirected to change screen | 1 |
| A4 | Teacher resets password / disables student | S | disabled can't log in, data kept | 1 |
| A5 | Voice consent screen before first recording, revocable in settings | M | no consent → record disabled; date stored | 1 |
| B1 | Upload .docx/.pdf ≤ 20 MB | M | clear errors | 1 |
| B2 | AI parses plan into structure; unsure fields flagged | M | Lesson 1 counts above | 1 |
| B3 | AI tags teacher-only content | M | never on student screens | 1 |
| B4 | Review screen: original left, parsed right, edit/add/remove | M | edit any field | 1 |
| B5 | Upload mp3; auto-align sentence timings, manual adjust | M | click sentence plays it, ≤0.5 s off | 1 manual / 2 auto (needs server STT) |
| B6 | Publish + assign to students | M | only assigned see it; unpublish hides | 1 |
| B7 | Add lessons via same upload | M | no dev needed | 1 |
| B8 | Edit after publish keeps progress | S | chunk progress kept | 1 (by chunk id) |
| B9 | Template lesson: AI builds new plan from raw docs in Lesson 1 shape | M | all template parts present | 2 |
| B10 | Teacher asks AI to revise one part in words | M | new vs old side by side, accept/undo | 2 |
| B11 | Re-upload changed plan: AI diff, approve per change, regenerate affected activities | M | progress kept | 2 |
| B12 | Version history + rollback; student notice | S | | 3 |
| B13 | Update template anytime, versioned | S | | 3 |
| C1 | Assigned lessons with status + progress | M | updates after activity | 1 |
| C2 | One page per lesson, 5 stages | M | no external docs needed | 1 |
| C3 | "Hôm nay nên ôn": 3-5 activities in order listen, chunks, mask, shadowing, opinion | M | changes with done/due | 1 |
| C4 | Click word/chunk → Vietnamese meaning + audio | S | | 3 |
| C5 | Remember position | C | | 3 |
| C6 | Filter bar (Tất cả, Nghe, Hội thoại, Chunks, Nói, Role-play, Về nhà), remembered | M | | 1 |
| D1 | Auto-generate 6 activity types on publish | M | | 1 |
| D2 | Teacher preview, enable/disable, regenerate | M | disabled hidden | 1 |
| D3 | Quiz: 1 correct, plausible distractors, explanation | M | ≥90% of 20 usable | 1 |
| D4 | Flashcard: phrase, meaning, example, audio; self-rate | M | | 1 |
| D5 | SRS: new / learning / known | M | due cards enter session; wrong → shorter | 1 |
| D6 | Disappearing Dialogue L1 ~35%, L2 only chunks+keywords; speak → AI fills blanks | M | | 1 |
| D7 | Match chunk↔meaning, reorder dialogue | S | | 3 |
| D8 | Retry, difficulty, results per activity | S | | 3 |
| D9 | Speak-and-fill: recognized words fill blanks; unsaid stay blank | M | | 1 |
| D10 | Progress bar in every activity | M | live while speaking | 1 |
| D11 | Mascot (Bloomy) praises from real numbers, never scolds, can mute | M | | 2 |
| D12 | "Falling stars" flashcard game | S | | 3 |
| E1 | Browser recording: permission, level, replay, redo | M | Chrome/Edge/Safari | 1 (Chrome/Edge) |
| E2 | Shadowing score per sentence (pronunciation, stress "glad", linking "how'd your") | M | score + ≤2 tips | 2 (needs pronunciation STT) |
| E3 | Opinion Talk 60 s: continuous time, keywords, speed, hesitations, A.R.E | M | 5 metrics + transcript | 1 |
| E4 | Simple English, kind, ≤3 tips, starts positive | M | | 1 |
| E5 | Store audio, transcript, score per lesson/activity/time | M | replay all | 1 |
| E6 | Repeated errors (≥3×) → "Cần luyện thêm" | S | | 3 |
| E7 | Daily AI quota per student | M | friendly message, non-AI still works | 1 |
| E8 | Retry without penalty, best counts | S | | 2 |
| E9 | Live 60 s timer, keywords ticked when heard | M | auto stop at 60 s | 1 |
| E10 | 4-level rubric for Opinion Talk | S | | 3 |
| F1-F5 | Voice role-play with AI (card, twist, ≥2 chunks, ~3 s latency, report at end, hint button, 8-10 turns) | M/S | | 2 |
| G1 | Sentence Upgrade: AI suggests After (A2+/B1) + 1-line note | M | | 2 |
| G2 | Upgrade notebook → flashcards | S | | 3 |
| G3-G7 | Presentation mode Slide 1-6, timer, quick error notes, audio per sentence, separate teacher window | M/S | | 2 |
| G8 | Standard error labels | S | | 3 |
| H1-H3 | Homework tasks with due date, submit recording, AI pre-score, teacher feedback | M | | 2 |
| H4 | Notifications | C | | 3 |
| I1-I2 | Student progress screen, teacher dashboard per student (+ AI-8 summary) | M | | 2 |
| I3 | Before/after Opinion Talk comparison (same prompt) | S | | 3 |
| J1-J2, J6 | Streak (VN time, real activity), home display, gentle break message, teacher column | M | | 2 |
| J3-J5 | Daily goal, freeze, milestones 3/7/14/30 | S | | 3 |

## Metrics (computed by code)
Known chunks (3 correct reviews ≥1 day apart) · continuous seconds (gaps > 3 s break) · distinct A.R.E keywords (target 3) ·
chunks used (role-play target ≥2) · words/min + pauses > 1.5 s · shadowing average · repeated errors (≥3) · lesson completion % · streak.

## Acceptance scenario (SRS §12)
1. Upload Lesson 1 + mp3 → 4 chunks, 6 turns, 3 questions, 6 slides, 2 homework.
2. Teacher edits a field, asks AI to revise (B10), publishes, assigns.
3. Raw plan → AI builds template-shaped lesson (B9).
4. Student filters Chunks then Nghe, completes 6 required activities without external docs.
5. Disappearing Dialogue fills spoken blanks; bar moves; mascot praises.
6. Opinion Talk 60 s → 5 metrics + ≤3 tips.
7. 3 days in a row → streak 3 + mascot.
8. Homework submitted, teacher reviews, student sees feedback.
9. Student A can't read B's recordings; no parent consent → no recording.

Phase 1 covers steps 1 (without auto audio timing), 2 (without B10), 4, 5 (without mascot), 6, 9.
