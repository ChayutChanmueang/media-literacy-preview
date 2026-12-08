# Sprint 06: Dashboard, G4, polish, ส่งมอบ

**Goal:** พัฒนาหน้าแสดงผล Dashboard ของทีมงาน, พัฒนาเกม G4, ปรับปรุงระบบแบบออฟไลน์ และส่งมอบงานปิดโครงการ
**Timeline:** 2026-09-14 → 2026-10-09
**Version:** 1.1 | **Last Updated:** 2026-10-20

## ✅ สรุปงานที่พัฒนาจริง (v0.13.0 → v0.18.5, 18 ก.ย. – 9 ต.ค. 2026)
> งานจริงต่างจากแผนเดิมด้านบน (Dashboard / G4 / Offline queue ยังไม่ทำ — ดูงานค้างใน [Sprint Planning](../02-sprint-planning.md)) แหล่งข้อมูล: git log `origin/development` และ [changelog](../../changelog.md)

| ช่วงเวลา | Version | งานที่ส่งมอบ |
|----------|---------|-------------|
| 23–28 ก.ย. | 0.12.3f2 → | ปุ่มข้ามวิดีโอ, เพิ่มเนื้อหา G1 (ด่านใหม่)/G3/G6 (แทน placeholder, โจทย์พัสดุ), ปรับ Pre/Post-test เป็น 12 ข้อ/หน้า + ปุ่มเลือกอายุ, เอกสารข้อเสนอแนะ optimization |
| 29 ก.ย. – 1 ต.ค. | 0.14.0, 0.15.0 | เกม prototype ใหม่ GP3–GP7 (ลองถาม AI, GP4, GP5 + วิดีโอ 5 คลิป, GP6, GP7), responsive scale + ระบบย่อ UI จอเล็ก `.gp-compact`, ปรับตำแหน่งไอคอนหน้าเริ่มต้น |
| 5–7 ต.ค. | 0.16.0, 0.17.0 | GP8/GP9, ปรับ GP6/GP7 ตาม feedback, **เลื่อนระดับ GP3/4/6/7/8/9 เป็น G15–G20 เปิดในโหมดอิสระ**, header ไอติมร่วมของ G18–G20, สุ่มโจทย์ตามวัน (G13 / helper ร่วม), สุ่ม 3 โจทย์ใน G1/G6 และ 5 ใน G3, `APP_MODE` env สลับ research/normal, แสดงเลขเวอร์ชันหน้าแรก, แก้ปุ่มข้ามวิดีโอ |
| 9 ต.ค. | 0.18.0 → 0.18.5 | Restyle ขั้นตอนลงทะเบียน (อายุ/ที่อยู่) ตาม Figma, ตรวจ PDPA/ที่อยู่ที่ขาด, `Button3D` แบบ inactive, ปรับการกดปุ่มทั้งแอป, ซ่อน top bar ระหว่างเล่นเกม, เชื่อม G18–G20 กับ leaderboard (คะแนนเก็บเฉพาะเครื่อง) |

**ผลลัพธ์เทียบ Definition of Done:** เพิ่มเกม G15–G20 (เล่นในโหมดอิสระ) และ UX ลงทะเบียนเสร็จ; Dashboard / G4 / Offline queue **ยังไม่เสร็จ** → ยกไปวางแผนใหม่

## 📅 Internal Timeline
```mermaid
gantt
    title Sprint 06 Tasks
    dateFormat  YYYY-MM-DD
    section Development
    US-DATA-01 Dashboard Reports  :a1, 2026-09-14, 8d
    US-GAME-04 G4: แชร์ดีไหม?     :a2, 2026-09-22, 6d
    US-CORE-05 Offline queue      :a3, 2026-09-29, 6d
    Project Close-out & Polish    :a4, 2026-10-05, 5d
```

## 📋 Committed Stories & Tasks
| ID | Story / Task | Estimate | Status |
|----|--------------|----------|--------|
| [US-DATA-01](../01-product-backlog.md#should-have-ภายใน-ตค-2569) | Dashboard จำนวนผู้เล่นแยกพื้นที่/ช่วงอายุ สำหรับวิเคราะห์ผล | M | [ ] |
| [US-GAME-04](../user-stories/archives/US-GAME-04.md) | เกม "แชร์ดีไหม?" (G4) | M | [ ] |
| [US-CORE-05](../01-product-backlog.md#nice-to-have) | ระบบเล่นต่อได้แม้เน็ตหลุด (Queue to Sync) | M | [ ] |
| Task-06-01 | ปรับปรุงระบบภาพรวม (Polish) และจัดทำคู่มือส่งมอบงาน | S | [ ] |
| [US-DATA-03](../user-stories/archives/US-DATA-03.md) | เก็บผลแบบทดสอบก่อน/หลังเรียน (โหมดวิจัย) ขึ้นฐานข้อมูล — Task-DATA03-00…20 ตาม [สเปก 09](../../software/09-research-pre-post-data-collection.md) (เพิ่ม 2026-10-28) | L | [ ] |

## 🛠 Sprint Specifics
- **Definition of Done:**
  - Dashboard แสดงผลสถิติจำนวนผู้ใช้แยกจังหวัด/อำเภอ/ตำบล และช่วงอายุตามที่ระบุใน Acceptance Criteria
  - เกม G4 เล่นได้สมบูรณ์พร้อมคำเฉลย
  - แอปยังคงทำงานและเก็บประวัติผู้เล่นเพื่อนำมา Sync ภายหลังเมื่อเน็ตเชื่อมต่อ (Offline fallback)
  - เอกสารประกอบการส่งมอบครบถ้วน ระบบขึ้นระบบผลิต (Production Environment) จริงอย่างมั่นคง
- **Risks & Blockers:**
  - **งบประมาณหรือเวลาจำกัด:** (Risk) หากพัฒนาไม่ทัน ต้องลดขอบเขตงานโดยตัดฟีเจอร์ G4 (Nice), G7 (Should), G5 (Should) หรือเสียงอ่านตามลำดับความสำคัญ (แต่ G1-G3 และ G6 ต้องคงอยู่เสมอ)
