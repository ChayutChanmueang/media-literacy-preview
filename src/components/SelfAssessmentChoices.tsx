"use client";

import {
  SELF_ASSESSMENT_CHOICES,
  SELF_ASSESSMENT_CONFIRM_MODE,
  SELF_ASSESSMENT_CONFIRM_MS,
  type SelfAssessmentChoice,
  type SelfAssessmentConfirmMode,
} from "@/lib/selfAssessmentPhase";

// Figma "Component 73" (3922:13762): pastel face on a 4px colour edge. `fill` covers the face of the chosen answer and
// is what the countdown bar is drawn with; for red it is lighter than the edge so the black label keeps its contrast.
// 4 and 2 (research_v2's 5-point scale, US-CF-69) take edge/pale/dark from the ?code=research scale (ScaleQuestions).
const COLORS: Record<number, { edge: string; pale: string; fill: string; dark: string }> = {
  5: { edge: "#84CE2F", pale: "#DCEEE3", fill: "#A9DD6C", dark: "#54841D" },
  4: { edge: "#B5D930", pale: "#E9F2E5", fill: "#CDE775", dark: "#71871F" },
  3: { edge: "#F4C741", pale: "#FBF3D9", fill: "#F7D46B", dark: "#866D22" },
  2: { edge: "#F4912E", pale: "#FBEBD9", fill: "#F8B672", dark: "#86521D" },
  1: { edge: "#C81F2A", pale: "#FBE3DE", fill: "#F2A29B", dark: "#7D141B" },
};

interface SelfAssessmentChoicesProps {
  labelledBy: string;
  /** The saved answer, shown when going back to a question */
  saved?: number;
  /** The tapped answer that is not confirmed yet */
  pending: number | null;
  disabled?: boolean;
  onSelect: (value: number) => void;
  onConfirm: () => void;
  confirmMode?: SelfAssessmentConfirmMode;
  /** In on-screen order; defaults to ใช่ / ไม่ใช่ / ไม่แน่ใจ (elderly_research_v1) */
  choices?: readonly SelfAssessmentChoice[];
}

/** The answer buttons of one self-assessment question (US-CF-54, US-CF-69). The page owns the countdown timer. */
export default function SelfAssessmentChoices({
  labelledBy,
  saved,
  pending,
  disabled = false,
  onSelect,
  onConfirm,
  confirmMode = SELF_ASSESSMENT_CONFIRM_MODE,
  choices = SELF_ASSESSMENT_CHOICES,
}: SelfAssessmentChoicesProps) {
  const selected = pending ?? saved;

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex w-full flex-col gap-[20px]">
      {choices.map(({ value, label }) => {
        const color = COLORS[value];
        const isSelected = selected === value;
        const isPending = pending === value;
        const counting = isPending && confirmMode === "cooldown";
        return (
          <div
            key={value}
            className="relative mb-[4px] w-full overflow-clip rounded-[8px]"
            style={{
              backgroundColor: isSelected && !counting ? color.fill : color.pale,
              boxShadow: `0 4px 0 ${isSelected ? color.dark : color.edge}`,
            }}
          >
            {counting && (
              <span
                aria-hidden="true"
                data-testid="choice-countdown"
                className="pointer-events-none absolute inset-y-0 left-0"
                style={{
                  backgroundColor: color.fill,
                  animation: `autoAdvanceProgress ${SELF_ASSESSMENT_CONFIRM_MS}ms linear forwards`,
                }}
              />
            )}
            <button
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onSelect(value)}
              className="relative flex min-h-[60px] w-full cursor-pointer items-center gap-[min(40px,10vw)] px-[min(40px,8vw)] py-[10px] text-left text-button text-black active:bg-black/5"
            >
              <span
                aria-hidden="true"
                className="flex size-[40px] shrink-0 items-center justify-center rounded-[4px] border-2 border-solid border-black bg-white/40"
              >
                {isSelected && (
                  <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                    <path d="M5 14.5L11.5 21L23 7.5" stroke="black" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              {label}
            </button>
            {isPending && confirmMode === "button" && (
              <div className="px-[12px] pb-[12px]">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onConfirm}
                  className="min-h-[52px] w-full cursor-pointer rounded-[8px] bg-[#0078A8] px-[12px] text-button text-white active:opacity-80"
                >
                  ยืนยันคำตอบ
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
