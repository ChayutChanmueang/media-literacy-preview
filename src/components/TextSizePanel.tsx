"use client";

import { useSyncExternalStore } from "react";
import { AArrowDown, AArrowUp, RotateCcw } from "lucide-react";
import {
  DEFAULT_TEXT_SIZE,
  getMeasuredTextZoom,
  getTextSize,
  setTextSize,
  subscribeTextSize,
  TEXT_SIZES,
} from "@/lib/textFit";
import { loggingService } from "@/services/loggingService";

// Same rows as the other ☰ menu items (AppLayout)
const ROW =
  "flex items-center gap-3 min-h-14 px-4 rounded-xl text-button text-[var(--text-primary)] hover:bg-[var(--bg-app)] cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";
const ICON = "shrink-0 text-[var(--text-secondary)]";

/** "ขนาดตัวอักษร" section of the ☰ drawer (elderly_research_v1, research_v2): smaller, larger, and back to normal. */
export default function TextSizePanel() {
  const size = useSyncExternalStore(subscribeTextSize, getTextSize, () => DEFAULT_TEXT_SIZE);
  const index = TEXT_SIZES.findIndex((s) => s === size);

  const change = (next: number) => {
    setTextSize(next);
    // text_zoom = the phone's own setting, which is already cancelled out
    loggingService.logEvent("text_size_change", { from: size, to: next, text_zoom: getMeasuredTextZoom() });
  };

  return (
    <section aria-label="ขนาดตัวอักษร" className="flex flex-col gap-1 border-t border-[var(--border)] p-2">
      <h2 className="px-4 pt-1 text-small text-[var(--text-secondary)]">
        ขนาดตัวอักษร <span role="status">{size}%</span>
      </h2>
      <button type="button" className={ROW} disabled={index >= TEXT_SIZES.length - 1} onClick={() => change(TEXT_SIZES[index + 1])}>
        <AArrowUp size={24} className={ICON} aria-hidden="true" />
        <span>ใหญ่ขึ้น</span>
      </button>
      <button type="button" className={ROW} disabled={index <= 0} onClick={() => change(TEXT_SIZES[index - 1])}>
        <AArrowDown size={24} className={ICON} aria-hidden="true" />
        <span>เล็กลง</span>
      </button>
      <button type="button" className={ROW} disabled={size === DEFAULT_TEXT_SIZE} onClick={() => change(DEFAULT_TEXT_SIZE)}>
        <RotateCcw size={24} className={ICON} aria-hidden="true" />
        <span>ขนาดปกติ</span>
      </button>
    </section>
  );
}
