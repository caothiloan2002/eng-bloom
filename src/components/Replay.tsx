"use client";
import { useEffect, useRef } from "react";

/** <audio> that also works for MediaRecorder files, which report an infinite duration until played once. */
export function Replay({ src, className = "w-full" }: { src: string; className?: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const fixDuration = () => {
    const a = ref.current;
    if (!a || a.duration !== Infinity) return;
    a.currentTime = 1e101; // forces the browser to find the real end
    a.addEventListener("timeupdate", () => (a.currentTime = 0), { once: true });
  };
  return <audio ref={ref} src={src} controls preload="metadata" className={className} onLoadedMetadata={fixDuration} />;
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
      if (bar.current) bar.current.style.width = `${Math.min(100, (peak * 100) / 50)}%`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [stream]);
  return (
    <div className="h-2 w-full rounded bg-slate-100" role="img" aria-label="Microphone level">
      <div ref={bar} className="h-2 rounded bg-green-500 transition-[width] duration-75" style={{ width: 0 }} />
    </div>
  );
}
