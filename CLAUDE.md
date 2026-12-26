@AGENTS.md

# Eng Bloom (Speaking Studio)

Web for 1-1 English Speaking lessons. The teacher uploads a lesson plan (.docx/.pdf), AI splits it into structured
content, the teacher reviews and publishes; students review each lesson with AI-generated activities and speaking
practice with feedback, and see their progress. Users: 1 teacher, 2-3 grade-10 students (B1 vocab, A1 speaking).

**Token rules:** read `docs/SRS-summary.md` instead of the SRS Claude Doc
(https://claude.ai/artifact/RZ4w7Gq3GgLshLCAbGHwsi, ~160 KB); open the Doc only for detail on one FR.
Use the file map below instead of scanning the repo. Next.js 16 differs from training data: check
`node_modules/next/dist/docs/` before using an unfamiliar API.

## Stack (localhost now, Vercel ready)
- Next.js 16 App Router + TypeScript + Tailwind 4, Server Actions for all mutations. `cacheComponents` is OFF.
- Database: `@libsql/client`, all calls async. Local = SQLite file `data/engbloom.db` (gitignored); Vercel = Turso, chosen when `TURSO_DATABASE_URL` is set. No files on disk: lesson mp3s are blobs in the `audio` table (max 4 MB, Vercel's request limit), lesson plans are only read for their text, the sound of student talks is a blob in `recordings` for 30 days.
- AI: `openai` pkg against OpenAI-compatible endpoints. `GEMINI_API_KEY_1`, `_2`, `_3` (Google AI Studio) and the 3 `GROQ_API_KEY` models (each with its own daily quota) take turns, alternating; a failed call goes to the next one.
- Teacher chat: Vercel AI SDK 7 (`ai`, `@ai-sdk/react`, `@ai-sdk/google`) with the same Gemini keys, one per message (`nextGeminiKey()`), no Groq backup; student data never goes into this chat (talk transcripts do go to Google/Groq through `llm()`).
- Speech-to-text: browser Web Speech API (Chrome/Edge). TTS: `speechSynthesis`. No server STT yet.
- Auth: own signed cookie (`eb_session`, HMAC with `SESSION_SECRET`), scrypt passwords.
- Tests: `node:test` run with `tsx` (vitest crashes on Node 26).

## Commands
```
npm run dev      # http://localhost:3000; first teacher is created from TEACHER_EMAIL/TEACHER_PASSWORD
npm test         # unit tests (src/**/*.test.ts); library.test.ts uses a throwaway database
npm run lint && npx tsc --noEmit && npm run build
```
**When `.env.local` has `TURSO_DATABASE_URL`, every local server and script works on the real data.** For tests set `TURSO_DATABASE_URL=file:<temporary db>` and empty AI keys.
Setup: `cp .env.example .env.local`, fill `SESSION_SECRET`, put a Google AI Studio key in
`GEMINI_API_KEY_1` (optional: `_2`, `_3`, `GROQ_API_KEY`).

## Temporary sharing with students (ngrok)
1. Once: `ngrok config add-authtoken <token from dashboard.ngrok.com>` (and `ngrok update` if it says the agent is too old).
2. Terminal A: `npm run share`. It refuses to start while a default password still works (teacher `change-me-now`, student `test`/`test1234`), then builds and serves on :3000.
3. Terminal B: `ngrok http 3000`. Send the https URL to students. HTTPS is required for the microphone.
Use the production build (not `npm run dev`). `next.config.ts` allows ngrok origins for Server Actions. Stop both terminals when done; the free URL changes each run.

## File map
```
src/lib/db.ts            schema (all tables) + async one/all/run/batch helpers (always `await`) + vnDay(); seeds first teacher
src/lib/auth.ts          session cookie, currentUser(), requireUser(role)
src/lib/ai.ts            llm(system, user, zodSchema) JSON + 1 retry, Google + Groq rotation; takeAiQuota() daily limit (FR-E7)
src/lib/lesson-schema.ts LessonData (student-visible) / LessonPrivate (teacher-only) Zod schemas
src/lib/lessons.ts       parseLessonText (AI-1), generateActivities (FR-D1; all by code, LLM only drafts a missing listening quiz), labels
src/lib/quiz.ts          pure: shuffleQuestions, buildChunkQuiz (pattern from C:\Users\admin\nihongo-bloom: quizzes built by code from stored data)
scripts/                 import-lesson1.mts (no-AI import of the Lesson 1 docx), gen-activities.mts, copy-lesson.mts (one lesson from the local file to Turso, without students); run with: node --conditions=react-server --env-file=.env.local --import tsx scripts/<file> <arg>
src/lib/speech.ts        pure: speakingMetrics, maskLine, spokenIndices, dialogueProgress (words said + current line), areSignals (A.R.E without AI), scoreText, containsPhrase
src/lib/srs.ts           pure: spaced repetition for chunks and for the opinion words (FR-D5); wordCards(are.keywords) = cards with ids "w:..." in the same chunk_progress table
src/lib/useSpeech.ts     client hook over Web Speech API with segment timings; speak()
src/app/actions.ts       login (5-fail lockout), changePassword, logout
src/app/teacher/         three lists: lessons, students, recent talks (page.tsx), actions.ts (publishLesson saves the posted lesson first), lessons/[id] review: LessonEditor = foldable groups + one save bar
src/app/teacher/lessons/new/ small Gemini chat (api/teacher-chat); a finished reply fills the lesson preview by itself (lib/lesson-json.ts validates); the audio + script frames at the top go with every way to make a lesson (chat, paste, .docx/.pdf, blank: all end in `finish()`), and the chat gets the scripts; 3 tabs: chat, paste from gemini.google.com, upload or blank (all stay mounted)
src/app/student/         home = current lesson + one button (page.tsx), actions.ts, lessons/[id]: LessonView shows ONE part at a time, chosen by the hash (#quiz, #opinion...); parts stay mounted, PartActive.ts stops mic/voice when the student leaves; activities.tsx; SpeakTask.tsx = the one recorder (record → replay → save → corrections) used by opinion, are (they also need consent); homework and disappearing use it with speech-to-text only, misread words in bold
src/app/api/files/[name] serves lesson audio from the database with access checks
src/lib/library.ts       teacher library: listLessons, createLesson (the only insert), duplicateLesson (shares the audio), deleteLesson (also student results), setAudio (one mp3 per track, table lesson_audio; removes audio no lesson uses), withIds, updateLesson; UI = teacher/LessonLibrary.tsx
src/lib/script.ts        pure: "Anna: Hi" text <-> dialogue turns (script box beside each mp3); tracks(d) = every audio of a lesson: `dialogue` + `audioId` is the first and the one students practise, `moreAudio` is listening only; components/AudioFrame.tsx = one mp3 with its script; lib/lesson-prompt.ts = prompt to copy into gemini.google.com: the lesson follows the plan, the mp3 script is only its listening part
src/lib/steps.ts         pure: the 5 steps (Listen, Chunks, Dialogue, Speak, Homework), what is done, what is next
src/components/          LessonWindow (stained-glass step nav), Marquee (result sign), Icon, UserMenu, Logo (speaking rose; tab icon = app/icon.svg), FileInput, ActionForm, Replay, SpeakButton
```

## Design: Victorian London print, American sign colours
- All colours, fonts and shared classes are in `globals.css` (`@theme` + `.wrap .btn .btn-ghost .link .input .sheet .ruled .night .marquee`). Use only those names, never raw Tailwind colours (rose-500...).
- Dark "night" masthead, light page. The stained-glass window is the only showpiece; keep everything else plain.
- `font-display` (Grenze Gotisch) for titles from 28px; Libre Franklin for the rest. At most one red `.btn` for the next action.
- No emoji, cards in cards, uppercase labels, "·" strings, arrows in button text, gradients, entrance animations. Few words. Targets ≥ 44px, no sideways scroll at 390px.
- Pictures (public domain): `public/thames-1845.webp` = F. J. Smyth, London panorama 1845, Wellcome Collection L0023693; `public/over-london-by-rail-1872.webp` = Gustave Doré, Wikimedia Commons `File:Bpt6k10470488 f277.jpg`.

## Rules
- Teacher-only content lives in `lessons.private`; student code paths read only `lessons.data`. Never pass `private` to a student page/action.
- Every number about speaking (seconds, words, keywords, chunks, hesitations) is computed in `speech.ts`, never by the LLM.
- Quizzes/activities work with no AI: listening quiz options live in `LessonData.listeningQuiz` (teacher-editable), listening uses the lesson mp3 if there is one, else browser TTS (`ListenDialogue`).
- Every LLM output goes through a Zod schema via `llm()`. Activities are generated once at publish and stored.
- Every AI call made for a student goes through `takeAiQuota()`; non-AI activities must keep working when quota is out.
- Student voice: only opinion/are are stored (`src/lib/recordings.ts`), 30 days, for the teacher and that student (`/api/recordings/[id]`); taking back consent deletes them. The app never sends the sound to an AI (the browser's own speech recognition may use Google/Microsoft servers). Changing any of this means new consent texts and a new `VOICE_KEPT_SINCE` in `auth.ts`. The talk is saved first (`saveRecording`, no AI); `coachAttempt` then adds sentence corrections and can be called again later if AI was off.
- Student feedback: simple A2 English, kind, max 3 tips, starts with a positive point. All UI text, errors and teacher chat replies are English for every role; only lesson content (chunk meanings) may be Vietnamese.
- Speak step = learn the words (cards, quiz) → build your opinion → talk → role-play. Every lesson needs ≥ 10 `are.keywords` and ≥ 2 `are.patterns` (`SPEAKING_RULES` in lesson-prompt.ts tells the AIs; the editor warns the teacher).
- Chunk progress is keyed by `chunks[].id`, so editing a lesson keeps progress (FR-B8).

## Status
Phase 1 done (localhost): FR-A1/A2/A3/A4/A5, B1-B4, B6, B7, C1-C3, C6, D1-D6, D9, D10,
E1, E3, E4, E5, E7, E9. Next phases: see `docs/SRS-summary.md`. Deploying to Vercel needs these env vars:
`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `SESSION_SECRET`, `TEACHER_EMAIL`, `TEACHER_PASSWORD`, `GEMINI_API_KEY_1` to `_3`, `GEMINI_MODEL`, `AI_*`, `GROQ_API_KEY`.
