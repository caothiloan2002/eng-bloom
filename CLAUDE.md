@AGENTS.md

# Eng Bloom (Speaking Studio)

Web for 1-1 English Speaking lessons. The teacher uploads a lesson plan (.docx/.pdf), AI splits it into structured
content, the teacher reviews and publishes; students review each lesson with AI-generated activities and speaking
practice with feedback, and see their progress. Users: 1 teacher, 2-3 grade-10 students (B1 vocab, A1 speaking).

**Token rules:** read `docs/SRS-summary.md` instead of the SRS Claude Doc
(https://claude.ai/artifact/RZ4w7Gq3GgLshLCAbGHwsi, ~160 KB); open the Doc only for detail on one FR.
Use the file map below instead of scanning the repo. Next.js 16 differs from training data: check
`node_modules/next/dist/docs/` before using an unfamiliar API.

## Stack (phase 1: localhost only)
- Next.js 16 App Router + TypeScript + Tailwind 4, Server Actions for all mutations. `cacheComponents` is OFF.
- SQLite via built-in `node:sqlite` (Node ≥ 22.5; dev machine has Node 26). DB + uploads in `data/` (gitignored).
- AI: one OpenAI-compatible client (`openai` pkg). Local = 9router at `http://localhost:20128/v1`.
- Speech-to-text: browser Web Speech API (Chrome/Edge). TTS: `speechSynthesis`. No server STT yet.
- Auth: own signed cookie (`eb_session`, HMAC with `SESSION_SECRET`), scrypt passwords.
- Tests: `node:test` run with `tsx` (vitest crashes on Node 26).

## Commands
```
npm run dev      # http://localhost:3000; first teacher is created from TEACHER_EMAIL/TEACHER_PASSWORD
npm test         # pure-logic unit tests (src/**/*.test.ts)
npm run lint && npx tsc --noEmit && npm run build
```
Setup: `cp .env.example .env.local`, fill `SESSION_SECRET`, start 9router, connect a free provider in its
dashboard, put its key + model id in `AI_API_KEY` / `AI_MODEL`.

## Temporary sharing with students (ngrok)
1. Once: `ngrok config add-authtoken <token from dashboard.ngrok.com>` (and `ngrok update` if it says the agent is too old).
2. Terminal A: `npm run share`. It refuses to start while a default password still works (teacher `change-me-now`, student `test`/`test1234`), then builds and serves on :3000.
3. Terminal B: `ngrok http 3000`. Send the https URL to students. HTTPS is required for the microphone.
Use the production build (not `npm run dev`). `next.config.ts` allows ngrok origins for Server Actions. Stop both terminals when done; the free URL changes each run.

## File map
```
src/lib/db.ts            SQLite schema (all tables) + one/all/run helpers + vnDay(); seeds first teacher
src/lib/auth.ts          session cookie, currentUser(), requireUser(role)
src/lib/ai.ts            llm(system, user, zodSchema) JSON + 1 retry; takeAiQuota() daily limit (FR-E7)
src/lib/lesson-schema.ts LessonData (student-visible) / LessonPrivate (teacher-only) Zod schemas
src/lib/lessons.ts       parseLessonText (AI-1), generateActivities (FR-D1; all by code, LLM only drafts a missing listening quiz), labels
src/lib/quiz.ts          pure: shuffleQuestions, buildChunkQuiz (pattern from C:\Users\admin\nihongo-bloom: quizzes built by code from stored data)
scripts/                 import-lesson1.mts (no-AI import of the Lesson 1 docx), gen-activities.mts; run with: node --conditions=react-server --env-file=.env.local --import tsx scripts/<file> <arg>
src/lib/speech.ts        pure: speakingMetrics, maskLine (Disappearing Dialogue), spokenIndices, containsPhrase
src/lib/srs.ts           pure: chunk spaced repetition (FR-D5)
src/lib/useSpeech.ts     client hook over Web Speech API with segment timings; speak()
src/app/actions.ts       login (5-fail lockout), changePassword, logout
src/app/teacher/         students + upload (page.tsx), actions.ts, lessons/[id] review/publish + LessonEditor
src/app/student/         home "Hôm nay nên ôn" (page.tsx), actions.ts, lessons/[id] LessonView + activities.tsx
src/app/api/files/[name] serves audio with access checks
```

## Rules
- Teacher-only content lives in `lessons.private`; student code paths read only `lessons.data`. Never pass `private` to a student page/action.
- Every number about speaking (seconds, words, keywords, chunks, hesitations) is computed in `speech.ts`, never by the LLM.
- Quizzes/activities work with no AI: listening quiz options live in `LessonData.listeningQuiz` (teacher-editable), listening uses mp3 if uploaded else browser TTS (`ListenDialogue`).
- Every LLM output goes through a Zod schema via `llm()`. Activities are generated once at publish and stored.
- Every AI call made for a student goes through `takeAiQuota()`; non-AI activities must keep working when quota is out.
- Student feedback: simple A2 English, kind, max 3 tips, starts with a positive point; Vietnamese UI text.
- Chunk progress is keyed by `chunks[].id`, so editing a lesson keeps progress (FR-B8).

## Status
Phase 1 done (localhost): FR-A1/A2/A3/A4/A5, B1-B4, B5 (manual timing), B6, B7, C1-C3, C6, D1-D6, D9, D10,
E1, E3, E4, E5, E7, E9. Next phases: see `docs/SRS-summary.md`. Deploying to Vercel later needs: SQLite → Postgres
(e.g. Supabase/Neon), `data/` uploads → blob storage, 9router → hosted free provider (Gemini/Groq) via the same env vars.
