# 🎮 รู้ทันสื่อ Interactive — Project Index

**Project:** Web Application สร้างเสริมสมรรถนะรู้เท่าทันสื่อ/สแกม/AI สำหรับผู้สูงอายุ (NAPLAB Media Literacy)
**Status:** Active | **Current Sprint:** [Sprint 06](./agile/sprint-backlog/sprint-06.md) — 🟡 Pre/Post-test + UI ชุดใหม่ + เตรียมส่งงวดที่ 2 (อบรมครบ 3 จังหวัดแล้ว: เชียงใหม่ 10 ส.ค., แพร่ 19–21 ส.ค., น่าน 18 ก.ย.) | สถานะทุก Sprint: [Sprint Planning](./agile/02-sprint-planning.md)
**Last Updated:** 2026-12-07

> 📦 **ส่งมอบงาน (2026-12-07):** ย้าย user stories ทั้งหมด (117 ไฟล์) ไป [`agile/user-stories/archives/`](./agile/user-stories/archives/) — Status ในแต่ละไฟล์คงไว้ตามสถานะจริง ณ วันส่งมอบ (บางเรื่องยังเป็น In QA / Planned / Backlog ไม่ได้ปิดเป็น Done)

**ที่มา:** เอกสาร Requirement [Interactive เกม-ระบบ.docx](./wiki/base-requirement/Interactive%20เกม-ระบบ.docx)
**Deadline สำคัญ:** ใช้งานจริงครั้งแรก — เชียงใหม่ 6–7 ส.ค. 2569, แพร่ 17–18 ส.ค., น่าน 24–25 ส.ค.

---

## 📘 Game Design (GDD)

- [00 — Concept &amp; Architecture](./gdd/00-concept.md) — วิสัยทัศน์, กลุ่มผู้ใช้ 2 กลุ่ม, ฟีเจอร์, สถาปัตยกรรม, **นโยบาย AI Content**
- [01 — Core Mechanics](./gdd/01-mechanics.md) — Core loop (คลิป→เกม→ถัดไป), สเปกเกม G1–G5, ระบบรางวัล
- [02 — Content &amp; Curriculum](./gdd/02-narrative.md) — โครงเนื้อหาวิดีโอ 2 ชุด 3 Topics + "หยุด คิด ถาม ทำ"
- [03 — Art Direction &amp; UI/UX](./gdd/03-art-direction.md) — Accessibility สำหรับผู้สูงวัย (ข้อบังคับ)
- [04 — Video Clip Registry](./gdd/04-video-clips.md) — 🟡 รายการคลิปทั้งหมด + ลิงก์ YouTube ของชุดที่ 1 (3 Topics) — ชุดที่ 2 (เชิงทัศนคติ) ยังไม่มีคลิปแมป [NEW]
- [03.1 — Design Reference Index](./wiki/design/index.md) — สรุปแนวทางการดีไซน์ระบบสลับธีม 3 จังหวัด (เชียงใหม่, แพร่, น่าน)
  - [01 — Brand Identity](./wiki/design/01-brand-identity.md) — แนวคิดและตราสัญลักษณ์โครงการ
  - [02 — Website Design Tokens](./wiki/design/02-website-design-tokens.md) — ดีไซน์โทเค็นสี ขนาดตัวอักษรเพื่อผู้สูงอายุ และสัดส่วนปุ่ม/การ์ด
  - [03 — Application Guideline](./wiki/design/03-application-guideline.md) — แนวทางการนำไปประยุกต์ใช้ในการเขียนโค้ดและสลับธีมตามจังหวัด
  - [Playground — UI Visualization](./wiki/design/ui-visualization.html) — หน้าทดสอบสลับธีมและปรับแต่ง UI สำหรับผู้สูงอายุแบบมีปฏิสัมพันธ์ (Interactive Playground) [NEW]
