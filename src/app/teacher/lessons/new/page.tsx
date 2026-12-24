import { nextGeminiKey } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { LessonChat } from "./LessonChat";

export default async function NewLesson() {
  await requireUser("teacher");
  return (
    <div className="wrap max-w-6xl space-y-6 py-8">
      <h1>New lesson</h1>
      <LessonChat hasKey={!!nextGeminiKey()} />
    </div>
  );
}
