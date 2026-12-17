import React from 'react';
import RichText from './RichText';

/**
 * NewsMessageView (US-CF-08) — Figma node 2065:7104
 * แสดง "ข่าวที่ถูกแชร์มา" ของ G1 เป็นข้อความเข้าในหน้าจอแชทจำลอง
 * หัวแชทมีเพียงรูปโปรไฟล์ + เบอร์ผู้ส่ง — ไม่ใส่ปุ่มกลับ/โทร/วิดีโอ/ค้นหา/เมนู
 * เพื่อไม่ให้ผู้สูงอายุเข้าใจผิดว่ากดออกจากเกมหรือโทรออกได้
 *
 * ผู้ส่ง/เวลาเลือกแบบ deterministic จาก `seed` (index ของโจทย์)
 * เพื่อให้คงที่ระหว่าง re-render แต่หลากหลายข้ามโจทย์
 * `footer`: บรรทัดล่างสุดในกรอบขาว ใต้ข้อความ (elderly_research_v1: เลขข้อความ) ไม่เลื่อนไปกับข้อความ
 * ถ้าโจทย์ระบุ `sender` (เช่น ข่าวจริงจากหน่วยงาน) จะแสดงชื่อนั้นแทนเบอร์สุ่ม
 */

const SENDERS = ['+66 82 471 9083', '099-274-1550', '081-903-6624', '02-118-4420', '+66 12 345 6789'];
const TIMES = ['9:30', '10:15', '08:47', '11:02', '11:12'];

export default function NewsMessageView({ claim, sender: senderOverride, seed = 0, className = '', footer = null }) {
  const sender = senderOverride || SENDERS[seed % SENDERS.length];
  const time = TIMES[seed % TIMES.length];

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-t-[24px] border-2 border-solid border-[#D9D9D9] bg-white shadow-[0px_2px_0px_0px_#D9D9D9] ${className}`}
    >
      {/* แถบผู้ส่ง */}
      <div className="flex h-[54px] shrink-0 items-center justify-center gap-[8px] border-b-2 border-solid border-[#D9D9D9] px-[16px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/games/chat-avatar.svg" alt="" aria-hidden="true" className="size-[32px] shrink-0" />
        {/* ชื่อหน่วยงานยาว ๆ (เช่น สำนักงานหลักประกันสุขภาพ) บนจอแคบ: ตัดเป็น … แทนการล้นกรอบ */}
        <span className="min-w-0 truncate text-button text-[#4B4B4B]" title={sender}>{sender}</span>
      </div>

      {/* ข้อความที่ถูกแชร์เข้ามา */}
      <div className="min-h-0 flex-1 overflow-y-auto px-[24px] pb-[24px] pt-[12px]">
        <div className="flex flex-col items-start gap-[12px] pr-[20px]">
          <div className="w-full rounded-[24px] bg-[#D9F1FA] p-[14px] text-body text-[#4B4B4B] [word-break:break-word] whitespace-pre-line">
            <RichText text={claim} />
          </div>
          <span className="text-small text-black">{time}</span>
        </div>
      </div>

      {footer && <p className="shrink-0 pb-[8px] pt-[4px] text-center text-button text-[#4B4B4B]">{footer}</p>}
    </div>
  );
}
