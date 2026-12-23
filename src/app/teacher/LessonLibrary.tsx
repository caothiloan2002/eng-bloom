"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { LibraryLesson } from "@/lib/library";
import { duplicateLesson, removeLesson } from "./actions";

const status = (l: LibraryLesson) =>
  l.status === "draft" ? "Draft" : l.students ? `Published to ${l.students} ${l.students === 1 ? "student" : "students"}` : "Published, no students yet";

/** The teacher's lessons: find one, open it, copy it or delete it. */
export function LessonLibrary({ lessons }: { lessons: LibraryLesson[] }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState("all");
  const [asking, setAsking] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const find = q.trim().toLowerCase();
  const shown = lessons.filter((l) => (show === "all" || l.status === show) && `${l.title} ${l.level}`.toLowerCase().includes(find));

  if (!lessons.length) return <p className="border-y border-rule/60 py-4">No lessons yet. Choose “New lesson” to start.</p>;
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-3">
        <input type="search" className="input min-w-0 flex-1 basis-56" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or level" aria-label="Search lessons" />
        <select className="input w-auto" value={show} onChange={(e) => setShow(e.target.value)} aria-label="Filter by status">
          <option value="all">All lessons</option>
          <option value="draft">Drafts</option>
          <option value="published">Published</option>
        </select>
      </div>
      <ul className="ruled border-y border-rule/60">
        {shown.map((l) => (
          <li key={l.id} className="py-2">
            <div className="flex flex-wrap items-center gap-x-6">
              <Link href={`/teacher/lessons/${l.id}`} className="min-w-0 flex-1 basis-64 py-2 hover:underline">
                <b>{l.title || "Untitled lesson"}</b>
                <span className="block text-muted">{status(l)}{l.level && ` (${l.level})`}</span>
              </Link>
              <div className="flex gap-x-6">
              <Link href={`/teacher/lessons/${l.id}/preview`} className="link" aria-label={`Preview ${l.title}`}>Preview</Link>
              <button type="button" className="link" disabled={pending} aria-label={`Duplicate ${l.title}`} onClick={() => start(() => duplicateLesson(l.id))}>Duplicate</button>
              <button type="button" className="link text-pillar-deep" disabled={pending} aria-expanded={asking === l.id} aria-label={`Delete ${l.title}`} onClick={() => setAsking(asking === l.id ? null : l.id)}>Delete</button>
              </div>
            </div>
            {asking === l.id && (
              <div role="alert" className="my-2 flex flex-wrap items-center gap-3 border border-pillar bg-paper p-4">
                <p className="min-w-0 flex-1 basis-64">
                  Delete this lesson for good?{" "}
                  {l.attempts > 0 && <b>This also deletes {l.attempts} student {l.attempts === 1 ? "result" : "results"}. </b>}
                  {l.status === "published" && "To only hide it from students, open it and unpublish it."}
                </p>
                <button type="button" className="btn-ghost" disabled={pending} onClick={() => setAsking(null)}>Keep it</button>
                <button type="button" className="btn-ghost border-pillar text-pillar-deep" disabled={pending} onClick={() => start(() => removeLesson(l.id))}>{pending ? "Deleting" : "Delete lesson"}</button>
              </div>
            )}
          </li>
        ))}
        {!shown.length && <li className="py-4">No lesson matches.</li>}
      </ul>
    </>
  );
}