- [05 — User Journey](./gdd/05-user-journey.md) — 🟡 ข้อเสนอออกแบบ Journey ผู้นำชุมชน + ผู้สูงอายุ (ส่วนที่ Requirement ยังไม่ได้ลงรายละเอียด)
- [06 — Pre-test & Post-test Specification](./gdd/06-quiz-spec.md) — รายละเอียดคำถาม ตัวเลือก คำอธิบายเฉลย และโครงสร้างฐานข้อมูล [NEW]
- **Detailed Game Design (ราย G-number):**
  - [G4 — แชร์ดีไหม?](./gdd/design-g4.md) — 🔨 Prototype เกมคัดแยกการแชร์ข้อมูลส่วนตัว (จริง/มั่ว/ไม่แน่ใจ) ใน `/dev/games`
  - [G5 — กางโล่กู้ชีพ](./gdd/design-g5.md) — เกมแตะสลายภัยแบบ Single-action
  - [G6 — จำลองแชท LINE](./gdd/design-g6.md) — UI จำลอง LINE + Red Flag Hotspots
  - [G8 — กระโดดแพรู้ทันมิจ](./gdd/design-g8.md) — 🟢 Prototype เกมคัดแยก SMS/สายโทรเข้าแบบกระโดดข้ามแพ (playtest ครบ 5 ด่าน — [US-GAME-08](./agile/user-stories/archives/US-GAME-08.md))
  - [G9 — ลิงก์จี้หรือลิงก์จริง](./gdd/design-g9.md) — จำลองฟีด/คอมเมนต์ แยกลิงก์ `.go.th` จริง vs ปลอม
  - [G10 — นี้แอปฉัน นั้นแอปใคร?](./gdd/design-g10.md) — หา/ลบแอปปลอมในตารางไอคอนมือถือ
  - [G11 — หยุดนิ้ว! คิดก่อนกด](./gdd/design-g11.md) — 🔨 Prototype แตะมือหยุดนิ้วก่อนกดข้อมูลหลอกลวง ([US-GAME-11](./agile/user-stories/archives/US-GAME-11.md))
  - [G12 — อย่ากดลิงก์จี้ ถ้าไม่รีบหยุดกด](./gdd/design-g12.md) — 🟡 ผสาน Chuzzle + คอมเมนต์ลิงก์อันตราย + นิ้วที่กำลังกด [NEW]
  - [G13 — ต่อไอติมฝึกสมอง](./gdd/design-g13.md) — 🔨 DOM Prototype ใช้เป็นเกมปิดท้าย Flow; มี task [US-GAME-13-R2 — Canvas Remake](./agile/user-stories/archives/US-GAME-13-R2.md) รอเริ่ม (ไอติมจริง + ระเบิด + stack collision ใหม่)
  - [G15 — ลองถาม AI](./gdd/design-g15-ai-chat.md) — 🔍 In QA จำลองแชท AI (เดิม GP3) — โหมดอิสระ › เกมเพื่อการเรียนรู้
  - [G16 — คิดก่อนโพสต์](./gdd/design-g16-think-before-post.md) — 🔍 In QA จำลองหน้าสร้างโพสต์ (เดิม GP4) — โหมดอิสระ › เกมเพื่อการเรียนรู้
  - [G17 — โล่กันโกง](./gdd/design-g17-scam-breaker.md) — 🔍 In QA เด้งลูกทำลายบล็อกภาพ (เดิม GP6) — โหมดอิสระ › เกมเพื่อการเรียนรู้
  - [G18 — จำให้ขึ้นใจ](./gdd/design-g18-memory-pads.md) — 🔍 In QA จำลำดับไฟ Simon (เดิม GP7) — โหมดอิสระ › เกมสนุก
  - [G19 — เรียงผลไม้](./gdd/design-g19-fruit-match.md) — 🔍 In QA match-3 (เดิม GP8) — โหมดอิสระ › เกมสนุก
  - [G20 — ผักบุ้งลอยฟ้า](./gdd/design-g20-veggie-toss.md) — 🔍 In QA โยนผักบุ้งลงจาน (เดิม GP9) — โหมดอิสระ › เกมสนุก


## 💻 Software Design

