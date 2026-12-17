"use client";

import { useEffect, useState } from "react";

const GUARD_MS = 1000;

/**
 * For games that open straight on the first item (skipIntro, elderly_research_v1): swallows taps for the first second.
 * The button that led here ("ต่อไป") sits where the answer buttons are, so a second tap on it — common when the
 * page takes a moment to change — would answer the first item.
 */
export default function OpeningTapGuard() {
  const [active, setActive] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setActive(false), GUARD_MS);
    return () => clearTimeout(timer);
  }, []);

  // under the floating ☰ and dev skip buttons (z-40)
  return active ? <div aria-hidden="true" data-testid="opening-tap-guard" className="fixed inset-0 z-30" /> : null;
}
