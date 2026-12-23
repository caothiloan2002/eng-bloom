"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { speak } from "@/lib/useSpeech";
import { Icon } from "./Icon";

/** loading = clicked, waiting for the browser to load the voice; speaking = audio is playing. */
export type SpeakState = "idle" | "loading" | "speaking" | "error";

/** Tracks a TTS request so a button can show feedback at once (click → spinner → sound waves). */
export function useSpeaker() {
  const [state, setState] = useState<SpeakState>("idle");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const set = useCallback((s: SpeakState) => alive.current && setState(s), []);
  const say = useCallback(
    (text: string) => {
      set("loading");
      const ok = speak(text, { onStart: () => set("speaking"), onEnd: () => set("idle") });
      if (!ok) {
        set("error");
        setTimeout(() => set("idle"), 2500);
      }
    },
    [set],
  );
  return { state, say };
}

export function SpeakIcon({ state }: { state: SpeakState }) {
  if (state === "loading") return <span className="sp-spin" aria-hidden="true" />;
  if (state === "speaking")
    return (
      <span className="sp-eq" aria-hidden="true">
        <i /><i /><i />
      </span>
    );
  if (state === "error") return <Icon name="cross" />;
  return (
    <svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19 5a10 10 0 0 1 0 14" />
    </svg>
  );
}

export const speakProps = (state: SpeakState, label: string) => ({
  className: `sp ${state !== "idle" ? "sp-on" : ""}`,
  "aria-busy": state === "loading",
  "aria-label": state === "loading" ? `${label} (loading the voice)` : label,
  title: state === "error" ? "This browser cannot read aloud" : state === "loading" ? "Loading the voice..." : label,
});

export function SpeakButton({ text, children, className = "btn-ghost", label = "Listen" }: { text: string; children?: React.ReactNode; className?: string; label?: string }) {
  const { state, say } = useSpeaker();
  const p = speakProps(state, label);
  return (
    <button
      type="button"
      className={`${className} ${p.className}`}
      aria-busy={p["aria-busy"]}
      aria-label={p["aria-label"]}
      title={p.title}
      onClick={(e) => {
        e.stopPropagation();
        say(text);
      }}
    >
      <SpeakIcon state={state} />
      {children}
    </button>
  );
}
