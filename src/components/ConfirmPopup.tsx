"use client";

import { useId, type ReactNode } from "react";

// Yes/no question popup from Figma "เลือกเก็บคะแนนหรือไม่1" (Scammer Game Prototype, node 3157:15321) — first built
// for SaveScorePopup, also used by the section card's "ต่อไป". No close button / backdrop dismiss on purpose: the
// player has to pick one of the two.

// Built like GameAnswerButton: the darker base is its own layer at the bottom and the face sits above it.
// Pressed, the face slides down over the base in 90ms and the base hides once fully covered; on release it
// comes back at once. "ไม่" (Component 30): white face with a grey edge, 2px lift · "ใช่" (Component 29):
// blue face, 4px lift — heights as in Figma (64px button, 62 / 60px face).
function PopupButton({
  lift,
  base,
  face,
  onClick,
  children,
}: {
  lift: 2 | 4;
  base: string;
  face: string;
  onClick: () => void;
  children: ReactNode;
}) {
  const pressed = lift === 2 ? "group-active:translate-y-[2px]" : "group-active:translate-y-[4px]";
  return (
    <button type="button" onClick={onClick} className="group relative block h-[64px] min-w-0 flex-1 cursor-pointer rounded-[20px] bg-transparent p-0">
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 rounded-[20px] transition-opacity duration-0 group-active:opacity-0 group-active:delay-[90ms] ${base}`}
        style={{ top: lift }}
      />
      <span
        className={`absolute inset-x-0 top-0 flex items-center justify-center rounded-[20px] text-button transition-transform duration-[90ms] ease-out ${pressed} ${face}`}
        style={{ height: 64 - lift }}
      >
        {children}
      </span>
    </button>
  );
}

// dim=false: clear backdrop (still blocks taps) while another popup is open on top (G13's name entry) — only the
// topmost popup dims, so this card sits under that one dim layer; the colour fades so the hand-over doesn't flash
export default function ConfirmPopup({
  title,
  onYes,
  onNo,
  yesLabel = "ใช่",
  noLabel = "ไม่",
  dim = true,
}: {
  title: ReactNode;
  onYes: () => void;
  onNo: () => void;
  yesLabel?: ReactNode;
  noLabel?: ReactNode;
  dim?: boolean;
}) {
  const titleId = useId();
  return (
    <div className={`result-backdrop fixed inset-0 z-50 flex items-center justify-center px-4 transition-colors duration-300 ${dim ? "bg-black/40" : "bg-transparent"}`}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[352px] rounded-[24px] border-2 border-solid border-[#D9D9D9] bg-white px-[20px] pt-[42px] pb-[48px] shadow-[0px_2px_0px_0px_#D9D9D9]"
      >
        <h2 id={titleId} className="text-center text-button text-[#4B4B4B]">
          {title}
        </h2>
        <div className="mt-[14px] flex gap-[8px]">
          <PopupButton lift={2} base="bg-[#A5A5A5]" face="border-2 border-solid border-[#A5A5A5] bg-white text-[#7F7F7F]" onClick={onNo}>
            {noLabel}
          </PopupButton>
          <PopupButton lift={4} base="bg-[#0078A8]" face="bg-[#00A3E0] text-white" onClick={onYes}>
            {yesLabel}
          </PopupButton>
        </div>
      </div>
    </div>
  );
}
