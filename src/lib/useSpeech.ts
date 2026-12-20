"use client";
import { useEffect, useRef, useState } from "react";
import type { Segment } from "./speech";

/* Minimal typing for the browser Web Speech API (Chrome/Edge; Safari partial). */
type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export const speechSupported = () =>
  typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

/**
 * Live recognition with per-segment timing, so metrics can be computed by code (FR-E9, FR-D9).
 * With continuous=true it keeps listening until stop(): Chrome ends a session after some silence, so we reopen it.
 */
export function useSpeech() {
  const rec = useRef<SR | null>(null);
  const t0 = useRef(0);
  const starts = useRef<Record<number, number>>({});
  const active = useRef(false);
  const [listening, setListening] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");

  function open(continuous: boolean) {
    const W = window as unknown as Record<string, new () => SR>;
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) {
      active.current = false;
      setListening(false);
      return setError("This browser cannot recognise speech. Please use Chrome or Edge.");
    }
    const r = new Ctor();
    r.lang = "en-US";
    r.continuous = continuous;
    r.interimResults = true;
    starts.current = {}; // result indexes restart in every recognition session
    r.onresult = (e) => {
      const now = (performance.now() - t0.current) / 1000;
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        starts.current[i] ??= now;
        const res = e.results[i];
        if (res.isFinal) {
          const seg = { text: res[0].transcript.trim(), start: starts.current[i], end: now };
          setSegments((s) => [...s, seg]);
        } else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        active.current = false;
        setError("Speech recognition is blocked. Please allow the microphone in your browser.");
      } else if (e.error !== "no-speech" && e.error !== "aborted") setError(`Speech recognition error: ${e.error}`);
    };
    r.onend = () => {
      if (active.current && continuous) return void setTimeout(() => active.current && open(true), 150);
      active.current = false;
      setListening(false);
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      /* already started: ignore */
    }
  }

  function start({ continuous = true } = {}) {
    t0.current = performance.now();
    active.current = true;
    setSegments([]);
    setInterim("");
    setError("");
    setListening(true);
    open(continuous);
  }

  const stop = () => {
    active.current = false;
    rec.current?.stop();
  };
  useEffect(
    () => () => {
      active.current = false;
      rec.current?.stop();
    },
    [],
  );
  const text = [...segments.map((s) => s.text), interim].join(" ").trim();
  return { start, stop, listening, segments, interim, text, error };
}

export type SpeakEvents = {
  /** The voice actually started (audio is playing). Browsers can take about a second to load a voice first. */
  onStart?: () => void;
  /** Finished, interrupted by another speak(), or failed. Called exactly once. */
  onEnd?: () => void;
};

/** Reads English text aloud with the browser voice. Returns false when the browser has no speech synthesis. */
export function speak(text: string, events: SpeakEvents = {}, opts: { rate?: number; pitch?: number } = {}): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(watchdog);
    events.onEnd?.();
  };
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = opts.rate ?? 0.9;
  if (opts.pitch) u.pitch = opts.pitch;
  const voices = synth.getVoices();
  const voice = voices.find((v) => /^en[-_]US/i.test(v.lang)) ?? voices.find((v) => /^en/i.test(v.lang));
  if (voice) u.voice = voice;
  u.onstart = () => {
    clearTimeout(watchdog);
    events.onStart?.();
  };
  u.onend = end;
  u.onerror = end; // also fires with "interrupted" when another text is spoken
  // Some browsers never start when no voice is available: do not spin forever.
  const watchdog = setTimeout(end, 10_000);
  synth.cancel();
  synth.resume(); // Chrome can stay "paused" after the tab was in the background
  synth.speak(u);
  return true;
}
