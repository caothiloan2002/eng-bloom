import { requireUser } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { FileInput } from "@/components/FileInput";
import { createBlankLesson, uploadLesson } from "../../actions";
import { LessonChat } from "./LessonChat";

export default async function NewLesson() {
  await requireUser("teacher");
  return (
    <div className="wrap max-w-6xl space-y-6 py-8">
      <h1>New lesson</h1>
      <LessonChat hasKey={!!process.env.GEMINI_API_KEY}>
        <h3>Upload a lesson plan</h3>
        <ActionForm action={uploadLesson} submit="Upload and read the plan" pendingText="Reading the plan, this can take 1-2 minutes">
          <FileInput name="file" accept=".docx,.pdf" label=".docx or .pdf file, up to 4 MB" />
        </ActionForm>
        <h3 className="pt-4">Write it yourself</h3>
        <ActionForm action={createBlankLesson} submit="Start a blank lesson" pendingText="Creating" className="space-y-3 [&_.btn]:border [&_.btn]:border-soot [&_.btn]:bg-transparent [&_.btn]:text-soot">
          <label className="block">Lesson title<input name="title" className="input mt-1" autoComplete="off" required /></label>
        </ActionForm>
      </LessonChat>
    </div>
  );
}
