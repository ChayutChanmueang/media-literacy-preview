"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { progressService } from "@/services/progressService";
import { loggingService } from "@/services/loggingService";
import { selfAssessmentService } from "@/services/selfAssessmentService";
import { useDevSkip } from "@/lib/devSkip";
import { useSelfAssessmentDoneGuard } from "@/lib/useSelfAssessmentDoneGuard";
import {
  SELF_ASSESSMENT_CONFIRM_MODE,
  SELF_ASSESSMENT_CONFIRM_MS,
  selfAssessmentChoicesFor,
  selfAssessmentItemsFor,
  type SelfAssessmentPhase,
} from "@/lib/selfAssessmentPhase";
import { RESEARCH_V2, type ResearchTrack } from "@/lib/researchTrack";
import SelfAssessmentChoices from "@/components/SelfAssessmentChoices";

// The choices of every question sit in the same place, so a tap meant for the previous question (made just as the
// page moved on) would answer this one. Taps this soon after a move are ignored.
const IGNORE_TAPS_MS = 400;

// Figma "Frame 345": the arrow in a circle
const ArrowIcon = ({ back = false }: { back?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${back ? "rotate-180" : ""}`}>
    <path
      d="M0 8C0 9.58225 0.469192 11.129 1.34824 12.4446C2.22729 13.7602 3.47672 14.7855 4.93853 15.391C6.40034 15.9965 8.00887 16.155 9.56072 15.8463C11.1126 15.5376 12.538 14.7757 13.6569 13.6569C14.7757 12.538 15.5376 11.1126 15.8463 9.56072C16.155 8.00887 15.9965 6.40034 15.391 4.93853C14.7855 3.47672 13.7602 2.22729 12.4446 1.34824C11.129 0.469192 9.58225 0 8 0C5.87827 0 3.84344 0.842854 2.34315 2.34315C0.842854 3.84344 0 5.87827 0 8ZM3.42857 7.42857H10.3714L7.18286 4.22457L8 3.42857L12.5714 8L8 12.5714L7.18286 11.756L10.3714 8.57143H3.42857V7.42857Z"
      fill="currentColor"
    />
  </svg>
);

// #5C5C5C instead of Figma's #A5A5A5: at least 4.5:1 on the page background
const NAV_CLASS =
  "flex min-h-[48px] min-w-[48px] cursor-pointer items-center gap-[4px] whitespace-nowrap text-caption text-[#5C5C5C] active:opacity-60";

// elderly_research_v1 and research_v2: one question per page, Figma "Test without stroke" (3922:13941), US-CF-54, US-CF-69.
// The questions and choices are the track's own (selfAssessmentPhase.ts): elderly 3 choices, research_v2 research's 5-point scale.
// Spacing is in px, not Tailwind rem steps: the app's root font-size is 20px, which would inflate rem spacing vs Figma.
export default function OneByOneQuestions({ track }: { track: ResearchTrack | null }) {
  const router = useRouter();
  const { phase } = useParams<{ phase: SelfAssessmentPhase }>();
  const [draft] = useState(() => selfAssessmentService.loadDraft(phase));
  const [answers, setAnswers] = useState<Record<string, number>>(draft?.answers ?? {});
  // Fixed order, as listed in the track's items file (elderly sa4-01…sa4-09, research_v2 sa2-01…sa2-13); post adds the
  // program-feedback items at the end. item_order still records the order shown.
  const statements = selfAssessmentItemsFor(phase, track);
  const choices = selfAssessmentChoicesFor(track);
  const lastIndex = statements.length - 1;
  const firstUnanswered = statements.findIndex((s) => !answers[s.id]);
  /** The furthest question reached: the first one without an answer */
  const furthest = firstUnanswered === -1 ? lastIndex : firstUnanswered;
  const [index, setIndex] = useState(furthest);
  /** The tapped choice of the current question, not saved until it is confirmed */
  const [pending, setPending] = useState<number | null>(null);
  const [startedAt] = useState(() => draft?.startedAt ?? new Date().toISOString());
  // Set on the first submit: blocks a second one (each submit() is a new submission) and pauses the done-guard.
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const movedAtRef = useRef(0);
  const blocked = useSelfAssessmentDoneGuard(phase, submitting);

  const statement = statements[index];
  // research_v2's 5 choices make the card taller than elderly's 3: a smaller gap above and below "ข้อที่ x จาก y"
  // keeps the last choice (ไม่เห็นด้วยอย่างยิ่ง) on screen without scrolling.
  const counterGap = track === RESEARCH_V2 ? "pt-[8px]" : "pt-[28px]";
  // Same reason: a smaller gap between the question and its choices.
  const questionGap = track === RESEARCH_V2 ? "gap-[12px]" : "gap-[24px]";
  // The 48px back/forward buttons would make the counter row taller than its text, so the gaps would grow whenever
  // they show. A negative margin makes them take only the text's line height; the 48px tap area stays.
  const navClass =
    track === RESEARCH_V2 ? `${NAV_CLASS} my-[calc((var(--text-caption--line-height)_-_48px)_/_2)]` : NAV_CLASS;

  useEffect(() => {
    loggingService.logEvent("self_assessment_page_view", { phase });
    // Fetch the next page in full now, so submitting still moves on if the signal drops before the tap
    // (the answers wait in selfAssessmentService's queue; US-DATA-03 acceptance criterion 2).
    router.prefetch(`/self-assessment/${phase}/complete`, { kind: PrefetchKind.FULL });
  }, [phase, router]);

  useEffect(() => {
    if (!draft) return;
    loggingService.logEvent("self_assessment_draft_restored", { phase, answered: Object.keys(draft.answers).length });
  }, [draft, phase]);

  const finish = (finalAnswers: Record<string, number>, isDevSkip = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    const progress = progressService.getProgress();
    progressService.saveProgress({
      ...progress,
      selfAssessment: { ...progress.selfAssessment, [phase]: finalAnswers },
    });
    // Queued on the device first and sent in the background — never awaited, so there is no waiting screen.
    const itemOrder = statements.map((s) => s.id);
    const submission = selfAssessmentService.submit({ phase, answers: finalAnswers, itemOrder, startedAt, isDevSkip });
    loggingService.logEvent("self_assessment_submitted", {
      phase,
      answers: finalAnswers,
      order: itemOrder,
      submission_uuid: submission.submission_uuid,
      is_dev_skip: isDevSkip,
    });
    router.push(`/self-assessment/${phase}/complete`);
  };

  /** Shows another question; a choice still waiting for confirmation is dropped. */
  const goTo = (nextIndex: number) => {
    movedAtRef.current = Date.now();
    setPending(null);
    setIndex(nextIndex);
  };

  const handleSelect = (value: number) => {
    // Tapping the waiting choice again keeps its countdown running (a double tap must not restart it).
    if (submitting || value === pending || Date.now() - movedAtRef.current < IGNORE_TAPS_MS) return;
    setPending(value);
  };

  /** Saves the waiting choice, then shows the next question, or submits after the last one. */
  const confirm = () => {
    if (pending === null || submittedRef.current) return;
    const next = { ...answers, [statement.id]: pending };
    setAnswers(next);
    selfAssessmentService.saveDraft(phase, next, startedAt);
    loggingService.logEvent("self_assessment_answer", { phase, statement_id: statement.id, value: pending });
    if (index === lastIndex) finish(next);
    else goTo(index + 1);
  };

  const confirmRef = useRef(confirm);
  useEffect(() => {
    confirmRef.current = confirm;
  });

  // The countdown: restarts when the waiting choice changes, stops when it is dropped (back) or the page closes.
  useEffect(() => {
    if (pending === null || submitting || SELF_ASSESSMENT_CONFIRM_MODE !== "cooldown") return;
    const timer = setTimeout(() => confirmRef.current(), SELF_ASSESSMENT_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [pending, submitting]);

  useDevSkip(() => {
    if (blocked) return;
    const filled = { ...answers };
    for (const s of statements) {
      filled[s.id] ??= choices[Math.floor(Math.random() * choices.length)].value;
    }
    loggingService.logEvent("self_assessment_dev_skip", { phase });
    finish(filled, true);
  });

  if (blocked) return <div className="flex min-h-0 flex-1 flex-col bg-[#E8EAF3]" />;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#E8EAF3] text-black">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={`grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-x-[8px] px-[min(24px,5vw)] ${counterGap}`}>
          <div className="flex justify-start">
            {index > 0 && (
              <button type="button" disabled={submitting} onClick={() => goTo(index - 1)} className={navClass}>
                <ArrowIcon back />
                ย้อนกลับ
              </button>
            )}
          </div>
          <p aria-live="polite" className="text-center text-caption">
            {/* The key remounts the number, so its bounce plays once per question */}
            ข้อที่{" "}
            <span key={index} className="question-number-bounce">
              {index + 1}
            </span>{" "}
            จาก {statements.length}
          </p>
          <div className="flex justify-end">
            {/* Only on a question reached by going back; a changed answer still counting down is saved, not lost. */}
            {index < furthest && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => (pending === null ? goTo(index + 1) : confirm())}
                className={`${navClass} justify-end`}
              >
                ไปต่อ
                <ArrowIcon />
              </button>
            )}
          </div>
        </div>

        <div className={`px-[min(24px,5vw)] pb-action-bar ${counterGap}`}>
          <div
            key={statement.id}
            className={`flex w-full flex-col items-center ${questionGap} rounded-[12px] border-2 border-solid border-[#D9D9D9] bg-white p-[min(24px,5vw)] shadow-[0px_2px_0px_0px_#D9D9D9]`}
          >
            <p id={`${statement.id}-text`} className="w-full text-center text-body [word-break:break-word]">
              {statement.text}
            </p>
            <SelfAssessmentChoices
              labelledBy={`${statement.id}-text`}
              saved={answers[statement.id]}
              pending={pending}
              disabled={submitting}
              onSelect={handleSelect}
              onConfirm={confirm}
              choices={choices}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
