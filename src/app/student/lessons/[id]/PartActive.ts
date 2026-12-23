import { createContext, useContext, useEffect, useRef } from "react";

/** False while the student is on another part of the lesson. Parts stay mounted, so nothing in progress is lost. */
export const PartActive = createContext(true);

/** Runs `stop` when the student leaves this part, so no mic or voice keeps going out of sight. */
export function useStopWhenLeft(stop: () => unknown) {
  const active = useContext(PartActive);
  const latest = useRef(stop);
  useEffect(() => {
    latest.current = stop;
  });
  useEffect(() => {
    if (!active) latest.current();
  }, [active]);
}
