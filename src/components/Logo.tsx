/** The speaking rose: a Tudor rose with one petal as a speech bubble and a voice in its heart. Decorative: the name stands beside it. */
export const Logo = ({ className = "", gap }: { className?: string; /** Colour behind the logo, shown between the petals. */ gap: string }) => (
  <svg viewBox="3 3 58 58" aria-hidden="true" className={`shrink-0 ${className}`}>
    <path fill="#c8102e" d="M11.3 41.7C11.3 50 11 55.5 6 60.8C14 59.8 17 54.5 24.5 53.9ZM19.8 15.5a12.2 12.2 0 1 0 24.4 0a12.2 12.2 0 1 0-24.4 0ZM33.6 25.5a12.2 12.2 0 1 0 24.4 0a12.2 12.2 0 1 0-24.4 0ZM28.3 41.7a12.2 12.2 0 1 0 24.4 0a12.2 12.2 0 1 0-24.4 0ZM11.3 41.7a12.2 12.2 0 1 0 24.4 0a12.2 12.2 0 1 0-24.4 0ZM6 25.5a12.2 12.2 0 1 0 24.4 0a12.2 12.2 0 1 0-24.4 0Z" />
    <path stroke={gap} strokeWidth="1.8" d="M32 30L47.9 8.2M32 30L57.7 38.3M32 30L32 57M32 30L6.3 38.3M32 30L16.1 8.2" />
    <path fill="#f7f8f5" d="M30.9 23a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0ZM34 32.7a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0ZM25.8 38.6a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0ZM17.6 32.7a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0ZM20.7 23a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0Z" />
    <circle cx="32" cy="30" r="8.8" fill="#ffc72c" />
    <path stroke="#201d1f" strokeWidth="2.4" strokeLinecap="round" d="M28 28v4M32 25.5v9M36 27.5v5" />
  </svg>
);