- [01 — System Design](./software/01-system-design.md) — 🟢 Stack ยืนยันแล้ว (Next.js + TypeScript / Supabase / Docker VM): subsystem breakdown, NFR, open decisions
- [02 — System Architecture](./software/02-architecture.md) — 🟢 สถาปัตยกรรมระบบ โครงสร้างแต่ละเลเยอร์และการไหลข้อมูล
- [03 — Data Schema](./software/03-data-schema.md) — 🟢 ข้อมูลอายุ/ตำแหน่ง + PDPA + Geolocation และสเปก `game_id`/`player_info` สำหรับ Leaderboard history
- [04 — Application Flow &amp; Routing](./software/04-application-flow.md) — 🟢 ผังเส้นทาง Next.js รวม `/lessons/[id]/leaderboard` แบบกรอกชื่อครั้งแรกและแสดงอันดับเฉพาะเกมใน route
- [05 — Screen Design](./software/05-screen-design.md) — 🟢 การจัดวางหน้าจอผู้สูงอายุและสเปก Leaderboard แบบแยก `gid`/รองรับรายการเลื่อนได้
- [06 — Session & Identifier Specification](./software/06-session-specification.md) — ข้อกำหนดการจัดการ Session ID สภาพแวดล้อมจัดเก็บข้อมูลคู่ออฟไลน์ และทางเลือกกรณีเปิดข้ามเบราว์เซอร์ [NEW]
- [07 — Docker Service Setup](./software/07-docker-service-setup.md) — 🟢 โครงสร้างไฟล์ `docker/` (Dockerfile หลายขั้น, compose แต่ละสภาพแวดล้อม, ตัวแปร env) และ flow deploy ผ่าน Docker Hub + Portainer [NEW]
- 07 — Class Diagram — ⏳ ยังไม่สร้าง
- [08 — คู่มือเพิ่มเกมเข้า Leaderboard](./software/08-leaderboard-add-game.md) — 🟢 checklist ทุกจุดที่ต้องแก้ (DB `game_id`, `src/lib/leaderboard.ts`, หน้าเกม/หน้ากระดาน, เทสต์) + สถานะ Leaderboard รายเกม + วิธีตรวจ
- [09 — การเก็บข้อมูลแบบทดสอบก่อน/หลังเรียน (โหมดวิจัย)](./software/09-research-pre-post-data-collection.md) — 🏗 In Progress (schema + backend เสร็จ): ตาราง `self_assessment_*`, `POST /api/self-assessment`, คิวส่งใหม่ที่ไม่ทิ้งข้อมูล, backfill จาก `action_logs`, สคริปต์ export + checklist งานที่ต้องทำ [NEW]
- [10 — Backend แบบทดสอบก่อน/หลังเรียน + คู่มือต่องาน Frontend](./software/10-research-pre-post-backend.md) — 🟢 API `POST/GET /api/self-assessment`, `selfAssessmentService` (คิวไม่ทิ้งข้อมูล), สคริปต์ migrate/backfill/export, test บน PGlite + ขั้นตอนที่ frontend ต้องต่อ [NEW]
- [11 — ระบบเสียง (Audio System)](./software/11-audio-system.md) — 🔍 In QA: ระบบเสียงกลางระบบเดียว (Howler.js + wrapper `src/lib/audio/`, 2 ช่อง BGM/SFX, crossfade ตาม route, ducking ตอน TTS/วิดีโอ, ปุ่มปิดเสียง, PWA cache) — โค้ดลงแล้ว ผ่าน unit/E2E, ยังไม่มีไฟล์ BGM และยังไม่ได้ทดสอบบนมือถือจริง [NEW]
- [12 — หน้าดึงข้อมูล (Data Export) สำหรับทีมวิจัย](./software/12-data-export-page.md) — 🔍 In QA (ดึงผ่าน Edge Function `ml_functions` โดยไม่สร้างตารางเก็บรายงาน, ยังไม่ได้ทดสอบกับ Supabase Auth / Edge Runtime จริง): หน้า `/admin/data-export` (เข้าทาง URL เท่านั้น) login ด้วย Supabase Auth (เจ้าหน้าที่สร้างบัญชีใน Studio), แต่ละเว็บดึงจาก DB ของตัวเองตาม `APP_MODE` (ปกติ → 202 + Leaderboard, วิจัย → 233 + แบบประเมินก่อน/หลัง), ข้อมูลรายคนรวมเป็น `participants.csv` ไฟล์เดียว (1 แถว/คน) + ไฟล์แยกสำหรับ Event log / การใช้งานรายวัน-เดือน / Leaderboard, ดึงทุกคนหรือราย session id [NEW]
- [13 — เลิกต่อ Pooler แล้วใช้ Supabase API](./software/13-supabase-api-instead-of-pooler.md) — 🔍 เขียนตารางได้บนโฮสต์จริงแล้ว (action log ตอบ 201) ฟังก์ชัน RPC ทั้งหกยังไม่ได้ติดตั้ง จึงทำให้แบบประเมินและความคืบหน้าบทเรียนตอบ 500 [NEW]
- [Supabase self-hosted บน CAMT Portainer](./implementation_plan/supabase-portainer-deployment-plan.md) — แผน 5 หน่วยงานแบบตรวจทีละขั้น, security gate, backup/restore, domain smoke test และ rollback
- [Supabase Portainer setup](./wiki/deploy-camt/supabase-single-entry-setup.md) — runbook deploy ซ้ำจาก custom DB/Envoy images พร้อมผลตรวจ Portainer CAMT และ troubleshooting volume เก่า
- [Supabase Portainer overview](./wiki/deploy-camt/supabase-portainer-overview.drawio) — deployment topology ของ App Stack, Supabase private network, gateway และ persistent database

