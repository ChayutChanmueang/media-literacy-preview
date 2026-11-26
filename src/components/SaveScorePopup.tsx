"use client";

import ConfirmPopup from "@/components/ConfirmPopup";

// Figma "เลือกเก็บคะแนนหรือไม่1" (Scammer Game Prototype, node 3157:15321) — asked when a fun game ends:
// save the score (→ name entry) or not (→ back to the game list, skipping the leaderboard). No close button / backdrop dismiss on
// purpose: the player has to pick one of the two. dim: see ConfirmPopup.
export default function SaveScorePopup({ onYes, onNo, dim = true }: { onYes: () => void; onNo: () => void; dim?: boolean }) {
  return <ConfirmPopup title="ต้องการเก็บคะแนนหรือไม่?" onYes={onYes} onNo={onNo} dim={dim} />;
}
