"use client";

import React, { useEffect, useState } from "react";
import { SkipForward } from "lucide-react";

/** Same wait as the video page's header "ข้าม" button (US-CF-49): 5.59 s before it shows */
export const SKIP_BUTTON_DELAY_MS = 5590;

/**
 * "ข้าม" button of a fun game opened from Story Mode (G13 in "รู้ทันสื่อ รู้ทันเอไอ", G17 in
 * "รู้ทันภัยหลอกลวงออนไลน์") — goes in the middle of GameStageHeader, where the dev skip button sits.
 * Looks like the video skip button in AppLayout's header (white pill, grey text, icon after the label),
 * with fixed light colours because the game header card is always white (also in dark mode).
 *
 * Shows SKIP_BUTTON_DELAY_MS after `clockStart` (epoch ms; defaults to when this button mounts) — pass it
 * when the header unmounts between stages (G17's level-clear screen) so the wait doesn't start over.
 * Until then the slot is kept but invisible (visibility: hidden — not focusable, not read out), so the
 * header doesn't shift when the button appears.
 */
export default function GameSkipButton({ onSkip, clockStart }: { onSkip: () => void; clockStart?: number }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const start = clockStart ?? Date.now();
    const wait = Math.max(0, start + SKIP_BUTTON_DELAY_MS - Date.now());
    const timer = window.setTimeout(() => setVisible(true), wait);
    return () => window.clearTimeout(timer);
  }, [clockStart]);

  return (
    <button
      type="button"
      onClick={onSkip}
      aria-label="ข้ามเกมนี้"
      data-testid="game-skip-button"
      className={`flex min-h-[48px] items-center gap-1.5 self-center rounded-full border border-[#e2e8f0] bg-white px-3.5 gp-type-button text-[#475569] hover:bg-[#f8fafc] active:bg-[#f8fafc] cursor-pointer ${
        visible ? "visible" : "invisible"
      }`}
    >
      <span>ข้าม</span>
      <SkipForward size={18} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
