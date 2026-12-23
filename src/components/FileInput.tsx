"use client";
import { useEffect, useRef, useState } from "react";

const MAX = 4 * 1024 * 1024; // Checked here too: the server drops a bigger request before any code of ours can answer.

/** File picker with English text: the native one follows the browser's language. `onFile` is for a picker outside its form. */
export function FileInput({ name, accept, label, onFile }: { name: string; accept: string; label: string; onFile?: (f: File | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState("");
  const [tooBig, setTooBig] = useState(false);
  useEffect(() => {
    // React resets the form after each action, which empties the input.
    const form = ref.current?.form;
    const clear = () => setFile("");
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);
  function pick(input: HTMLInputElement) {
    const big = (input.files?.[0]?.size ?? 0) > MAX;
    if (big) input.value = "";
    const f = input.files?.[0] ?? null;
    setTooBig(big);
    setFile(f?.name ?? "");
    onFile?.(f);
  }
  return (
    <label className="relative block">
      {label}
      <input ref={ref} type="file" name={name} accept={accept} required className="peer absolute inset-0 cursor-pointer opacity-0" onChange={(e) => pick(e.target)} />
      <span className="input mt-1 flex gap-3 peer-focus-visible:outline-3 peer-focus-visible:outline-glass"><b className="shrink-0 underline underline-offset-4">Choose file</b><span className="min-w-0 truncate text-muted">{file || "No file chosen"}</span></span>
      {tooBig && <span role="alert" className="mt-1 block text-pillar-deep">This file is larger than 4 MB. Choose a smaller one.</span>}
    </label>
  );
}
