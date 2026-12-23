const PATHS = {
  mic: <><rect x="9" y="2.5" width="6" height="12" rx="3" /><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7" /></>,
  stop: <rect x="5" y="5" width="14" height="14" fill="currentColor" />,
  check: <path d="m4 12.5 5.5 5.5L20 6.5" />,
  up: <path d="M12 20V4M5 11l7-7 7 7" />,
  cross: <path d="M6 6l12 12M18 6 6 18" />,
  down: <path d="m6 9 6 6 6-6" />,
};
/** Line icons in the same hand as SpeakIcon. Decorative: the button text says what it does. */
export const Icon = ({ name, className = "" }: { name: keyof typeof PATHS; className?: string }) => (
  <svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
    {PATHS[name]}
  </svg>
);
