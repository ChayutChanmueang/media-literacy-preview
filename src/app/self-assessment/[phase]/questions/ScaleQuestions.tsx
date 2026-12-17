"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { useParams, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { progressService } from "@/services/progressService";
import { loggingService } from "@/services/loggingService";
import { selfAssessmentService } from "@/services/selfAssessmentService";
import { useDevSkip } from "@/lib/devSkip";
import { useSelfAssessmentDoneGuard } from "@/lib/useSelfAssessmentDoneGuard";
import { selfAssessmentItemsFor, type SelfAssessmentPhase } from "@/lib/selfAssessmentPhase";
import Button3D from "@/components/Button3D";

// Figma: Component 73 / 74 in "Test without stroke" (2632:9374) — no white stroke on the face. Unselected = pastel face on a color edge;
// selected = solid color face on a darker edge; pressed = face drops 4px over the edge.
const SCALE = [
  { value: 1, label: ["ไม่เห็นด้วย", "อย่างยิ่ง"], color: "#C81F2A", pale: "#FBE3DE", dark: "#7D141B" },
  { value: 2, label: ["ไม่เห็นด้วย"], color: "#F4912E", pale: "#FBEBD9", dark: "#86521D" },
  { value: 3, label: ["ไม่แน่ใจ"], color: "#F4C741", pale: "#FBF3D9", dark: "#866D22" },
  { value: 4, label: ["เห็นด้วย"], color: "#B5D930", pale: "#E9F2E5", dark: "#71871F" },
  { value: 5, label: ["เห็นด้วย", "อย่างยิ่ง"], color: "#84CE2F", pale: "#DCEEE3", dark: "#54841D" },
];

const subscribeNoop = () => () => {};

// ?code=research: every question on one page with the 5-point scale, as in 0.32.5 (US-CF-61).
// Spacing is in px, not Tailwind rem steps: the app's root font-size is 20px, which would inflate rem spacing vs Figma.
export default function ScaleQuestions() {
  const router = useRouter();
  const { phase } = useParams<{ phase: SelfAssessmentPhase }>();
  const [draft] = useState(() => selfAssessmentService.loadDraft(phase));
  const [answers, setAnswers] = useState<Record<string, number>>(draft?.answers ?? {});
  // Fixed order, as listed in self-assessment-items-v2.json (sa2-01…sa2-13); post adds the program-feedback
  // items (sa2-14…sa2-17) at the end. item_order still records the order shown.
  const statements = selfAssessmentItemsFor(phase, "research");
  const [startedAt] = useState(() => draft?.startedAt ?? new Date().toISOString());
  // Set on the first submit: blocks a second tap (each submit() is a new submission) and pauses the done-guard.
  const [submitting, setSubmitting] = useState(false);
  const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const blocked = useSelfAssessmentDoneGuard(phase, submitting);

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

  // All statements are shown on one scrolling page; submit unlocks once every one is answered.
  const allAnswered = isClient && statements.every((s) => answers[s.id]);

  const handleSelect = (statementId: string, value: number) => {
    const next = { ...answers, [statementId]: value };
    setAnswers(next);
    selfAssessmentService.saveDraft(phase, next, startedAt);
    loggingService.logEvent("self_assessment_answer", { phase, statement_id: statementId, value });
  };

  const finish = (finalAnswers: Record<string, number>, isDevSkip = false) => {
    if (submitting) return;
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

  useDevSkip(() => {
    if (blocked) return;
    const filled = { ...answers };
    for (const s of statements) filled[s.id] ??= Math.ceil(Math.random() * 5);
    loggingService.logEvent("self_assessment_dev_skip", { phase });
    finish(filled, true);
  });

  if (blocked) return <div className="flex min-h-0 flex-1 flex-col bg-[#E8EAF3]" />;

  return (
    <div className={`flex min-h-0 flex-1 flex-col bg-[#E8EAF3] text-black`}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-[20px] px-[24px] pb-[4px] pt-[28px]">
          {isClient &&
            statements.map((statement) => {
              const selected = answers[statement.id];
              return (
                <div
                  key={statement.id}
                  role="radiogroup"
                  aria-labelledby={`${statement.id}-text`}
                  className="flex w-full flex-col items-center gap-[12px] overflow-clip rounded-[12px] border-2 border-solid border-[#D9D9D9] bg-white p-[20px] shadow-[0px_2px_0px_0px_#D9D9D9]"
                >
                  <p
                    id={`${statement.id}-text`}
                    className="w-full text-center text-body [word-break:break-word]"
                  >
                    {statement.text}
                  </p>

                  {/* Figma packs the five buttons edge to edge (5 × 60 = 300px); columns share the width so no gaps appear.
                      Text scales with the row (cqw) in Figma's ratio — 20px number / 12px label at 300px — never below those sizes. */}
                  <div className="@container flex min-h-[80px] w-full items-start" data-type-exempt="scale buttons sized to the row (cqw), from Figma">
                    {SCALE.map((opt) => {
                      const isSelected = selected === opt.value;
                      return (
                        <div key={opt.value} className="flex min-w-0 flex-1 basis-0 flex-col items-center gap-[8px]">
                          <button
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={`${opt.value} ${opt.label.join("")}`}
                            onClick={() => handleSelect(statement.id, opt.value)}
                            className="group relative w-full cursor-pointer pb-[4px]"
                          >
                            <span
                              className="absolute inset-x-0 bottom-0 top-[4px] rounded-[8px]"
                              style={{ backgroundColor: isSelected ? opt.dark : opt.color }}
                              aria-hidden="true"
                            />
                            <span
                              className="relative flex aspect-square w-full items-center justify-center rounded-[8px] text-[max(20px,6.667cqw)] font-semibold leading-[1.5] text-black group-active:translate-y-[4px]"
                              style={{ backgroundColor: isSelected ? opt.color : opt.pale }}
                            >
                              {opt.value}
                            </span>
                          </button>
                          <p className="w-full text-center text-[max(12px,4cqw)] font-semibold leading-[1.333]" aria-hidden="true">
                            {opt.label.map((line) => (
                              <span key={line} className="block">
                                {line}
                              </span>
                            ))}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
        <Button3D onClick={() => finish(answers)} disabled={!allAnswered || submitting}>
          ต่อไป
        </Button3D>
      </div>
    </div>
  );
}
