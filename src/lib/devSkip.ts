import { useEffect, useRef, useSyncExternalStore } from "react";

// Compile-time guard (same as G13's dev timer skip): production builds drop the header button and handlers,
// unless NEXT_PUBLIC_ENABLE_DEV_HUB=true was set at build time (same flag that unlocks /dev/games, see devHub.ts).
export const DEV_SKIP_ENABLED =
  process.env.NODE_ENV === "development" ||
  process.env.NEXT_PUBLIC_ENABLE_DEV_HUB === "true";

/** `direct`: go straight to the next step, without in-between popups (the research staff skip asks for this). */
export type SkipOptions = { direct?: boolean };
type SkipHandler = (options?: SkipOptions) => void;

let current: SkipHandler | null = null;
const listeners = new Set<() => void>();

const setHandler = (handler: SkipHandler | null) => {
  current = handler;
  listeners.forEach((notify) => notify());
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

/** Register what "skip" does on this page (usually: go to the next step) — the dev header button and the research staff skip. */
export function useDevSkip(handler: SkipHandler) {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  // Registered in every build: the dev header button is still gated by DEV_SKIP_ENABLED, but the research-mode
  // staff "ข้ามขั้นตอนนี้" in the ☰ drawer (AppLayout) runs the same handler in production too.
  useEffect(() => {
    const run: SkipHandler = (options) => handlerRef.current(options);
    setHandler(run);
    return () => {
      if (current === run) setHandler(null);
    };
  }, []);
}

/** The active page's skip handler, or null when the page registered none. */
export function useDevSkipHandler() {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
