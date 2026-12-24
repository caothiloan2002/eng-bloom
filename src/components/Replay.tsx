"use client";
import { useEffect, useRef, useState } from "react";

/** <audio> that also works for MediaRecorder files, which report an infinite duration until played once. */
export function Replay({ src, className = "w-full", play = false }: { src: string; className?: string; play?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const fixDuration = () => {
    const a = ref.current;
    if (!a) return;
    const begin = () => void (play && a.play().catch(() => {})); // refused by the browser: the student can still press play
    if (a.duration !== Infinity) return begin();
    a.currentTime = 1e101; // forces the browser to find the real end
    a.addEventListener("timeupdate", () => { a.currentTime = 0; begin(); }, { once: true });
  };
  return <audio ref={ref} src={src} controls preload="metadata" className={className} onLoadedMetadata={fixDuration} />;
}

/** The stored sound of a talk, loaded only when someone wants to hear it. */
export function SavedTalk({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  return open ? <Replay src={`/api/recordings/${id}`} play /> : <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>Listen</button>;
}

/** Live microphone level (FR-E1) so the student can see that the mic is picking up their voice. */
export function MicLevel({ stream }: { stream: MediaStream | null }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!stream) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, peak / 50)})`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [stream]);
  return (
    <div className="h-2 w-full bg-rule/40" role="img" aria-label="Microphone level">
      <div ref={bar} className="h-2 w-full origin-left bg-good" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}
