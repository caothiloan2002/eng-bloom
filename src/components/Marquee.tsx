/** Theatre sign with running bulbs, for results only. */
export function Marquee({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`marquee ${className}`}>
      <svg aria-hidden="true"><rect x="9" y="9" style={{ width: "calc(100% - 18px)", height: "calc(100% - 18px)" }} /></svg>
      {children}
    </div>
  );
}
