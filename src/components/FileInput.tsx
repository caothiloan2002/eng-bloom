"use client";
import { useEffect, useRef, useState } from "react";

/** File picker with English text: the native one follows the browser's language. */
export function FileInput({ name, accept, label }: { name: string; accept: string; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState("");
  useEffect(() => {
    // React resets the form after each action, which empties the input.
    const form = ref.current?.form;
    const clear = () => setFile("");
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);
  return (
    <label className="relative block">
      {label}
      <input ref={ref} type="file" name={name} accept={accept} required className="peer absolute inset-0 cursor-pointer opacity-0" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} />
      <span className="input mt-1 flex gap-3 peer-focus-visible:outline-3 peer-focus-visible:outline-glass"><b className="shrink-0 underline underline-offset-4">Choose file</b><span className="min-w-0 truncate text-muted">{file || "No file chosen"}</span></span>
    </label>
  );
}