## 🚀 Agile Management

- [01 — Product Backlog](./agile/01-product-backlog.md) — User stories: Must (11) / Should (7) / Nice (4) + Sprint 03B (8) + Client Feedback (15 + CF-01B/03B/09B) + Epic E-WORLD (9)
- [02 — Sprint Planning](./agile/02-sprint-planning.md) — Roadmap ก.ค.–ต.ค. 2569 + Gantt + Risks
- [Client Feedback Records](./agile/feedback/FB-2026-08-18-gps-consent.md) — 🆕 บันทึกผลตอบรับและข้อเสนอแนะจากผู้ทดสอบ/ลูกค้า (ล่าสุดรอบ [2026-08-18 (ถอด GPS หน้า Consent)](./agile/feedback/FB-2026-08-18-gps-consent.md), [2026-08-07 (ปัญหาการขยายฟอนต์)](./agile/feedback/FB-2026-08-07-font-scaling.md), [2026-08-06](./agile/feedback/FB-2026-08-06-client-feedback.md) และ [2026-07-31](./agile/feedback/FB-2026-07-31-playtest.md)) [NEW]
- [Sprint Backlogs](./agile/sprint-backlog/) — รายการงานย่อยและเป้าหมายราย Sprint (Sprint 01 - 07, 03B)
- [Sprint 03B — Flow Restructure & Security Hotfix](./agile/sprint-backlog/sprint-03b-refinement.md) — ⚡ รื้อ Flow เรียนต่อเนื่อง (คลิป→เกม) + Autoplay fallback & 5s countdown + Supabase IPv4 Pooler Connection Hotfix v0.8.1 (Completed 80%+) [NEW]
- [Sprint 04 — Pre-Phrae/Nan Readiness & Facilitator](./agile/sprint-backlog/sprint-04.md) — 🟡 เตรียมความพร้อมสำหรับงานลงพื้นที่แพร่ (17–18 ส.ค.) และ น่าน (24–25 ส.ค.) — Active
- [US-CF-50 — Leaderboard แยกตามเกม](./agile/user-stories/archives/US-CF-50.md) — 🟡 In Progress: G13 score submission, Supabase DB QA และ browse-only regression ผ่านแล้ว; full mobile/LINE QA ยังรอ
- [Sprint 07 — Top-Down Mini Prototype](./agile/sprint-backlog/sprint-07.md) — 🆕 R&D: Canvas 2D world ห่อมินิเกม G1–G10 "รู้ทันกลางสายหมอก" (Epic E-WORLD, US-WORLD-01…09) — Planned
- [📊 Master Analytics & Action Logs Report (รอบ 7 ส.ค.)](./analytics/reports-by-date/aug07/aug07_usage_report.md) — 🆕 รายงานวิเคราะห์ข้อมูล Action Logs 16,525 รายการ (123 Users) สรุปพฤติกรรมผู้เรียน สเปกเครื่องผู้สูงอายุ และผลการอบรมภาคสนาม (19 ก.ค. – 12 ส.ค. 2026)
- [🧪 Master Analytics & Action Logs Report (รอบทดสอบ 18 ส.ค. / เตรียมพร้อม 19 ส.ค.)](./analytics/reports-by-date/aug18/aug18_usage_report.md) — 🆕 รายงานวิเคราะห์ข้อมูล Action Logs 29,853 รายการ (234 Sessions) สรุปพฤติกรรมผู้เรียน สถิติการดูวิดีโอ การเล่นมินิเกม และความพร้อมของระบบ
- [📊 Field Workshop Analytics Report (รอบลงพื้นที่จริง 19 ส.ค. 12:00–16:00 น.)](./analytics/reports-by-date/aug19/aug19_usage_report.md) — 🆕 รายงานวิเคราะห์ข้อมูล Action Logs 9,131 รายการ จาก 63 ผู้เรียนจริง ณ จ.แพร่
- [🌟 Master Unique User Analytics Report (รอบ 19 ก.ย. 2026 - ตั้งแต่วันแรกถึงปัจจุบัน)](./analytics/reports-by-date/sep19/sep19_unique_user_report.md) — 🆕 รายงานสรุปผลวิเคราะห์ผู้ใช้ไม่ซ้ำ 548 คน จาก 35 อำเภอทั่วภาคเหนือ อัตราเรียนจบ 52.6% พร้อมชุดข้อมูล CSV 8 มิติ
- [🔬 Research & Development Summary (สรุปกระบวนการวิจัยและพัฒนาเพื่อเขียนเล่มรายงาน)](./wiki/research-dev-summary/README.md) — 🆕 สรุปกระบวนการออกแบบและพัฒนาระบบตั้งแต่เริ่มจนถึงปัจจุบัน สำหรับนำไปเขียนรายงานวิจัย 5 บท (ทฤษฎี, การออกแบบ, พัฒนา Agile, ทดสอบภาคสนาม, บทเรียน)

