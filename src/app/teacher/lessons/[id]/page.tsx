import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { FileInput } from "@/components/FileInput";
import { all } from "@/lib/db";
import { ACTIVITY_LABEL, activitiesFor, getLesson, lessonData, lessonPrivate } from "@/lib/lessons";
import { toggleActivity, unpublishLesson, uploadAudio } from "../../actions";
import { LessonEditor } from "./LessonEditor";

export default async function ReviewLesson({ params }: PageProps<"/teacher/lessons/[id]">) {
  await requireUser("teacher");
  const id = Number((await params).id);
  const l = await getLesson(id);
  if (!l) notFound();
  const students = await all<{ id: number; display_name: string; assigned: number }>(
    "select u.id, u.display_name, exists(select 1 from assignments a where a.lesson_id = ? and a.student_id = u.id) assigned from users u where role = 'student' and disabled = 0",
    id,
  );
  const acts = await activitiesFor(id, false);
  const published = l.status === "published";

  return (
    <LessonEditor
      id={id}
      published={published}
      students={students}
      sourceText={l.source_text ?? ""}
      data={lessonData(l)}
      priv={lessonPrivate(l)}
      audioUrl={l.audio_path ? `/api/files/${l.audio_path}` : null}
      audioForm={
        <ActionForm action={uploadAudio.bind(null, id)} submit={l.audio_path ? "Replace audio" : "Upload audio"} pendingText="Uploading" className="flex flex-wrap items-end gap-3 [&_.btn]:border [&_.btn]:border-soot [&_.btn]:bg-transparent [&_.btn]:text-soot">
          <FileInput name="audio" accept=".mp3,.m4a,.wav" label=".mp3, .m4a or .wav file, up to 4 MB" />
        </ActionForm>
      }
      parts={
        acts.length > 0 && (
          <details>
            <summary>Turn activities on or off</summary>
            <ul className="ruled max-w-xl pb-4">
              {acts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 py-1">
                  <span className={a.enabled ? "" : "text-muted"}>{ACTIVITY_LABEL[a.type] ?? a.type}{!a.enabled && " (off)"}</span>
                  <form action={toggleActivity.bind(null, a.id, id)}><button className="link">{a.enabled ? "Turn off" : "Turn on"}</button></form>
                </li>
              ))}
            </ul>
          </details>
        )
      }
      unpublish={published && <form action={unpublishLesson.bind(null, id)}><button className="link">Unpublish and hide it from students now</button></form>}
    />
  );
}
