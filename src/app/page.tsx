"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { progressService } from "@/services/progressService";
import { useIsClient } from "@/lib/useIsClient";
import { loggingService } from "@/services/loggingService";
import { FLOW_SEQUENCE, firstIncompleteFlowLesson } from "@/lib/flow";
import Button3D from "@/components/Button3D";
import pkg from "../../package.json";

// Figma node 2065:7228 "รู้ทันสื่อ"
export default function LandingPage() {
  const router = useRouter();
  const loading = !useIsClient();

  useEffect(() => {
    // Create the anonymous session on first visit, then log page entry
    progressService.getOrCreateSession();
    loggingService.logEvent("landing_page_view");
  }, []);

  const handleNext = () => {
    const session = progressService.getOrCreateSession();
    if (!session?.consentGiven || !session?.ageGroup) {
      router.push("/consent");
      return;
    }
    // โหมดวิจัย: /lessons พาเข้าสายโหมดวิจัยและ resume ให้เอง (สายนั้นไม่มีคลิป — ห้าม resume เข้าหน้าคลิปแบบด้านล่าง)
    if (progressService.getAppMode() === "research") {
      router.push("/lessons");
      return;
    }
    // US-CF-33: ถ้าเล่น flow ค้างกลางคัน (ผ่านบางบทแต่ยังไม่ครบ) → resume เข้าบทที่ค้างเลย
    // ข้าม Start Menu (ที่โชว์คลิปแรก "ใคร ๆ ก็ทำสื่อได้" เสมอ) ซึ่งทำให้เห็นหน้าชื่อคลิปซ้ำ/งง
    const progress = progressService.getProgress();
    const stars = progress?.stars || {};
    const doneCount = FLOW_SEQUENCE.filter((id) => stars[id] !== undefined).length;
    if (doneCount > 0 && doneCount < FLOW_SEQUENCE.length) {
      const targetLesson = firstIncompleteFlowLesson(stars);
      progressService.saveProgress({
        ...progress,
        currentStep: "video",
        currentLessonId: targetLesson,
        learningMode: "flow",
        flowTrack: undefined,
      });
      loggingService.logEvent("resume_flow", { lesson_id: targetLesson });
      router.push(`/lessons/${targetLesson}/video`);
    } else {
      // fresh (ยังไม่เริ่ม) หรือ เล่นครบแล้ว → Start Menu ตามเดิม
      router.push("/lessons");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[var(--primary)] rounded-full animate-spin"></div>
        <span className="text-body text-[var(--text-secondary)]">กำลังโหลด...</span>
      </div>
    );
  }

  return (
    <div className={`relative flex min-h-0 flex-1 flex-col bg-white text-[#4B4B4B]`}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full flex-col items-center justify-center gap-[20px] px-[24px] py-[28px] text-center">
          <Image
            src="/assets/app-logo.jpg"
            alt="สานพลัง สังคมสูงวัย ใส่ใจสุขภาพ แพร่ น่าน เชียงใหม่"
            width={1254}
            height={1254}
            priority
            sizes="172px"
            className="size-[172px] shrink-0 object-contain"
          />

          <h1 className="mb-0 text-display text-[#4B4B4B]">
            รู้ทันสื่อ
          </h1>

          <p className="w-full text-h3">หยุด · คิด · ถาม · ทำ</p>

          <p className="w-full text-body-lg">
            เรียนรู้ความปลอดภัยออนไลน์
            <br />
            ด้วยตัวคุณเอง
          </p>

          <p className="w-full text-caption text-[#595959]">
            ยินดีต้อนรับ ชวนทุกท่านมาดูคลิปสั้นสนุก ๆ และเล่นเกมฝึกจับกลโกงแยกแยะข่าวจริง-ข่าวปลอม และสังเกตสื่อ เอไอ เพื่อป้องกันพวกมิจฉาชีพในมือถือกัน
          </p>
        </div>
      </div>

      <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
        <Button3D onClick={handleNext}>กดเพื่อเริ่ม</Button3D>
      </div>

      {/* เวอร์ชันแอป + โหมดของ deployment นี้ (APP_MODE: normal / research) มุมซ้ายล่าง ในช่องว่างใต้ปุ่ม
          Small Text (ข้อความที่ไม่ต้องอ่าน — docs/wiki/design/07-typography.md): เป็นข้อมูลให้ทีมเช็กว่าเปิดเว็บไหนอยู่
          ไม่ใช่เนื้อหาสำหรับผู้เรียน เท่าเลขเวอร์ชันใน drawer ของ AppLayout */}
      <p className="pointer-events-none absolute bottom-[12px] left-[16px] text-small text-[#595959]">
        {pkg.version} ({progressService.getResearchTrack() ?? "normal"})
      </p>
    </div>
  );
}
