"use client";

import { useEffect } from "react";
import { startThaiWordJoiner } from "@/lib/thaiWordJoin";

/**
 * Mounted once in the root layout: keeps Thai compound words (ผู้อื่น, ตัวเอง, ส่งต่อ…) from being split
 * across two lines on every page. See src/lib/thaiWordJoin.ts.
 *
 * Starts after hydration (useEffect) so React compares server HTML with untouched text.
 * Off under browser automation (Playwright): e2e specs match plain Thai text, which the
 * invisible word joiners would break.
 */
export default function ThaiWordJoiner() {
  useEffect(() => {
    if (navigator.webdriver) return;
    return startThaiWordJoiner(document.body);
  }, []);
  return null;
}