---

## ❓ คำถามเปิดถึงทีม (ต้องการคำตอบเพื่อเดินต่อ)

1. ~~รายการคลิปทั้งหมด + ลิงก์ YouTube ของแต่ละคลิป~~ ✅ ชุดที่ 1 (3 Topics) มีแล้ว ดู [04 — Video Clip Registry](./gdd/04-video-clips.md) — ⏳ ยังรอคลิปชุดที่ 2 (เชิงทัศนคติ)
2. ทบทวน/อนุมัติ [User Journey](./gdd/05-user-journey.md) ที่เสนอ
3. เสียงอ่านโจทย์: อัดเสียงจริง vs TTS — ดู [Open Decisions](./software/01-system-design.md#open-decisions)
4. ทีมพัฒนามีกี่คน (กระทบความจุ Sprint)

**แก้ไขแล้ว:** ✅ Technical Stack ยืนยันเป็น Next.js + TypeScript (Single Project / Monorepo), Supabase (Database, Auth, Storage, Real-time), React Hook Form + Zod — ดู [Technical Stack](./gdd/00-concept.md#2-technical-stack-ยืนยันแล้ว) | ✅ การทดสอบ: Vitest (ทดสอบ Logic) และ Playwright (ทดสอบ E2E Flow) | ✅ ระดับความละเอียดตำแหน่ง: จังหวัด/อำเภอ/ตำบล ที่ผู้เรียนเลือกเองจากรายการ (ไม่ใช้ GPS / ไม่ใช้ GeoIP)

## 📚 Resources & Guidelines

- [Documentation Changelog](./changelog.md)
- [เอกสารประสานงานระบบ DNS สำหรับโดเมนสถาบันการศึกษา](./wiki/dns-setup.md)
- [🔍 เอกสารยื่นขอใช้เครื่องแม่ข่ายและโดเมนเนม CAMT (ร่างเตรียมยื่น)](./wiki/deploy-camt/README.md)
- [Deploy Edge Function ดึงข้อมูล (`ml_functions`)](./wiki/deploy-supabase-function.md) — วิธีขึ้นฟังก์ชันบน Supabase Cloud ด้วย `npx supabase` (CLI รุ่น 3) และทาง self-host 202/233 [NEW]
- เอกสารต้นทาง: [Interactive เกม-ระบบ.docx](./wiki/base-requirement/Interactive%20เกม-ระบบ.docx) (ใน `docs/wiki/base-requirement/`)
- ตัวอย่างเกมอ้างอิง: [AI or Not (sightengine)](https://sightengine.com/ai-or-not)
