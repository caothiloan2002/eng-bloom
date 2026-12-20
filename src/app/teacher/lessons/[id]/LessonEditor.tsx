"use client";
import { useActionState, useState } from "react";
import type { LessonData, LessonPrivate } from "@/lib/lesson-schema";
import { saveLesson } from "../../actions";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** Generic field editor: every field editable, arrays get add/remove (FR-B4). */
function Field({ value, onChange, path, uncertain }: { value: Json; onChange: (v: Json) => void; path: string; uncertain: string[] }) {
  const flag = uncertain.includes(path) ? "ring-2 ring-amber-400" : "";
  if (typeof value === "string")
    return value.length > 60 ? (
      <textarea className={`input text-sm ${flag}`} rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
    ) : (
      <input className={`input text-sm ${flag}`} value={value} onChange={(e) => onChange(e.target.value)} />
    );
  if (typeof value === "number" || value === null)
    return (
      <input
        type="number"
        step="0.1"
        className={`input w-28 text-sm ${flag}`}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      />
    );
  if (typeof value === "boolean") return <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />;
  if (Array.isArray(value)) {
    const blank = (v: Json): Json =>
      typeof v === "string" ? "" : typeof v === "number" ? 0 : Array.isArray(v) ? [] : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, blank(x)])) : null;
    return (
      <div className={`space-y-2 ${flag}`}>
        {value.map((item, i) => (
          <div key={i} className="flex gap-2 border-l-2 border-rose-100 pl-2">
            <div className="flex-1">
              <Field value={item} path={`${path}[${i}]`} uncertain={uncertain} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} />
            </div>
            <button type="button" className="text-red-600" title="Xóa" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => onChange([...value, value.length ? blank(value[0]) : ""])}>+ Thêm</button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {Object.entries(value).map(([k, v]) => (
        <div key={k}>
          <div className="text-xs font-medium text-slate-500">{k}</div>
          <Field value={v} path={path ? `${path}.${k}` : k} uncertain={uncertain} onChange={(nv) => onChange({ ...value, [k]: nv })} />
        </div>
      ))}
    </div>
  );
}

export function LessonEditor({ id, sourceText, data: initData, priv: initPriv, audioUrl }: { id: number; sourceText: string; data: LessonData; priv: LessonPrivate; audioUrl: string | null }) {
  const [data, setData] = useState(initData);
  const [priv, setPriv] = useState(initPriv);
  const [state, action, pending] = useActionState(saveLesson.bind(null, id), undefined);
  const [showScript, setShowScript] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <input type="hidden" name="private" value={JSON.stringify(priv)} />
      {data.uncertain.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm">⚠️ AI chưa chắc ở: {data.uncertain.join(", ")} (viền vàng). Hãy kiểm tra.</p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card max-h-[70vh] overflow-auto">
          <h2 className="mb-2">Bản gốc</h2>
          <pre className="whitespace-pre-wrap text-sm">{sourceText}</pre>
        </section>
        <section className="card max-h-[70vh] space-y-6 overflow-auto">
          <div>
            <h2 className="mb-2">Nội dung cho học sinh</h2>
            <Field value={data as unknown as Json} path="" uncertain={data.uncertain} onChange={(v) => setData(v as unknown as LessonData)} />
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <h2 className="mb-2">🔒 Chỉ giáo viên (không bao giờ hiện cho học sinh)</h2>
            <Field value={priv as unknown as Json} path="" uncertain={[]} onChange={(v) => setPriv(v as unknown as LessonPrivate)} />
          </div>
        </section>
      </div>

      {(audioUrl || data.dialogue.length > 0) && (
        <section className="card space-y-3">
          <h2>Audio và script hội thoại</h2>
          {audioUrl && <audio src={audioUrl} controls className="w-full" />}
          <button type="button" className="btn-ghost" onClick={() => setShowScript(!showScript)} aria-expanded={showScript}>
            {showScript ? "🙈 Ẩn script" : "👁 Hiện script"}
          </button>
          {showScript && (
            <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{data.dialogue.map((t) => `${t.speaker}: ${t.text}`).join("\n")}</pre>
          )}
        </section>
      )}

      <div className="sticky bottom-2 flex items-center gap-3">
        <button className="btn shadow-lg" disabled={pending}>{pending ? "Đang lưu..." : "💾 Lưu nội dung"}</button>
        {state?.error && <span className="text-sm text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
