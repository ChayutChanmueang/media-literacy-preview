"use client";

import { useId } from "react";
import { Star } from "lucide-react";
import Button3D from "./Button3D";
import GamePopupShell from "./GamePopupShell";

/**
 * Learning-game end score as a popup over the (frozen) game, like the fun games' GameResultPopup —
 * replaces the separate /lessons/[id]/score page (GameScoreCard). Same content as Figma 2065:7012 "Score2":
 * headline (H2) → sub line (Body) → 3 stars → "ต่อไป". Rendered from game/page.tsx after onFinish.
 */
interface LearningScorePopupProps {
  /** ดาวที่ได้ (0-3) */
  stars: number;
  onNext: () => void;
  title?: string;
  subtitle?: string;
  nextLabel?: string;
}

export default function LearningScorePopup({
  stars,
  onNext,
  title = "เก่งมาก",
  subtitle = "คุณทำสำเร็จ",
  nextLabel = "ต่อไป",
}: LearningScorePopupProps) {
  const titleId = useId();

  return (
    <GamePopupShell labelledBy={titleId} position="fixed">
      <div id={titleId} className="flex w-full flex-col items-center gp-gap-8 gp-pt-8 text-center">
        <p className="result-pop gp-type-h2 text-[#4B4B4B]">{title}</p>
        <p className="result-rise gp-type-body text-[#7F7F7F]">{subtitle}</p>
      </div>

      <div className="result-rise flex items-center gap-[12px] gp-py-16" role="img" aria-label={`ได้ ${stars} จาก 3 ดาว`}>
        {[1, 2, 3].map((n) => (
          <Star
            key={n}
            size={56}
            strokeWidth={1.5}
            fill={n <= stars ? "#F0AE03" : "#D9D9D9"}
            color={n <= stars ? "#C38D00" : "#D9D9D9"}
            aria-hidden="true"
          />
        ))}
      </div>

      <div className="result-actions flex w-full flex-col">
        <Button3D size="md" onClick={onNext}>
          {nextLabel}
        </Button3D>
      </div>
    </GamePopupShell>
  );
}
