import type { Step } from "@/lib/steps";
import { Icon } from "./Icon";

// An equilateral Gothic arch: each side is an arc struck from the opposite springing point.
const ARCH = "M6 150V84A88 88 0 0 1 50 7.8A88 88 0 0 1 94 84V150Z";
const GLASS = [
  ["#1f4e8c", "#3f7cc4", "#c8102e", "#ffc72c"],
  ["#c8102e", "#e4572e", "#ffc72c", "#1f4e8c"],
  ["#0b6e4f", "#2f9e78", "#ffc72c", "#1f4e8c"],
  ["#ffc72c", "#f08a24", "#c8102e", "#0b6e4f"],
  ["#5a2a6e", "#1f4e8c", "#c8102e", "#ffc72c"],
];
// Diamond quarries in rows, leaded together.
const QUARRIES = Array.from({ length: 9 }, (_, r) => Array.from({ length: 6 }, (_, c) => ({ r, x: c * 22 - (r % 2 ? 11 : 0), y: r * 18 + 2, k: (c * 5 + r * 3) % 7 }))).flat();
const shade = (k: number) => [0, 1, 0, 2, 1, 0, 3][k];

/** The lesson as a stained-glass window. Each light is a link to a step, and glows once that step is done. */
export function LessonWindow({ steps, current, href }: { steps: Step[]; current?: string; href: (s: Step) => string }) {
  return (
    <nav aria-label="Lesson steps">
      <ol className="flex gap-1 sm:gap-3">
        {steps.map((s, i) => {
          const on = s.id === current;
          return (
            <li key={s.id} className="min-w-0 max-w-28 flex-1">
              <a href={href(s)} aria-current={on ? "step" : undefined} className="pane group block pb-1 text-center">
                <svg viewBox="0 0 100 156" className="block w-full" aria-hidden="true">
                  <defs><clipPath id={`arch-${s.id}`}><path d={ARCH} /></clipPath></defs>
                  <path d={ARCH} fill="#2d2a2e" />
                  <g clipPath={`url(#arch-${s.id})`}>
                    <g className="glass" opacity={s.done ? 1 : 0.16}>
                      {QUARRIES.map((q, n) => <path key={n} d={`M${q.x + 11} ${q.y - 18}l11 18l-11 18l-11-18Z`} fill={GLASS[i % GLASS.length][shade(q.k)]} />)}
                      <circle cx="50" cy="62" r="19" fill={GLASS[i % GLASS.length][1]} />
                      <path d="M50 46a8 8 0 0 1 8 8a8 8 0 0 1 0 16a8 8 0 0 1-16 0a8 8 0 0 1 0-16a8 8 0 0 1 8-8Z" fill={GLASS[i % GLASS.length][3]} />
                    </g>
                    <g fill="none" stroke="#151315" strokeWidth="2">
                      {QUARRIES.map((q, n) => <path key={n} d={`M${q.x + 11} ${q.y - 18}l11 18l-11 18l-11-18Z`} />)}
                      <circle cx="50" cy="62" r="19" strokeWidth="3.5" />
                    </g>
                  </g>
                  <path d={ARCH} fill="none" stroke={on ? "#6b665f" : "#b9b7ae"} strokeWidth="6" />
                  {on && <path d={ARCH} fill="none" stroke="#ffc72c" strokeWidth="5" strokeLinecap="round" strokeDasharray="0 11.4" />}
                </svg>
                <span className={`mt-1 inline-flex max-w-full items-center gap-1 text-[13px] leading-tight sm:text-[15px] ${on ? "font-bold text-bulb" : "text-paper group-hover:underline"}`}>
                  {s.done && <Icon name="check" className="max-sm:hidden" />}
                  {s.label}
                </span>
                <span className="sr-only">{s.done ? ", done" : ", not finished"}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
