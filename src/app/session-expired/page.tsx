"use client";

import React, { useEffect } from "react";
import { Clock } from "lucide-react";
import { loggingService } from "@/services/loggingService";
import CompletionCard from "@/components/CompletionCard";

// US-CF-72: a research session past its 8 hours lands here (src/proxy.ts). No button on purpose: only the link or the
// QR code starts a new research session; the home page would open normal mode.
export default function SessionExpiredPage() {
  useEffect(() => {
    loggingService.logEvent("research_session_expired_view");
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center px-[24px] py-[28px]">
          <CompletionCard
            icon={<Clock size={56} strokeWidth={2.25} className="absolute inset-0 m-auto text-white" />}
            eyebrow="หมดเวลาแล้ว"
            title={
              <>
                กรุณาเปิดลิงก์
                <br />
                หรือสแกน QR อีกครั้ง
              </>
            }
            caption="คำตอบที่ส่งแล้วไม่หายไป หากต้องการความช่วยเหลือ กรุณาแจ้งเจ้าหน้าที่"
          />
        </div>
      </div>
    </div>
  );
}
