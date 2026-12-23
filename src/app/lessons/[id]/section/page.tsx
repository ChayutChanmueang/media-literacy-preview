"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams, useRouter } from "next/navigation";
import { loggingService } from "@/services/loggingService";
import { progressService } from "@/services/progressService";
import ClipTitleCard from "@/components/ClipTitleCard";
import Button3D from "@/components/Button3D";
import ConfirmPopup from "@/components/ConfirmPopup";
import { SECTION_CARDS, flowStepPath, isStepTrack, nextFlowStep, sectionCooldownMs } from "@/lib/flow";
import { useDevSkip } from "@/lib/devSkip";
import { ELDERLY_RESEARCH } from "@/lib/researchTrack";
import { clearSectionWait, sectionWaitRemainingMs } from "@/lib/sectionWait";

// การ์ดหัวข้อ (RESEARCH_FLOW_STEPS / ELDERLY_FLOW_STEPS ใน src/lib/flow.ts) — บอกผู้เล่นว่าเข้าหัวข้อใหม่แล้ว
// และเว้นจังหวะให้ดูคลิป/เนื้อหาบนจอใหญ่ร่วมกัน (เล่นเป็นกลุ่มในวงประชุม จึงไม่มีคลิปในเครื่อง)
// เลย์เอาต์เดียวกับหน้าชื่อคลิป (intro) ของหน้าคลิป แต่ไม่มี auto-advance — รอผู้เล่นกด "ต่อไป" เอง
// แล้วถามยืนยันอีกครั้ง (popup) ก่อนเข้าเกม กันกดเลยไปก่อนเนื้อหาบนจอใหญ่จบ — สาย elderly_research_v1 ไม่มี popup (US-CF-57)
// PLACEHOLDER: ข้อความ/หน้าตายังไม่ใช่ฉบับจริง

const noSubscribe = () => () => {};

/** ปุ่ม "ต่อไป" ของสาย elderly_research_v1: เวลารอนับต่อจากครั้งแรกที่เห็นการ์ด (US-CF-66) — mount ฝั่ง client เท่านั้น */
function ResumableContinueButton({ sectionId, totalMs, onClick }: { sectionId: string; totalMs: number; onClick: () => void }) {
  const [waitMs] = useState(() =>
    sectionWaitRemainingMs(progressService.getOrCreateSession()?.sessionId ?? "", sectionId, totalMs),
  );
  return (
    <Button3D onClick={onClick} cooldownMs={waitMs}>
      ต่อไป
    </Button3D>
  );
}

export default function SectionCardPage() {
  const params = useParams();
  const router = useRouter();
  const sectionId = params.id as string;
  const card = SECTION_CARDS[sectionId];
  const [confirmOpen, setConfirmOpen] = useState(false);
  // undefined = กำลัง render ฝั่ง server ซึ่งยังไม่รู้สาย
  const track = useSyncExternalStore(noSubscribe, () => progressService.getResearchTrack(), () => undefined);
  const elderly = track === ELDERLY_RESEARCH;
  const cooldownMs = sectionCooldownMs(sectionId, track ?? null);

  useEffect(() => {
    const session = progressService.getOrCreateSession();
    if (!session?.consentGiven || !session.ageGroup) {
      router.replace("/consent");
      return;
    }
    loggingService.logEvent("section_card_view", { section_id: sectionId });
  }, [router, sectionId]);

  const handleNext = () => {
    loggingService.logEvent("section_card_continue", { section_id: sectionId });
    clearSectionWait(progressService.getOrCreateSession()?.sessionId ?? "", sectionId);
    const progress = progressService.getProgress();
    const next = isStepTrack(progress?.flowTrack) ? nextFlowStep(progress.flowTrack, "section", sectionId) : null;
    if (!next) {
      // ไม่ได้อยู่ในสายที่มีการ์ดนี้ (เช่น เปิด URL ตรง) → กลับหน้าหลักบทเรียน ให้ /lessons พาไปต่อเอง
      router.push("/lessons");
      return;
    }
    progressService.saveProgress({ ...progress, currentStep: next.kind, currentLessonId: next.id });
    router.push(flowStepPath(next));
  };

  const handleContinue = () => {
    if (progressService.getResearchTrack() === ELDERLY_RESEARCH) return handleNext();
    loggingService.logEvent("section_card_confirm_open", { section_id: sectionId });
    setConfirmOpen(true);
  };

  const handleCancelConfirm = () => {
    loggingService.logEvent("section_card_confirm_cancel", { section_id: sectionId });
    setConfirmOpen(false);
  };

  // dev skip ข้ามทั้ง cooldown และ popup
  useDevSkip(handleNext);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full flex-col items-center justify-center gap-[48px] px-[24px] py-[28px]">
          {(card?.showWaitLabel || (elderly && card?.elderlyShowWaitLabel)) && <p className="text-center text-display text-[#DC2626]">หยุดรอ</p>}
          <ClipTitleCard topLine="เข้าสู่หัวข้อ" clipName={card?.title ?? sectionId} />
          <p className="px-[12px] text-center text-body-lg text-[#4B4B4B]">
            รับชมเนื้อหาบนจอใหญ่ร่วมกัน
            <br />
            แล้วกด &quot;ต่อไป&quot; เมื่อพร้อม
          </p>
        </div>
      </div>

      <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
        {/* กดไม่ได้ช่วงแรก (มีแถบโหลดวิ่งในปุ่ม) กันกดข้ามการ์ดก่อนผู้นำกิจกรรมเริ่มเนื้อหาบนจอใหญ่ — เวลาต่างกันตามหัวข้อและสาย */}
        {elderly && cooldownMs ? (
          <ResumableContinueButton key={sectionId} sectionId={sectionId} totalMs={cooldownMs} onClick={handleContinue} />
        ) : (
          <Button3D key={track === undefined ? "server" : "client"} onClick={handleContinue} cooldownMs={cooldownMs}>
            ต่อไป
          </Button3D>
        )}
      </div>

      {confirmOpen && (
        <ConfirmPopup title="ต้องการไปเล่นเกมต่อเลยหรือไม่?" onYes={handleNext} onNo={handleCancelConfirm} />
      )}
    </div>
  );
}
