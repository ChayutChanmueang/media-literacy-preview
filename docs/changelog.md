# Documentation Changelog

## [0.34.2] - 2026-12-23

### Changed
- US-CF-69: แบบประเมินก่อน/หลังเรียนแบบข้อละหน้าของ `research_v2` ลดระยะห่างเหนือ/ใต้ "ข้อที่ x จาก y" (28px → 8px) และระหว่างคำถามกับตัวเลือก (24px → 12px) ปุ่ม "ย้อนกลับ"/"ไปต่อ" ไม่ทำให้แถวสูงขึ้นอีก (พื้นที่กดยังคง 48px) เพื่อให้ตัวเลือก "ไม่เห็นด้วยอย่างยิ่ง" อยู่ในจอโดยไม่ต้องเลื่อน; สาย `elderly_research_v1` เหมือนเดิม (`OneByOneQuestions.tsx`)

## [0.34.1] - 2026-12-23

### Added
- เกม G13 (ท้าย "รู้ทันสื่อ รู้ทันเอไอ") และ G17 ("รู้ทันภัยหลอกลวงออนไลน์") มีปุ่ม "ข้าม" ที่หัวเกมแบบเดียวกับปุ่มข้ามคลิป ขึ้นหลังเริ่มเล่น 5.59 วินาที เฉพาะโหมดปกติ (โหมดอิสระและลิงก์วิจัยไม่มี) — G13 ข้ามไปหน้าจบคอร์สโดยไม่ถามเก็บคะแนน, G17 ข้ามไป G19 (`src/components/GameSkipButton.tsx`, e2e `story-game-skip.spec.ts`)
- [2026-12-22-progress-report](./agile/reports/2026-12-22-progress-report.md): รายงานความคืบหน้าหลังขึ้น 0.34.0 (สถานะ repo, ผล build/test, งานค้าง, เรื่องที่รอตัดสินใจ); เพิ่มลิงก์ใน [index.md](./index.md)

## [0.34.0] - 2026-12-22

### Added
- รายงานกิจกรรม [`dec18`](./analytics/reports-by-date/dec18/README.md): เปรียบเทียบการเข้าร่วมและผล pre/post ของ `elderly_research_v1` วันที่ 18 ธันวาคมกับรอบ 11 ธันวาคม พร้อมข้อมูล Monitor API และข้อจำกัดของการเปรียบข้ามชุดคำถาม
- โหมดวิจัย: เพิ่ม `/?code=normal` และ `/?code=public` เพื่อออกโหมด ล้าง session ในเครื่อง และลบ `code` ออกจาก URL; คุกกี้โหมดและ `naplab_ml_session.modeExpiresAt` หมดอายุหลัง 8 ชั่วโมง โดยไม่กู้สายวิจัยกลับหลังหมดเวลา ปุ่มรีเซ็ตยังคงสายเดิม
- [FB-2026-12-22-research-v2](./agile/feedback/FB-2026-12-22-research-v2.md): US-CF-69 ถึง US-CF-72; เพิ่มใน [01-product-backlog](./agile/01-product-backlog.md) และ [index.md](./index.md)
- US-CF-69: ลิงก์ `/?code=research_v2` — เหมือน `research` แต่แบบประเมินก่อน/หลังเรียนเป็นข้อละหน้า (คำถาม `sa-v2` / `sa-v2-post` เดิม) ตัวเลือก 5 ระดับเรียงจากเห็นด้วยอย่างยิ่ง และมีปุ่มขนาดตัวอักษรในเมนู ☰; คำตอบอยู่ตารางเดิม แยกด้วยคอลัมน์ใหม่ `self_assessment_submissions.research_track` — **ต้องรัน [`docs/sql/research-v2.sql`](./sql/research-v2.sql) ก่อน deploy** และ deploy edge function ใหม่; `migrate-self-assessment.cjs --research-v2`; อัปเดต 06, 10 และ AGENTS.md; `docs/sql/elderly-research-v1.sql` สร้างใหม่จาก schema (รันซ้ำได้)

### Changed
- `docker/Dockerfile`: อัปเดตแพ็กเกจ Alpine ตอน build image ที่รันจริง แก้ช่องโหว่ `busybox` CVE-2026-124747 (HIGH) ที่ทำให้ `scan:image` ไม่ผ่าน
- `scripts/db/cloud-to-camt.cjs`: อ่านไฟล์ env ที่ขึ้นบรรทัดแบบ Windows (CRLF) ได้; รัน `docs/sql/research-v2.sql` บนฐานข้อมูล CAMT แล้ว 2026-12-22 (สำรองข้อมูลก่อนรัน)
- US-CF-72: โหมดวิจัยครบ 8 ชั่วโมง — ทำแบบประเมินที่ตอบค้างไว้ต่อจนส่งได้ในสายเดิม (เดิมรีเฟรชหรือสลับแท็บแล้วถูกล้างเป็นโหมดปกติและเปลี่ยนชุดคำถาม) หน้าอื่นไปหน้าใหม่ `/session-expired`; โหมดปกติเปิด `/self-assessment/*` ไม่ได้ — อัปเดต [06 §3.1.1](./software/06-session-specification.md)
- US-CF-70: เปิดลิงก์ `?code=` ลบค่าสวิตช์โหมด dev ที่ค้างไว้ (dev build) ลิงก์จึงเปิดโหมดของตัวเองเสมอ
- US-CF-71: หน้าแรกในโหมดวิจัยเติม `?code=<รหัสลิงก์>` ใน URL เสมอ (หลังจบคอร์ส, หัวเว็บ, ☰ "หน้าแรก") รีเฟรชแล้วอยู่เวอร์ชันเดิม (`AppLayout`) — อัปเดต [06 §3.1.1](./software/06-session-specification.md)

## [0.33.3] - 2026-12-17

### Changed
- [FB-2026-12-17-elderly-research-v1](./agile/feedback/FB-2026-12-17-elderly-research-v1.md): US-CF-68 การ์ด `section-media-ai` ของ `elderly_research_v1` รอ 10 วินาที (เดิม 60) และเจ้าหน้าที่กด "ข้ามขั้นตอนนี้" ในหน้าแบบประเมินก่อนเรียนได้ (ส่งเป็น `is_dev_skip`); หลังเรียนยังข้ามไม่ได้

## [0.33.2] - 2026-12-17

### Added
- [FB-2026-12-17-elderly-research-v1](./agile/feedback/FB-2026-12-17-elderly-research-v1.md): US-CF-66 / US-CF-67 (เฉพาะ `elderly_research_v1`) การ์ดหัวข้อแรกขึ้น "หยุดรอ" 60 วินาที refresh แล้วนับต่อ และตัดการ์ดหัวข้อที่ 2 ออกจากสาย (แทน US-CF-65)
- [elderly-research-v1-flow-v2.drawio](./agile/implementation_plan/elderly-research-v1-flow-v2.drawio): แบบร่าง flow ใหม่สำหรับรอ 1 นาทีที่การ์ด `section-media-ai` และตัดการ์ด `section-online-scam` ออกจากสาย ([หน้าเปิดดู](./agile/implementation_plan/elderly-research-v1-flow-v2.html))
- [2026-12-17-handoff-elderly-research-v1-db](./agile/reports/2026-12-17-handoff-elderly-research-v1-db.md): hand-off ขั้นตอนสร้างตาราง `elderly_self_assessment_*` บนฐาน CAMT ด้วย `camt-portainer.cjs schema` (ตรวจ → dry run → commit พร้อมสำรอง) และปัญหาค้างจากการทดสอบ 17 ธ.ค. (lockfile ไม่ตรงทุก branch, เน็ตหลุดตอนส่งแบบประเมินข้อสุดท้าย, ปุ่มเมนู < 48px)

### Fixed
- รวม `fix/monitor-allfive`: `/api/monitor/self-assessment` นับ `allFive` / `straightLine` เป็น 0 เมื่อยังไม่มีข้อร่วมให้เทียบ (เดิมนับทุกคนเมื่อมีแต่ pre)

## [0.33.1] - 2026-12-17

### Changed
- US-CF-65 (เฉพาะ `elderly_research_v1`): ปุ่ม "ต่อไป" บนการ์ดหัวข้อที่ 2 "รู้ทันภัยหลอกลวงออนไลน์" กดได้หลัง 15 วินาที (เดิม 60); `/?code=research` ยังเป็น 60 วินาที

## [0.33.0] - 2026-12-17

### Added
- [FB-2026-12-17-elderly-research-v1](./agile/feedback/FB-2026-12-17-elderly-research-v1.md): บันทึกงาน US-CF-60 ถึง US-CF-64 — ลิงก์ `/?code=elderly_research_v1`, ย้ายการแก้ไขรอบ 15 ธ.ค. ไปสายนี้และคืน `research` เป็น 0.32.5, คำถามก่อน/หลังเรียนชุดใหม่ 9 / 13 ข้อ, แยกคำตอบในฐานข้อมูล, ขนาดตัวอักษรต่ำสุด 50% ค่าเริ่มต้น 90%; เพิ่มรอบนี้ใน [01-product-backlog](./agile/01-product-backlog.md) และ [index.md](./index.md)
- [FB-2026-12-15-elderly-user-feedback](./agile/feedback/FB-2026-12-15-elderly-user-feedback.md): บันทึกผลตอบรับจากผู้สูงอายุในพื้นที่เป็นงาน US-CF-53 ถึง US-CF-58 (เฉพาะโหมดวิจัย ยังไม่แก้โค้ด) — ตัวอักษรใหญ่เกิน, แบบประเมิน 3 ตัวเลือก, เลขเกม/ด่าน, ลดด่านและถอดเกมต่อไอติม, ตัด popup ยืนยัน/หน้าเริ่มเกม, หน้าเฉลย (รอยืนยัน); v1.1 เพิ่มการให้คะแนน 5/3/1, รายละเอียดจาก Figma 14/12/69, โจทย์ G15 และคำถามที่ยังค้าง; v1.2 เลือกโจทย์ครบทุกเกม, ยืนยันคำตอบแบบรอ 2 วินาที (มีปุ่มสำรอง), คงคำถาม 13/17 ข้อ การ์ดหัวข้อที่ 2 และหน้าเฉลย
- [08-android-text-and-screen-zoom](./wiki/design/08-android-text-and-screen-zoom.md): วิธีวัดและหักล้างขนาดฟอนต์ของ Android ใน LINE สำหรับใช้กับโปรเจกต์อื่น และผลทดลองเรื่องการซูมหน้าจอ; เพิ่มงาน US-CF-59 (การซูมหน้าจอ ยังไม่แก้ ทำภายหลัง)
- [01-product-backlog](./agile/01-product-backlog.md) และ [index.md](./index.md): เพิ่มรอบ 2026-12-15
- เมนู ☰ (โหมดวิจัยเท่านั้น): ปุ่ม "เล็กลง" / "ใหญ่ขึ้น" / "ขนาดปกติ" ปรับขนาดตัวอักษร 90–130% (`src/components/TextSizePanel.tsx`), event `text_size_change`

### Changed
- US-CF-63: คำตอบของ `elderly_research_v1` แยกไปตาราง `elderly_self_assessment_submissions` / `elderly_self_assessment_answers` (โครงสร้างเหมือนเดิม ตารางเดิมไม่ถูกแก้), view รวม `self_assessment_all_*` และ `research_session_tracks`; เพิ่มตัวกรองสายใน `/admin/data-export`, `/api/analytics/export` และ `/api/monitor/*` (`track`), `export-self-assessment.cjs` และ `paired_self_assessment.py` (`--track`) — **ต้องรัน [`docs/sql/elderly-research-v1.sql`](./sql/elderly-research-v1.sql) ก่อน deploy** และ deploy edge function ใหม่; อัปเดต 03, 09, 10, 12, 14, 16 และ cloud-to-camt-migration
- US-CF-62: คำถามก่อน/หลังเรียนชุดใหม่ `sa-v4` (9 ข้อ) / `sa-v4-post` (13 ข้อ) รหัส `sa4-` ตอบ 3 ตัวเลือกเหมือนเดิม; `sa-v3` แช่แข็งที่ `self-assessment-items-v3.json`; `paired_self_assessment.py` รับ `--item-set sa-v4` — **ต้องรัน `scripts/db/migrate-self-assessment.cjs` ก่อน deploy**
- US-CF-64: ขนาดตัวอักษรในเมนู ☰ ปรับได้ 50–130% ค่าเริ่มต้น 90% (เดิม 90–130% ค่าเริ่มต้น 100%)
- US-CF-60: ลิงก์ `/?code=elderly_research_v1` แยกสายด้วย `cohort_code` (`src/lib/researchTrack.ts`); เปิดอีกลิงก์บนเครื่องเดิมจะเริ่ม session ใหม่; session ของสายนี้อยู่สายเดิมแม้คุกกี้โหมดหมดอายุหรือถูกล้าง; `cohort_code` บันทึกตัวสะกดเดียวเสมอ — อัปเดต [06](./software/06-session-specification.md)
- US-CF-61: การแก้ไขรอบ 15 ธ.ค. (US-CF-53 ถึง US-CF-57), US-CF-62 และ US-CF-64 ใช้เฉพาะ `elderly_research_v1`; `/?code=research` กลับเป็น 0.32.5 (สุ่มโจทย์ มีหน้าเริ่มเกมและ popup จบที่ G13 แบบประเมิน `sa-v2` 5 ระดับหน้าเดียว ไม่ปรับขนาดตัวอักษร) — อัปเดต GDD, 01, 03–05, 09, 10, 12, 13 และ wiki 07, 08
- US-CF-56 (โหมดวิจัยเท่านั้น): ทุกคนได้โจทย์และลำดับเดียวกัน (G16 2, G3 3, G15 ถาม 1 จาก 3 เรื่อง, G1 2, G6 2) กำหนดใน `src/lib/researchGames.ts`; ถอดเกมต่อไอติมออกจากสาย จบ G6 แล้วไปแบบประเมินหลังเรียน
- US-CF-57 (โหมดวิจัยเท่านั้น): การ์ดหัวข้อเข้าเกมทันที ไม่มี popup ยืนยันและหน้าเริ่มเกม; ไม่รับการแตะในวินาทีแรกของเกม กันการแตะซ้ำไปตอบโจทย์แรก (`OpeningTapGuard`); event `section_card_confirm_*` ถูกตัดออก และ `game_intro_start` ไม่เกิดขึ้นกับ 5 เกมนี้
- US-CF-55 (โหมดวิจัยเท่านั้น): G16 ด้านบนแสดง "เกมที่ 1" และหัวกรอบโพสต์แสดง "โพสต์ที่ X จาก 2"; G3 แสดงป้าย "เกมที่ 2" และ "รูปที่ X/3" บนพื้นดำ; G15 แสดง "เกมที่ 3" ด้านบน; G1 แสดง "เกมที่ 4" และ "ข้อความที่ X/2"; G6 แสดง "เกมที่ 5" และ "แชทที่ X/2"; เลขเกมคิดจาก `researchGameNumber()` ใน `src/lib/flow.ts`
- US-CF-54 (โหมดวิจัยเท่านั้น): แบบประเมินก่อน/หลังเรียนเป็นข้อละหน้า 3 ตัวเลือก (ใช่ 5 / ไม่แน่ใจ 3 / ไม่ใช่ 1) ยืนยันด้วยการรอ 2 วินาที มี "ย้อนกลับ" / "ไปต่อ" และเลขข้อเด้งหนึ่งครั้งเมื่อเปลี่ยนข้อ; ชุดใหม่ `sa-v3` / `sa-v3-post` (รหัส `sa3-`) และ server รับเฉพาะ 1, 3, 5 สำหรับชุดนี้ — **ต้องรัน `scripts/db/migrate-self-assessment.cjs` ก่อน deploy**
- `/api/monitor/self-assessment` แยกสรุปตามชุดคำถาม (`itemSet`, `otherSets`); `paired_self_assessment.py` เพิ่ม `--item-set`
- อัปเดต GDD (01-mechanics, G1, G3, G13, G15, G16) และ system design ตามสายวิจัยใหม่

### Fixed
- US-CF-53 (โหมดวิจัยเท่านั้น): ตัวอักษรใหญ่เกินเมื่อเปิดใน LINE บน Android ที่ตั้งฟอนต์ใหญ่ — `src/lib/textFit.ts` วัดตัวคูณของเครื่องแล้วหักล้างผ่าน `--text-fit` ใน `globals.css`, บันทึก `device_metadata.text_zoom`; ยังต้องทดสอบบนมือถือจริง

## [0.32.5] - 2026-12-13

โค้ดของแอปเหมือน 0.32.4 ออกเวอร์ชันใหม่เพื่อ deploy image ที่แก้ช่องโหว่ และใช้ CI deploy ขึ้น CAMT (สคริปต์ deploy ไม่ยอมใช้แท็กเดิมกับคนละ commit)

### Security
- image ที่ใช้รันไม่มี npm แล้ว (ลบใน stage `runner`): `tar` 7.5.22 ที่ติดมากับ npm ใน `node:24-alpine` มี CVE ระดับ HIGH; runtime ใช้ `node server.js` ไม่เรียก npm
- `source-map-js` 1.2.1 → 1.2.2 (ช่องโหว่ DoS ระดับ HIGH) ผลสแกน Trivy บน `main` หลังแก้: `Total: 0 (HIGH: 0, CRITICAL: 0)`

### Changed
- CI: `scan:image` เป็นแบบบังคับ และ `deploy:camt` รอผลสแกน (ไม่โหลด artifact ของ scan กัน working tree สกปรก)
- CI: `deploy:camt` รันบน GitLab runner ที่ตั้งเป็น stack แยก (`ageconnect-ml-runner-318`) ในเครือข่าย CAMT; runner ใช้ `extra_hosts` ให้ `dev2.camt.cmu.ac.th` และ `ageconnect.camt.cmu.ac.th` ชี้ Docker host เพราะเรียก IP สาธารณะจากข้างในไม่ได้ (hairpin NAT) ดู `scripts/deploy/camt-runner/README.md`

## [0.32.4] - 2026-12-12

โค้ดของแอปเหมือน 0.32.3 ออกเวอร์ชันใหม่เพื่อทดสอบ image แบบ standalone และการ deploy ให้ CAMT ดึง image เอง

### Changed
- image ใช้ `output: "standalone"` ของ Next.js แทนการ copy `node_modules` และ `.next` ทั้งก้อน: ~1.8 GB เหลือ ~0.8 GB บนดิสก์ (ส่งบีบอัด ~730 MB เหลือ ~330 MB) ตั้ง `HOSTNAME=::` เพื่อให้ healthcheck (`wget localhost`) ทำงาน
- `deploy:camt -- --from-registry --apply` สั่งให้ CAMT ดึง image จาก Registry เอง (ถอยไปดาวน์โหลดแล้วอัปโหลดหากดึงไม่ได้) และ dry run ไม่ดึง image ลงเครื่อง
- CI: ลบ job `check:camt-reach`, เพิ่ม `scan:image` (Trivy) บน `main`; ทดสอบแล้วว่า runner ต่อ CAMT ไม่ได้ (นอกเครือข่าย มช.) deploy ต้องทำผ่าน VPN

## [0.32.3] - 2026-12-12

โค้ดของแอปเหมือน 0.32.2 ออกเวอร์ชันใหม่เพื่อให้ deploy ด้วย image จาก CI ได้

### Changed
- กลับมาใช้ GitLab CI เฉพาะ type check และ build image เข้า GitLab Container Registry บน runner `selfhosted` (ตามแบบ `web_naplab`) **ไม่มี job deploy**; สคริปต์ deploy เพิ่ม `--from-registry` (อ่าน deploy token จาก `.secrets/config/.env.registry`) และ `--build-only --tag` — CI รันบน runner ผ่านแล้ว (`65fd2b9`) deploy `0.32.3` ขึ้น CAMT ด้วย image จาก Registry แล้ว ([คู่มือ](./wiki/deploy-camt/docker-portainer-guide.md#image-จาก-gitlab-ci))

### Added
- [พัฒนาการของ CI/CD](./wiki/deploy-camt/ci-cd-evolution.md): สรุปการศึกษาและการปรับ pipeline ตั้งแต่เริ่มโครงการ
- [FB-2026-12-11](./agile/feedback/FB-2026-12-11-senior-usability.md): ผลตอบรับการใช้งานของผู้สูงอายุรอบแม่ริม และข้อเสนอโหมดทดลองย่อยผ่าน `?code=` (ยังไม่แก้โค้ด)

## [0.32.2] - 2026-12-10

### Changed
- **ยกเลิก GitLab CI/CD** — push/merge เข้า `main` ไม่ build ไม่ deploy; deploy ด้วย `npm run deploy:camt` เท่านั้น ([คู่มือ](./wiki/deploy-camt/docker-portainer-guide.md))
- image ได้ tag ตามเวอร์ชัน (`naplabstudio/media-literacy:0.32.2`) แทน `latest`; สคริปต์ไม่ยอมทับเวอร์ชันเดิมด้วย commit อื่น; ย้อนกลับด้วยการชี้ stack ไป tag เก่า
- เลิกใช้ Docker Hub และตัดโหมด deploy image ที่ CI build ออกจากสคริปต์

### Fixed
- การ์ดหัวข้อ: คำว่า "หยุดรอ" แสดงเฉพาะหัวข้อ "รู้ทันภัยหลอกลวงออนไลน์" (เดิมแสดงทุกการ์ด)

## [0.32.1] - 2026-12-10

### Added
- แบบประเมินก่อน/หลังเรียน: เก็บคำตอบที่ยังไม่กดส่งไว้ในเครื่อง รีเฟรชหรือกลับเข้ามาใหม่ไม่ต้องตอบใหม่ ([10](./software/10-research-pre-post-backend.md)) — ยังไม่ deploy
- `npm run deploy:camt` (`scripts/deploy/camt-direct-deploy.cjs`): deploy จากเครื่องเข้า CAMT ผ่าน Portainer โดยไม่ใช้ GitLab/Docker Hub, ใช้ image ของ CI ได้เมื่อ CAMT pull ไม่ได้, มีย้อนกลับ — ดู [คู่มือ](./wiki/deploy-camt/docker-portainer-guide.md)
- หน้า `/admin` มีเมนูหมวดใหญ่ ข้อมูล / Monitor / Game Hub / ระบบ ใช้ร่วมกันทุกหน้า (เพิ่มหน้าใหม่ที่ `src/lib/adminNav.ts`); หน้า `/admin/games` ให้เจ้าหน้าที่ทดลองเกมได้โดยไม่ต้องเปิด `ENABLE_DEV_HUB`
- การเล่นเกมจากหน้า `/admin` และ `/dev` ไม่ส่งข้อมูลไปเซิร์ฟเวอร์ (`src/lib/trialPage.ts`)
- [reports-by-date](./analytics/reports-by-date/README.md): สรุปรายกิจกรรม 6 วัน (10, 19, 20, 21 ส.ค., 18 ก.ย., 9 ธ.ค.) จากข้อมูล Supabase Cloud เป็นค่ารวม; สคริปต์ `docs/analytics/scripts/analysis/by_test_date.cjs`
- [17-admin-api-cli](./software/17-admin-api-cli.md): หน้า `/admin/api-keys` ออก API key (อ่าน ≤ 90 วัน, แก้ไข ≤ 30 วัน, ยกเลิกได้ทันที) ใช้กับ `scripts/admin-cli.mjs` หรือ `/api/admin/data`; ตารางใหม่ `admin_api_keys` ใน `docs/sql/admin-data.sql`; แทน env `ADMIN_API_*_TOKEN` ที่ยังไม่เคย deploy — ยังไม่ deploy
- `scripts/dev/docker-test/camt/`: ซ้อมการ deploy แบบ CAMT บน Docker ในเครื่อง (stack จริง + reverse proxy) ผลอยู่ใน [16](./software/16-admin-data-tools.md)
- [16-admin-data-tools](./software/16-admin-data-tools.md): หน้า `/admin/data` (ดู ค้นหา แก้ 3 งานที่กำหนด มีบันทึกและย้อนกลับ) และ `/admin/import` (อัปโหลดโฟลเดอร์ export → dry run → นำเข้าใน transaction เดียว); SQL ใหม่ `docs/sql/admin-data.sql`; env ใหม่ `ADMIN_EDITOR_EMAILS` (ว่าง = ดูได้อย่างเดียว) — ยังไม่ deploy
- `scripts/db/camt-portainer.cjs schema --file F.sql [--commit]`: ติดตั้งไฟล์ SQL บนฐาน CAMT ผ่าน Portainer (ค่าเริ่มต้นเป็น dry run)

### Changed
- การ์ดหัวข้อ (`/lessons/:id/section` ทั้ง 2 หัวข้อ): เพิ่มคำว่า "หยุดรอ" ตัวใหญ่สีแดงเหนือ "เข้าสู่หัวข้อ" ปุ่ม "ต่อไป" ของหัวข้อ "รู้ทันภัยหลอกลวงออนไลน์" กดได้หลังรอ 1 นาที (เดิม 5 วินาที) ส่วน "รู้ทันสื่อ รู้ทันเอไอ" รอ 5 วินาทีเท่าเดิม — ยังไม่ deploy
- `scripts/dev/docker-test`: เพิ่ม Supabase Auth (GoTrue) เพื่อทดสอบหน้า `/admin` ได้ในเครื่อง

## [0.32.0] - 2026-12-09

### Changed
- `GET /api/action-logs` ต้องใช้ monitor token หรือล็อกอิน `/admin` (เดิมเปิดสาธารณะ); `POST` ของผู้เล่นไม่เปลี่ยน
- นโยบาย: ไม่รองรับ iOS ต่ำกว่า 16.4 (ความปลอดภัย) — `clientSupport` ตรวจเลขรุ่น iOS ตามนโยบายนอกเหนือจากการตรวจฟีเจอร์; [FB-2026-12-09-ios15-support](./agile/feedback/FB-2026-12-09-ios15-support.md) ปิดเป็น "ตัดสินใจแล้ว"

### Added
- [14-monitor-api](./software/14-monitor-api.md): API อ่านอย่างเดียวสำหรับเครื่องมือเฝ้าระบบ `/api/monitor/{live,db-workload,usage,self-assessment}` ใช้ `Authorization: Bearer` กับ `MONITOR_API_TOKEN` (จาก secrets, ปิดเป็น 404 ถ้าไม่ตั้งค่า/สั้นกว่า 32 ตัวอักษร), rate limit ต่อ client, คืนเฉพาะตัวเลขรวม กลุ่มเล็กกว่า 5 เป็น `null`
- `src/tests/unit/monitor-api.test.ts`: ทดสอบ token, สรุป pre/post และ SQL บน PGlite ด้วย schema จริง
- [15-client-support-notice](./software/15-client-support-notice.md): แจ้งผู้ใช้เมื่อเครื่อง/เบราว์เซอร์เปิดแอปไม่ได้ (ขาดฟีเจอร์, ปิดการเก็บข้อมูล, โหลดไม่เสร็จใน 20 วิ, เครื่อง/สัญญาณอ่อน; กรณีเครื่องเก่าใช้ถ้อยคำตามธีมแอป "เครื่องนี้เก่าเกินไปแล้วน้า..." เตือนระวังมิจฉาชีพ พร้อมภาพประกอบ ข้อความสั้น ไม่มีขั้นตอนแก้) แทนการค้างที่ "กำลังโหลด..." — สคริปต์ ES5 inline ใน `<head>` (`src/lib/clientSupport.ts`), `AppLayout` ตั้ง `window.__naplabReady`, รายงานนับไม่ระบุตัวตนที่ `POST /api/client-issues` อ่านผ่าน `GET /api/monitor/client-issues`

## [Unreleased - 2026-12-09]

### Added
- [งวดที่ 1 - เอกสารออกแบบระบบและเกม (DITC-2212)](./wiki/tor/เตรียมส่งเบิกเงิน%20DITC/งวดที่%201%20-%20เอกสารออกแบบระบบและเกม%20(DITC-2212).md): เอกสารออกแบบระบบและเกมสำหรับส่งมอบงวดที่ 1 ตาม TOR : DITC/2212 และเอกสารเพิ่มเติมขอบเขตงาน — ตารางเทียบ TOR ข้อ 4.1 และเอกสารเพิ่มเติมข้อ 1–11, สถาปัตยกรรม, ฟังก์ชัน, การเข้าถึง, PDPA, การเก็บข้อมูล และเกมเฉพาะที่แสดงบนเว็บไซต์ (เกมเพื่อการเรียนรู้ G1/G16/G6/G3/G15/G17 + เกมสนุก G13/G18/G19/G20K) — ยังมีช่องที่ผู้รับจ้างต้องกรอก (ชื่อผู้รับจ้าง เลขสัญญา วันที่ ภาพหน้าจอ) และจุดปุ่ม "เปิดใน YouTube" ที่ต้องตรวจก่อนส่ง
- [design-g1](./gdd/design-g1.md): GDD ฉบับเต็มของ G1 เกมจริงหรือมั่ว (เขียนจากโค้ดที่ใช้งานจริง) — ลูปการเล่น, คลังโจทย์ 10 ข้อพร้อมเฉลย/จุดสังเกต/ชื่อผู้ส่ง, หน้าจอ (Figma `2065:7104`, `2065:7021`/`7033`), ตรรกะ "ไม่แน่ใจ", event log, ประวัติ และเรื่องที่ยังเปิด (ยังไม่มีปุ่มเสียงอ่านแม้มี `speakerText`, โจทย์ยังฝังในโค้ด)
- [design-g3](./gdd/design-g3.md): GDD ฉบับเต็มของ G3 เอไอ หรือ ของจริง — ลูปการเล่น, โครงสร้าง `g3-questions.json`, คลังภาพ 27 ภาพ (เอไอ 12 / ตัดต่อ 1 / จริง 14) พร้อมจุดสังเกต, หน้าจอ, ตรรกะคำตอบ, event log และเรื่องที่ยังเปิด: ป้าย `aiDisclosure` ยังไม่แสดงในการ์ดเฉลย (ขัดนโยบาย AI Content), ตอบ "ไม่แน่ใจ" กับภาพจริงนับเป็นถูกและแถบขึ้น "ถูกต้อง", alt ภาพเป็น "Question media"
- [01-mechanics](./gdd/01-mechanics.md) และ [index.md](./index.md): ลิงก์ไป GDD ของ G1/G3
- [FB-2026-12-09-ios15-support](./agile/feedback/FB-2026-12-09-ios15-support.md): บันทึกประเด็นการรองรับ iOS 15 — ขั้นต่ำปัจจุบัน iOS 16.4 / Chrome 111 (จาก Tailwind v4 + Next.js 16), ข้อความ "ต้องใช้ iOS 18.0" มาจาก Google Chrome ไม่ใช่แอปเรา, iOS 15.4+ น่าจะเล่นได้ด้วยการเพิ่ม `browserslist` บรรทัดเดียว (ยังไม่ทดสอบเครื่องจริง), iOS 15.0–15.3 ไม่รองรับ `@layer`; ทางเลือก A/B/C รอหารือ stakeholder
- [01-product-backlog](./agile/01-product-backlog.md): เพิ่มหัวข้อ "Client Feedback — รอบ 2026-12-09" (iOS 15, ⏸ รอหารือ stakeholder)

### Changed
- ตรวจเอกสารเกม (GDD) และเอกสารระบบเทียบกับโค้ด `development` (`0.31.2`) แล้วแก้ส่วนที่ไม่ตรง — ไม่แตะ [design-g14](./gdd/design-g14.md) (G14 เป็น legacy ไม่น่าจะกลับมาแสดง)
- [01-mechanics](./gdd/01-mechanics.md) v1.2: เพิ่มตาราง "สายการเล่นที่ใช้งานจริง" (สาย "รู้ทันสื่อ รู้ทันเอไอ" / "รู้ทันภัยหลอกลวงออนไลน์" / โหมดอิสระ / โหมดวิจัย / Dev Hub จาก `src/lib/flow.ts`), แก้ G1 (คลัง 10 สุ่ม 3, ปุ่ม จริง/ปลอม/ไม่แน่ใจ, ชื่อหน่วยงานผู้ส่ง), G2 (กลไกจริงคือแตะบล็อกจุดผิดสังเกต ไม่อยู่ในเมนูใด), G3 (ชื่อ "เอไอ หรือ ของจริง", คลัง 27 สุ่ม 5, ไม่มีการปัด), G6 (v2 ปุ่ม "กดตอบทันที"/"หยุดคิด" แทน Hotspot), ป้ายสถานะจริงของ G4–G12, เพิ่ม G15–G17, เกมสนุก G13/G18/G19/G20/G20K และต้นแบบ GP1/GP2/GP5; ส่วนรางวัลระบุว่าดาวเป็น 3 ดวงเสมอ (`TEMP_AWARDED_STARS`), กระดานคะแนนเฉพาะเกมสนุก และหน้า `/certificate` ไม่มีหน้าใดลิงก์มาแล้ว; เพิ่ม anchor คงที่ `#g1`…`#g17` แล้วแก้ลิงก์ใน [02-narrative](./gdd/02-narrative.md), [04-video-clips](./gdd/04-video-clips.md), [design-g6](./gdd/design-g6.md) (ลิงก์เดิมบางอันเสียอยู่แล้วและใช้เลขเกมเก่า G4↔G5)
- [design-g15](./gdd/design-g15-ai-chat.md): ปุ่ม "กดเพื่อไปต่อ" นับเวลาอ่าน 15 วิ แทนแถบเวลา (2026-11-27), หน้าสรุปบน `GameSolutionCard` (2026-11-16), event `reading_pause`/`reading_resume`/`reading_complete`, สถานะอยู่ในโหมดวิจัย + สาย "รู้ทันภัยหลอกลวงออนไลน์"
- [design-g13](./gdd/design-g13.md): popup ผลเกม `GameResultPopup` ทับฉาก, popup เก็บคะแนน/กรอกชื่อ/กระดานคะแนนซ้อนบนเกม, ปลายทางตาม `finishFunGame` (โหมดวิจัย → แบบประเมินหลังเรียน), บทฝึก/สกู๊ปแถม (2026-11-13), สถานะด่านสุดท้ายของโหมดวิจัย
- [design-g20](./gdd/design-g20-veggie-toss.md): ผักต้นถัดไปโยนขึ้นจากใต้จอ (`src/lib/g20PanToss.ts`, 2026-11-13), popup ผลเกมแทนหน้าผลงาน, popup เก็บคะแนน
- [design-g18](./gdd/design-g18-memory-pads.md) / [design-g19](./gdd/design-g19-fruit-match.md): popup ผลเกมแทนหน้าคะแนน; G19 อยู่ท้ายสาย "รู้ทันภัยหลอกลวงออนไลน์"
- G13/G18/G19/G20: ระบุว่าบรรทัด "สถิติดีที่สุด" ปิดไว้ (`SHOW_RESULT_BEST_SCORE = false`) และดาวที่บันทึกเป็น 3 ดวงเสมอ
- [design-g16](./gdd/design-g16-think-before-post.md) / [design-g17](./gdd/design-g17-scam-breaker.md): สถานะอยู่ในสายเนื้อเรื่อง/โหมดวิจัยแล้ว (เดิมเขียนว่าไม่อยู่)
- design-g4 ถึง g12 และ [AI Prompt Builder](./gdd/prototype/design-ai-prompt-builder.md): เพิ่มบรรทัด "การใช้งานจริง" (G4, G7–G11, GP1/GP2 = Dev Hub เท่านั้น; G5 = route ตรงไม่มีเมนู; G6 = ใช้งานจริง; G12 = มีโค้ดแต่ไม่ได้ต่อที่ไหน); ชื่อ G3 ใน [00-concept](./gdd/00-concept.md) และ [design-g4](./gdd/design-g4.md)
- [01-system-design](./software/01-system-design.md) v2.0: เขียนใหม่ตามระบบปัจจุบัน — proxy/โหมดแอป/cohort, สายบทเรียน, เกม, กระดานคะแนน, ระบบเสียง, แบบประเมินโหมดวิจัย, หน้า admin, การเรียกข้อมูลผ่าน Supabase API, env ของ Portainer; ตัด shadcn/ui, Phaser, Server Actions ที่ไม่ได้ใช้จริงออก
- [02-architecture](./software/02-architecture.md) v2.0: แก้ส่วนที่ยังบอกว่าใช้ `pg` Pool, ตัด shadcn/ui, รายการ API route ครบ (self-assessment, leaderboard, game-results, staff, admin, supabase proxy), proxy.ts, onboarding ไปแบบประเมิน/หน้าเลือกโหมด, หมายเหตุ pretest เดิมใช้เฉพาะกลุ่มทดสอบ, security (RLS + service role + admin auth), หัวข้อเทสต์ตามไฟล์จริง และ PWA/offline เท่าที่ทำจริง (ไม่มี IndexedDB/Toast/Phaser)
- [03-data-schema](./software/03-data-schema.md) v2.0: คอลัมน์ `sessions.app_mode` / `cohort_code` / `device_metadata`, การเข้าถึงผ่าน Supabase API + RPC, seed `game_id` ครบ G1–G20, ชุดแบบประเมิน `sa-v2`/`sa-v2-post`, `getActionLogAnalytics()` เรียก RPC
- [05-screen-design](./software/05-screen-design.md): หมายเหตุว่ากติกา "ทุกหน้าต้องเลื่อนได้" แทนหลัก "ไม่เลื่อนจอ" และโค้ดตัวอย่างข้อ 4, หน้า `/lessons` เป็นหน้าเลือกโหมด, กระดานคะแนนแบบ popup + ข้ามกรอกชื่อเมื่อมีโปรไฟล์, หน้าใบประกาศไม่มีทางเข้า, เพิ่มข้อ 3.9 การ์ดหัวข้อ / 3.10 แบบประเมิน / 3.11 popup ผลเกม
- [06-session-specification](./software/06-session-specification.md) v1.1: คุกกี้โหมด/cohort/staff, โครงสร้าง `naplab_ml_progress`, แถว session ที่ `ensureSession()` สร้างก่อน consent, device metadata (ทำแล้ว)
- [11-gameplay-log-table](./software/11-gameplay-log-table.md): ทำเครื่องหมายเป็นฉบับเก่า (เก็บไว้ ไม่ลบ) ให้ใช้ [13-gameplay-log-table](./software/13-gameplay-log-table.md) — ไฟล์ 13 เพิ่ม `app_mode`/`cohort_code` และชุด `sa-v2`
- [index.md](./index.md): อัปเดตคำอธิบายเอกสารเกมและเอกสารระบบที่แก้ เพิ่มลิงก์ gameplay log table ทั้งสองไฟล์
- [design-g6](./gdd/design-g6.md): สถานะเปลี่ยนจาก Draft เป็น ✅ Released — v2 (ระบบเลือกตอบกลับ) เป็นฉบับสุดท้ายที่อยู่ในเกมแล้ว
- บันทึกคำตัดสินของทีม (2026-12-09) ลงเอกสาร: (1) **เลิกใช้หน้าใบประกาศ `/certificate`** ไม่ทำทางเข้า — [01-mechanics](./gdd/01-mechanics.md), [01-system-design](./software/01-system-design.md), [04-application-flow](./software/04-application-flow.md), [05-screen-design](./software/05-screen-design.md); (2) **ให้ 3 ดาวทุกเกมไม่ว่าจะเล่นได้แค่ไหนเป็นความตั้งใจ** เพื่อให้กำลังใจผู้สูงอายุ — 01-mechanics, 01-system-design, 05-screen-design, design-g13/g15–g20; (3) **คงดีไซน์ popup ผลเกมสนุก** (ไม่แสดงบรรทัดสถิติดีที่สุด) — design-g13/g18/g19/g20, 05-screen-design; (4) **G12 หยุดที่ขั้น Draft/Prototype ไม่เปิดใช้** — 01-mechanics, [design-g12](./gdd/design-g12.md)

## [0.31.3] - 2026-12-09

### Changed
- `POST /api/action-logs` ใช้ write-behind buffer (`src/lib/actionLogBuffer.ts`): ตอบทันที แล้วเขียน `action_logs` เป็นชุดทุก 1 วินาที เพื่อรองรับผู้ใช้พร้อมกัน 160–170 คน — ผลทดสอบเดิมที่ 60 คน การเขียน log ช้าถึง p95 3 วินาที
- คำตอบแบบประเมิน pre/post และข้อมูลยินยอมยังเขียนตรงก่อนตอบกลับเหมือนเดิม
- log ที่ยังค้างในหน่วยความจำจะหายถ้า process หยุด (ปกติไม่เกินช่วง 1 วินาทีล่าสุด); ปิด buffer ได้ด้วย `ACTION_LOG_BUFFER=off` และปิดเองบน Vercel
- `POST /api/action-logs` ที่ไม่มี `event_name` ตอบ 400

## [Unreleased - 2026-12-08]

### Changed
- แบบประเมินตนเองก่อน/หลังเรียน (`src/app/self-assessment/[phase]/questions/page.tsx`): ปิดการสุ่มลำดับข้อ แสดงตามลำดับใน `src/data/self-assessment-items.json` — ก่อนเรียน `sa2-01` → `sa2-13`, หลังเรียนต่อท้ายด้วย `sa2-14` → `sa2-17`; ยังส่ง `item_order` / บันทึก `shown_position` เหมือนเดิม (ข้อมูลก่อนหน้านี้ยังเป็นลำดับสุ่ม); อัปเดต [09-research-pre-post-data-collection.md](./software/09-research-pre-post-data-collection.md), [10-research-pre-post-backend.md](./software/10-research-pre-post-backend.md) §6.2 (แถว "บนจอ" + หมายเหตุ `shown_position`), comment `sort_order` ใน `docs/supabase-schema.sql` และ e2e ให้ตรวจลำดับคงที่; ตรวจข้อความ 17 ข้อเทียบแบบสอบถามของทีมวิจัยแล้ว ลำดับตรงทุกข้อ (ต่างเฉพาะ `sa2-07` "ใด ๆ" ที่เว้นวรรคตามหลักราชบัณฑิตฯ — คงไว้)

## [Unreleased - 2026-12-07]

### Added
- `docs/gdd/diagrams/`: แผนภาพ draw.io + PNG 17 ชุด แทน Mermaid ทั้งหมดใน `docs/gdd/` — system flow ([00-concept](./gdd/00-concept.md)), user journey A/B ([05-user-journey](./gdd/05-user-journey.md)), split-path ([06-quiz-spec](./gdd/06-quiz-spec.md)), core gameplay loop ของ G4–G13 และ [AI Prompt Builder](./gdd/prototype/design-ai-prompt-builder.md), UI/logic layers ของ G12 และ hint system ของ G6; node/edge/label ครบตามต้นฉบับ (journey แสดงคะแนนความรู้สึกต่อขั้นและเน้นขั้นที่คะแนนต่ำสุด)
- `docs/wiki/deploy-camt/supabase-portainer-overview.drawio`: deployment diagram สำหรับ CAMT Portainer แทนกล่องข้อความ ASCII ใน runbook
- [supabase-single-entry-setup.md](./wiki/deploy-camt/supabase-single-entry-setup.md): ปรับเป็น runbook จากผล deploy จริงบน CAMT Portainer รวม custom images, no published ports, live probes, volume repair และ pre-cutover gate
- [supabase-portainer-deployment-plan.md](./agile/implementation_plan/supabase-portainer-deployment-plan.md): แผน 5 หน่วยงานสำหรับนำ Supabase self-hosted ขึ้น CAMT Portainer พร้อม security gate, backup/restore, smoke test, rollback และ dependency ระหว่างแต่ละหน่วย
- [camt-unified-stack-report.md](./agile/implementation_plan/camt-unified-stack-report.md): รายงานสรุปผลการพัฒนาและทดสอบ CAMT Unified Stack, Full-Stack Docker, `/admin/monitor`, `scripts/staff-admin.mjs`, และผล Smoke Test 10 ผู้ใช้โหมดวิจัย พร้อมภาพ/GIF หลักฐานใน `docs/agile/implementation_plan/evidence/`
- `scripts/staff-admin.mjs` และ `src/tests/unit/staff-admin-script.test.ts`: เครื่องมือ CLI สำหรับ Portainer Console (จัดการบัญชีเจ้าหน้าที่ `/admin`, ตรวจ/รัน migration DB, สรุปและล้างข้อมูลทดสอบ)
- `src/app/admin/monitor/page.tsx`, `src/app/api/admin/monitor/route.ts`, `src/components/admin/LiveMonitorDashboard.tsx`, `src/lib/adminMonitor.ts`: หน้าติดตามการใช้งานแบบเรียลไทม์พร้อมกราฟสำหรับเจ้าหน้าที่
- `docs/wiki/deploy-camt/gitlab-ci-variables.md`: คู่มือตั้งค่า GitLab CI/CD Variables, Portainer Env และ Docker Hub Visibility (`Public` vs `Private`)

### Changed
- `.gitlab-ci.yml`: pipeline รันเฉพาะ MR ที่เข้า `main` (next-build), การ push เข้า `main` (build + deploy production) และ tag `vX.Y.Z` — `development` และ branch อื่นไม่รัน pipeline แล้ว; ลบ job `docker:dev` / `deploy:dev` (เครื่อง dev ไม่ deploy อัตโนมัติ ให้ redeploy ใน Portainer เอง) และอัปเดต [gitlab-ci-variables.md](./wiki/deploy-camt/gitlab-ci-variables.md)
- ส่งมอบงาน: ย้าย user stories ทั้งหมดไป [archives/](./agile/user-stories/archives/) (รวม 117 ไฟล์ — `user-stories/` เหลือเฉพาะ `archives/`) โดยไม่แก้ Status ในไฟล์ (คงสถานะจริง ณ วันส่งมอบ เช่น In QA / Planned / Backlog) — ที่ปิดจริงก่อนย้าย: US-CF-48, US-CF-49 (Done, AC ครบ) และ US-GAME-13-R1 (superseded)
- แก้ลิงก์ที่เกี่ยวกับ user stories ทั่ว `docs/` ให้ชี้ตำแหน่งใหม่ รวมถึงลิงก์ภายใน stories ที่ถูก archive ไว้ก่อนหน้าแต่ไม่เคยปรับ path; `AGENT.md` → `AGENTS.md`; เหลือลิงก์ไปไฟล์ที่ไม่มีอยู่จริง 7 จุด (`sprint-backlog/sprint-08.md` ×6, `src/index.css` ×1)
- เพิ่มหมายเหตุการส่งมอบใน [index.md](./index.md) และ [01-product-backlog.md](./agile/01-product-backlog.md)
- ย้าย `_run.ps1`, `_deploy.ps1`, `_deploy.sh` ไป [scripts/dev/](../scripts/README.md) สคริปต์ย้ายไป root ของโปรเจคเองก่อนทำงาน จึงรันจากโฟลเดอร์ใดก็ได้
- จัด root ของโปรเจค: ย้าย `figma_export/` ไป [figma_export/](./figma_export/) ใต้ `docs/`, เลิก track `test-results/` (ผลรัน Playwright) และเพิ่มใน `.gitignore`, แก้ `CLAUDE.md` ให้ชี้ `AGENTS.md`
- จัด `scripts/` เป็นโฟลเดอร์ตามหน้าที่ `db/`, `export/`, `analytics/`, `content/` พร้อม [scripts/README.md](../scripts/README.md) แก้ import ในเทสต์, path ในสคริปต์ และคำสั่งในเอกสารปัจจุบันให้ตรง (`staff-admin.mjs` และ `supabase-keygen/` อยู่ที่เดิม)
- `docker/supabase-selfhost/Dockerfile`: build custom database และ Envoy images ที่รวม SQL/config ภายใน เพื่อลด bind-mount จาก Portainer Git checkout และให้ stack deploy ด้วย compose file เดียวได้
- `docker/supabase-selfhost/docker-compose.yml`: ใช้ image tags `naplabstudio/media-literacy-supabase-db:0.1.0` และ `naplabstudio/media-literacy-supabase-envoy:0.1.0` แทน relative host files
- `docker/supabase-selfhost/docker-compose.yml`: เปลี่ยน dependency gate จาก `service_healthy` เป็น `service_started` เพื่อไม่ให้ Portainer rollback ทั้ง stack ก่อนตรวจ log เมื่อ service หนึ่งยัง init อยู่ โดยคง healthchecks และ restart policy ไว้สำหรับการฟื้นตัว
- `docker/supabase-selfhost/docker-compose.yml`: เพิ่ม startup grace period และ retry 30 ครั้งให้ REST, Auth, Envoy, Postgres Meta และ Studio เช่นกัน หลัง Portainer พิสูจน์ว่า `db` ผ่านแล้วแต่ `rest` ยังถูกตัด unhealthy ภายใน 15 วินาที
- `docker/supabase-selfhost/docker-compose.yml`: เพิ่ม `start_period: 120s` และ retry 30 ครั้งสำหรับ Postgres healthcheck เพื่อไม่ให้ first-run schema initialization ถูกตัดเป็น unhealthy ก่อนสร้าง service ที่เหลือ
- นำ credential ของ Portainer ออกจาก `docs/wiki/deploy-camt/info.md` เปลี่ยนไฟล์เป็นคำแนะนำดึงค่าจาก password manager และเพิ่ม `/.signing/` ใน `.gitignore` เพื่อป้องกัน env config ใน clone ใหม่
- [camt-unified-stack-plan.md](./agile/implementation_plan/camt-unified-stack-plan.md): บันทึกหมายเหตุพฤติกรรม `?staff=1` vs `STAFF_MODE_PIN` เพื่อรอทีมพัฒนายืนยัน flow
- [supabase-single-entry-setup.md](./wiki/deploy-camt/supabase-single-entry-setup.md) และ `docker/Dockerfile`: แพ็ก `scripts/staff-admin.mjs` เข้า image และอัปเดตวิธีใช้งานผ่าน Portainer Console
- แบบประเมินตนเองก่อน/หลังเรียน: เปลี่ยนเป็นชุดคำถามใหม่ `sa-v2` (ก่อนเรียน 13 ข้อ) / `sa-v2-post` (หลังเรียน 17 ข้อ) ใน `src/data/self-assessment-items.json` — ปรับถ้อยคำทุกข้อ ("LINE" → "ไลน์", "AI" → "เอไอ" ฯลฯ) เรียงลำดับใหม่ และเพิ่มข้อ 13 (บอกผู้ดูแลกลุ่ม/คนในชุมชน) กับข้อ 17 (แอปใช้งานง่าย, หลังเรียนเท่านั้น); รหัสข้อใหม่ `sa2-01…sa2-17`; ชุด `sa-v1`/`sa-v1-post` แช่แข็งที่ `src/data/self-assessment-items-v1.json` และ server ยังรับเพื่อคิวออฟไลน์เก่า; เพิ่ม seed ใน `docs/supabase-schema.sql` — **ต้องรัน `scripts/migrate-self-assessment.cjs` ก่อน deploy**; ตารางเทียบข้อเก่า↔ใหม่ใน `docs/software/10-research-pre-post-backend.md` §6.2
- G6 แชทจำลอง LINE (`src/components/G6LineSimulation.jsx`): ลิงก์ท้ายการ์ดเฉลยเปลี่ยนจากโทรออก (`tel:`) เป็นเปิดเว็บไซต์ทางการในแท็บใหม่ — ตำรวจไซเบอร์ → https://www.thaipoliceonline.go.th/, อย. → https://www.fda.moph.go.th/; เบอร์สายด่วน (1441 / 1556) ยังแสดงในข้อความลิงก์; event `click_hotline` เพิ่ม field `url`; อัปเดต `docs/gdd/design-g6.md` ให้ตรง
- คลิปบทเรียน (`src/data/videos.json`): เปลี่ยนคลิป topic-1 เป็น `5w2QZZtBC8s`, topic-6 เป็น `6SajSQA-1Vo` (คลิปเดิมถูกปิดสาธารณะ), topic-3 ใช้ลิงก์ Shorts ของคลิปเดิม `sQbYRUQKJKI`

## [0.31.2] - 2026-12-07 (Docs Update)

### Changed
- [04 — Application Flow & Routing](./software/04-application-flow.md) (v1.7): อัปเดตตาราง Route Catalog ให้ครบทุกเส้นทางใน `src/app/` (`/consent/location`, `/lessons/[id]/section`, `/lessons/complete`, `/self-assessment/[phase]/*`, `/admin/*`), เพิ่มตาราง API Routes (`src/app/api/**`) และแนบภาพตัวอย่างหน้าจอแต่ละเส้นทาง (`docs/software/images/routes/*.png`) จากการทดสอบรันบน Docker

## [0.31.2] - 2026-12-04

### Changed
- `.env.example` ระบุเฉพาะตัวแปรที่เว็บต้องมี (URL, anon key, service role, `APP_MODE`) และคอมเมนต์ `DATABASE_URL` ไว้ เพราะโปรเซสเว็บไม่เปิดสาย Postgres แล้ว สายนี้เหลือให้สคริปต์ผู้ดูแล
- [13](./software/13-supabase-api-instead-of-pooler.md): บันทึกผลตรวจโฮสต์ `ml-research-app` — เขียนตารางได้เมื่อ `PGRST_JWT_SECRET` ของ container `rest` เป็น `JWT_SECRET` ชุดเดียวกับที่เซ็น anon key และ service role key ฟังก์ชัน RPC ทั้งหกยังไม่ได้ติดตั้ง

**Bump rationale:** ปรับตัวอย่าง env และสถานะเอกสารให้ตรงกับผลตรวจบนโฮสต์จริง ไม่เปลี่ยนพฤติกรรมที่ผู้เล่นเรียก — อัปเดต PATCH จาก `0.31.1` เป็น `0.31.2` ตามที่ผู้ใช้กำหนด

## [0.31.1] - 2026-12-04

### Changed
- เซิร์ฟเวอร์เว็บเลิกเปิดสาย Postgres (`DATABASE_URL`) แล้วเรียก Supabase API ทาง HTTPS ด้วย service role key ตาม [13](./software/13-supabase-api-instead-of-pooler.md) — ต้องรัน `scripts/migrate-supabase-api.cjs` บนฐานข้อมูลก่อน หน้า `/admin` เปิดเมื่อมี URL, anon key และ service role key
- อาร์กิวเมนต์ของฟังก์ชันทั้งหกชื่อ `req` ไม่ใช่ `payload` เพราะคอลัมน์ `action_logs.payload` จะบังอาร์กิวเมนต์ในฟังก์ชันภาษา SQL ทำให้ตัวกรองสถิติไม่ทำงาน

### Added
- [13 — เลิกต่อ Pooler แล้วใช้ Supabase API](./software/13-supabase-api-instead-of-pooler.md): รายการ route ที่ย้าย และฟังก์ชันในฐานข้อมูลที่เว็บเรียกผ่าน API
- เทสต์ `src/tests/unit/supabase-api.test.ts` เรียกฟังก์ชันความคืบหน้าบทเรียน กระดานคะแนน สถิติ action log และตัวเลขหน้า export บน PGlite

**Bump rationale:** เปลี่ยนทางที่เซิร์ฟเวอร์เขียนข้อมูล จากสาย pooler มาเป็น Supabase API รูปแบบ JSON ที่ผู้เล่นเรียกไม่เปลี่ยน — อัปเดต PATCH จาก `0.31.0` เป็น `0.31.1` ตามที่ผู้ใช้กำหนด

## [0.31.0] - 2026-12-04

### Changed
- โหมดวิจัย: ไม่เก็บคะแนนเกมสนุกเข้ากระดานคะแนนแล้ว — จบเกม G13, G18–G20K ไม่ขึ้น popup "ต้องการเก็บคะแนนหรือไม่?" และไม่เก็บ pending score; กด "จบเกม" แล้วไปที่เดียวกับปุ่ม "ไม่" (Flow → แบบทดสอบหลังเรียน/หน้าจบ, โหมดอิสระ → หน้าหมวดหมู่) ดาวยังบันทึกตามปกติ; log `leaderboard_save_skipped` (`reason: "research_mode"`) (`src/app/lessons/[id]/game/page.tsx`); โหมดปกติเหมือนเดิม; เพิ่ม e2e โหมดวิจัยใน `src/tests/e2e/fun-game-over-flow.spec.ts`; อัปเดต `docs/software/04-application-flow.md` §6
- โหมดวิจัย: หน้าที่ไม่มี top bar (หน้าแรก, หน้าเล่นเกมทุกเกม, กระดานคะแนนหลังเกม) มีปุ่ม ☰ ลอยมุมซ้ายบน (วงกลม 48px) เปิด drawer เมนูเดียวกับ ☰ ใน header; log `nav_open_drawer_floating` (`src/components/AppLayout.tsx`); โหมดปกติเหมือนเดิม; เพิ่ม e2e `src/tests/e2e/floating-menu.spec.ts`
- โหมดวิจัย: drawer เมนูมีกลุ่ม "สำหรับเจ้าหน้าที่" สองปุ่ม ไว้ช่วยผู้เล่นที่ติดอยู่ในเกม (บั๊ก/เล่นไม่ผ่าน) — แสดงทุกหน้า ยกเว้นหน้าลงทะเบียน (`/consent`, `/consent/location`) และหน้าแบบประเมินก่อน/หลังเรียน (`/self-assessment/*`, `/pretest`, `/posttest`); กดแล้วต้องยืนยันอีกครั้ง
  - "ข้ามขั้นตอนนี้" ใช้ handler เดียวกับปุ่ม DEV ข้าม ของแต่ละหน้า (หน้าเกม: จบเกมได้ดาวแล้วไปสเตปถัดไปเลย ไม่ขึ้น popup คะแนน/จบเกม — `useDevSkip` handler รับ `{ direct: true }`, ปุ่ม DEV ข้าม ยังขึ้น popup ตามเดิม) กดไม่ได้ในหน้าที่ไม่มีขั้นตอนให้ข้าม; log `staff_skip_step`
  - "ข้ามไปแบบประเมินหลังเรียน" บันทึก `currentStep: "post-test"` แล้วไป `/self-assessment/post` — กดได้เมื่อส่งแบบประเมินก่อนเรียนแล้วเท่านั้น; log `staff_skip_to_post_test`
  - `useDevSkip` (`src/lib/devSkip.ts`) ลงทะเบียน handler ทุก build แล้ว (ปุ่ม DEV ข้าม ยังซ่อนใน production ตาม `DEV_SKIP_ENABLED`); โหมดปกติเหมือนเดิม; เพิ่ม e2e ใน `src/tests/e2e/floating-menu.spec.ts`

**Bump rationale:** โหมดวิจัยเพิ่มความสามารถใหม่ (ปุ่ม ☰ ลอย, ปุ่มข้ามสำหรับเจ้าหน้าที่) และไม่เก็บคะแนนเข้ากระดานคะแนน — ไม่เปลี่ยน API/schema จึงอัปเดต MINOR จาก `0.30.9` เป็น `0.31.0` ตามที่ผู้ใช้กำหนด

## [0.30.9] - 2026-12-04

### Changed
- การตัดคำภาษาไทย (ทุกหน้า): คำประสมไม่ถูกตัดขึ้นบรรทัดใหม่กลางคำอีก (เช่น "ผู้ | อื่น", "ตัว | เอง", "ส่ง | ต่อ") ตามที่ลูกค้าขอ — `ThaiWordJoiner` (`src/components/ThaiWordJoiner.tsx`, `src/lib/thaiWordJoin.ts`) ใส่ U+2060 WORD JOINER ที่มองไม่เห็นในคำ 1,303 คำจาก `src/data/thai-no-break-words.json` ให้ข้อความบนจอหลัง hydrate และเมื่อข้อความเปลี่ยน; รายการคำสร้างด้วย `scripts/build-thai-no-break-words.mjs` (คำในพจนานุกรม PyThaiNLP `words_th.txt` (CC0) ที่ ICU แยก + คำเฉพาะของแอป เช่น รู้ทันสื่อ, จุดสังเกต, แชร์ต่อ, ไม่จริง, ไม่ถูกต้อง, กลุ่มไลน์); คำสั้นหลังเว้นวรรค (เช่น "ที่", "และ") ไม่ค้างท้ายบรรทัดอีก — ติดไปกับคำถัดไปจนต้นวลียาว ≥ 4 ตัวอักษร (ใช้ `Intl.Segmenter`; เบราว์เซอร์ที่ไม่มีจะข้ามกฎนี้); string ต้นฉบับ, เสียงอ่าน TTS และข้อมูลที่บันทึกไม่เปลี่ยน; ปิดเองใต้ Playwright เพื่อให้ e2e จับข้อความเดิมได้; กติกาเพิ่มใน `AGENT.md` (Typography)
- คำว่า "AI" ในข้อความที่แสดงในเกมเปลี่ยนเป็น "เอไอ" ทั้งหมด (144 จุด) — ชื่อเกม/บทเรียน (เช่น "ลองถาม เอไอ", "บทที่ 5: สังเกตสื่อจาก เอไอ"), คำอธิบาย/เฉลย/ป้ายแจ้ง "ภาพนี้สร้างด้วย เอไอ เพื่อการเรียนรู้", บทพูด TTS และชื่อคลิปใน `src/data/videos.json` (G3, G4, G13, G15, G16, G17, GP1, GP2, GP5, หน้าแรก, เกียรติบัตร, หน้าผู้ดำเนินกิจกรรม, dev hub); ไม่แก้ comment ในโค้ด, ชื่อไฟล์/ตัวแปร และชุดคำถามที่ปลดระวางแล้ว `self-assessment-items-v1.json`; เพิ่ม "เอไอ" ในรายการคำห้ามตัดบรรทัด

**Bump rationale:** ปรับการตัดบรรทัดข้อความภาษาไทยบนจอ และเปลี่ยนคำว่า "AI" เป็น "เอไอ" — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.8` เป็น `0.30.9` ตามที่ผู้ใช้กำหนด

## [0.30.8] - 2026-12-04

### Changed
- ไม้ยมก (ๆ): เว้นวรรคหน้าและหลังไม้ยมกในข้อความที่แสดงในเกมทุกหน้า ตามที่ลูกค้าขอ (เช่น "ใดๆ แม้ผู้โทร" → "ใด ๆ แม้ผู้โทร") — ข้อความในเกม G2, G4, G5, G7–G11, G15, G19, GP1, หน้าแบบทดสอบ, หน้ายินยอม, หน้าผู้ดำเนินกิจกรรม, บทพูดคลิปใน `src/data/videos.json` และ comment ในโค้ด; ท้ายประโยคหรือหน้าเครื่องหมายวรรคตอน ( `"` `)` `:` ) ไม่เติมวรรคหลัง; ไม่แก้ชุดคำถามที่ปลดระวางแล้ว `self-assessment-items-v1.json`
- G1 เช็คข่าวจริง/มั่ว (`G1FactCheck.jsx`, `NewsMessageView.jsx`): โจทย์รองรับ field `sender` แทนเบอร์สุ่มในหัวแชท — ข่าวโควิด 19 แสดงผู้ส่ง "กรมควบคุมโรค", ข่าวคณะแพทยศาสตร์ มช. แสดง "โรงพยาบาลสวนดอก", ข่าวสิทธิบัตรทอง 30 บาท แสดง "สำนักงานหลักประกันสุขภาพ"; ชื่อผู้ส่งที่ยาวเกินกรอบบนจอแคบจะถูกตัดเป็น … แทนการล้นกรอบ

**Bump rationale:** ปรับข้อความ (เว้นวรรคไม้ยมก) และชื่อผู้ส่งในหัวแชท G1 — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.7` เป็น `0.30.8` ตามที่ผู้ใช้กำหนด

## [0.30.7] - 2026-12-01

### Changed
- หน้าเลือกช่วงอายุ (`src/lib/ageOptions.ts`): เปลี่ยนป้าย "มากกว่าหรือเท่ากับ 80" เป็น "80 ขึ้นไป" — ความหมายเดิม (อายุ 80 ขึ้นไป), ค่าที่บันทึกยังเป็น `80+`

**Bump rationale:** เปลี่ยนเฉพาะป้ายช่วงอายุ 80 ขึ้นไป — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.6` เป็น `0.30.7` ตามที่ผู้ใช้กำหนด

## [0.30.6] - 2026-12-01

### Changed
- หน้าเลือกช่วงอายุ (`src/lib/ageOptions.ts`): เปลี่ยนป้ายให้ตรงกับค่าที่บันทึกลงฐานข้อมูล — "น้อยกว่า 50" (`under-50`), "50 ถึง 59" (`50-59`), "60 ถึง 69" (`60-69`), "70 ถึง 79" (`70-79`), "มากกว่าหรือเท่ากับ 80" (`80+`); แก้ปัญหาจาก 0.30.4 ที่อายุ 50 พอดีถูกบันทึกเป็น `under-50`

**Bump rationale:** แก้ป้ายช่วงอายุให้ตรงกับค่าที่บันทึก — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.5` เป็น `0.30.6` ตามที่ผู้ใช้กำหนด

## [0.30.5] - 2026-12-01

### Changed
- แบบประเมินตนเอง (`/self-assessment/[phase]/questions`): ปุ่มคะแนน 1–5 เอาขอบขาวรอบหน้าปุ่มออก ตาม Figma "Test without stroke" (Component 73 / 74, 2632:9374) — ขนาดปุ่มและเอฟเฟกต์กดเหมือนเดิม

**Bump rationale:** ปรับหน้าตาปุ่มคะแนนแบบประเมิน — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.4` เป็น `0.30.5` ตามที่ผู้ใช้กำหนด

## [0.30.4] - 2026-12-01

### Changed
- หน้าเลือกช่วงอายุ (`src/lib/ageOptions.ts`): เปลี่ยนป้ายเป็น "50 ลงไป", "51 ถึง 59", "60 ถึง 69", "70 ถึง 79", "80 ขึ้นไป" — ค่าที่บันทึก (`under-50`, `50-59`, `60-69`, `70-79`, `80+`) คงเดิม; หมายเหตุ: อายุ 50 พอดีตอนนี้จะเลือก "50 ลงไป" (`under-50`)

**Bump rationale:** เปลี่ยนเฉพาะป้ายช่วงอายุ — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.3` เป็น `0.30.4` ตามที่ผู้ใช้กำหนด

## [0.30.3] - 2026-12-01

### Added
- ตัวเลือกจังหวัด (`src/data/thailand-location.json`): เพิ่ม "ลำพูน" พร้อม 8 อำเภอ 51 ตำบล ให้ dropdown อำเภอ/ตำบลเลือกต่อได้

**Bump rationale:** เพิ่มข้อมูลจังหวัดลำพูนในตัวเลือกที่อยู่ — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.2` เป็น `0.30.3` ตามที่ผู้ใช้กำหนด

## [0.30.2] - 2026-11-27

### Changed
- G15 (ลองถาม AI): หลังถามครบ 3 ข้อ แถบเวลาอ่านถูกแทนด้วยปุ่ม "กดเพื่อไปต่อ" ที่มีแถบโหลดวิ่งในปุ่ม (`autoAdvanceMs` ของ `Button3D`, 15 วินาที `READING_MS`) — เต็มแถบแล้วไปหน้าสรุปเอง หรือกดก่อนก็ได้; แตะค้างหรือเลื่อนแชทยังหยุดเวลา (หยุดทั้งแถบและการไปต่ออัตโนมัติ); event ใหม่ `reading_complete` (`auto: true/false`)

**Bump rationale:** ปรับ UX ช่วงอ่านคำตอบท้าย G15 (ปุ่มไปต่ออัตโนมัติแทนแถบเวลา) — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.1` เป็น `0.30.2` ตามที่ผู้ใช้กำหนด

## [0.30.1] - 2026-11-26

### Added
- การ์ดหัวข้อ (`/lessons/<id>/section`, สายโหมดวิจัย): ปุ่ม "ต่อไป" มี cooldown 5 วินาทีตอนเข้าหน้า (`SECTION_CONTINUE_COOLDOWN_MS`) — ปุ่มกดไม่ได้ มีแถบโหลดวิ่งในปุ่ม และสีค่อย ๆ เปลี่ยนจากเทาเป็นสีปุ่มปกติจนเต็มแถบ (prop ใหม่ `cooldownMs` ของ `Button3D`, keyframes `button3dCooldownFace/Base` ใน `globals.css`); กดปุ่มแล้วขึ้น popup "ต้องการไปเล่นเกมต่อเลยหรือไม่?" ใช่ = เข้าเกม / ไม่ = อยู่หน้าเดิม (event `section_card_confirm_open` / `section_card_confirm_cancel`) — ข้อความยังเป็น placeholder
- `src/components/ConfirmPopup.tsx`: popup ถามใช่/ไม่ ที่ใช้ซ้ำได้ (แยกจาก `SaveScorePopup` ซึ่งตอนนี้เรียก `ConfirmPopup` แทน หน้าตา/การทำงานเหมือนเดิม)

### Fixed
- โหมดวิจัย: ผู้เล่นที่ออกกลางแบบประเมินก่อน/หลังเรียนแล้วกลับเข้ามา ถูกข้ามแบบประเมินไป (ก่อนเรียน: เข้าเกมเลย ข้อมูลก่อนเรียนไม่ถูกเก็บ; หลังเรียน: ต้องเล่น G13 ซ้ำก่อนถึงแบบประเมินเพราะ G13 ไม่บันทึกดาว) — `/lessons` ตัดสินจุดกลับเข้าผ่าน `researchResumeTarget()` ใน `src/lib/flow.ts`: ยังไม่ส่งแบบประเมินก่อนเรียน → `/self-assessment/pre`; เล่น G13 จบแล้ว (`currentStep` = `post-test` หรือค้างที่กระดานคะแนน G13) แต่ยังไม่ส่งหลังเรียน → `/self-assessment/post`; ส่งหลังเรียนแล้วแต่ยังไม่ผ่านหน้าจบ → `/lessons/complete`; ยิง event `research_resume`

**Bump rationale:** แก้บั๊กแบบประเมินก่อน/หลังเรียนถูกข้ามเมื่อออกแล้วกลับเข้ามา (ข้อมูลวิจัยหาย) และปรับปุ่ม "ต่อไป" ของการ์ดหัวข้อ (cooldown + popup ยืนยัน) — ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.30.0` เป็น `0.30.1` ตามที่ผู้ใช้กำหนด

## [0.30.0] - 2026-11-25

### Added
- รายการวิดีโอโหมดอิสระ: เพิ่มมิวสิควิดีโอ “หยุด คิด ถาม ทำ” เป็นคลิปแรก และ "ละครชุดรู้ทันสื่อ" EP.1–EP.6 ต่อท้าย (`src/data/videos.json`) — field ใหม่ `freeModeOnly: true` = คลิปเดี่ยวไม่มีเกมผูก แสดงเฉพาะโหมดอิสระ (`getFreeModeVideoIds()`) ไม่อยู่ในลำดับบทของ Facilitator (`getOrderedLessonIds()`)

- แบบประเมินหลังเรียน (โหมดวิจัย): เพิ่ม 3 ข้อประเมินกิจกรรม `sa-13` (ละครสั้น), `sa-14` (บทเรียนในเว็บแอป), `sa-15` (กิจกรรมพูดคุยแลกเปลี่ยน) — `"postOnly": true` ใน `src/data/self-assessment-items.json`; หลังเรียนส่งชุดใหม่ `sa-v1-post` (15 ข้อ สลับลำดับปนกับข้อเดิม นับรวมใน `post_total`) ก่อนเรียนยัง `sa-v1` (12 ข้อ); `SELF_ASSESSMENT_ITEM_SET` แยกเป็น `SELF_ASSESSMENT_ITEM_SET_BY_PHASE` + `selfAssessmentItemsFor(phase)`; `docs/supabase-schema.sql` เพิ่ม seed `sa-v1-post` และ view `self_assessment_pairs` จับคู่ข้ามชุดได้เมื่อชุดหลังเรียนมีทุกข้อของชุดก่อนเรียน (+ คอลัมน์ `post_item_set`); `export-self-assessment.cjs --shape=wide` และ `/admin/data-export` รวมคะแนนตามชุดของแต่ละแถว — **ต้องรัน `migrate-self-assessment.cjs` บน DB จริงก่อน deploy** ดู [10 ข้อ 6.1](./software/10-research-pre-post-backend.md#61-ชุดหลังเรียน-sa-v1-post-2026-11-25)

### Changed
- รายการวิดีโอโหมดอิสระ: การ์ดแบบใหม่ (`VideoCard` ใน `src/app/lessons/page.tsx`) — พื้นพาสเทล + ขอบล่างสีเข้มตามหมวด, ชื่อคลิปมุมบนซ้าย, ป้ายหมวดมุมล่างซ้ายพร้อมไอคอน — 3 หมวดใน `videoCategories` ของ `videos.json` (field `category` ต่อคลิป): มิวสิควิดีโอ (เขียว), รู้ทันสื่อ รู้ทันเอไอ (เหลือง), รู้ทันภัยหลอกลวงออนไลน์ (ม่วง); ภาพปกคอลัมน์ขวากรอบแนวตั้ง 9:16 ไม่ทับข้อความ — ครอปเฉพาะแถบกลางของภาพปก YouTube `hqdefault` (คลิปทั้งหมดเป็นแนวตั้ง ข้างๆ เป็นภาพเบลอสีเข้ม; คลิปแนวนอนในอนาคตให้ใส่ `thumbnail` แนวตั้งเอง); ละครชุดใช้ `lessonNum` "ละครสั้น EP.n" และ `clipIntro` เหลือแค่ชื่อตอน
- โหมดอิสระ: เปลี่ยนชื่อหมวด/หัวหน้า "เกมสนุก" เป็น "เกมสนุก ฝึกสมอง" — จอแคบ 320px หัวข้อตัดเป็น 2 บรรทัดตรงช่องว่าง เพื่อไม่บีบปุ่ม "กระดานคะแนน" ให้ต่ำกว่า 48px
- หน้าเลือกโหมด (`ModeCard` ใน `src/app/lessons/page.tsx`): เปลี่ยนชื่อการ์ด "เนื้อเรื่อง" เป็น "รู้ทันสื่อ รู้ทันเอไอ" (โหมดเนื้อเรื่องมีแต่เนื้อหาหมวดนี้) และเพิ่มการ์ด "รู้ทันภัยหลอกลวงออนไลน์" ระหว่างการ์ดนั้นกับ "อิสระ" — ชั่วคราวหน้าตาและการทำงานเหมือนการ์ด "รู้ทันสื่อ รู้ทันเอไอ" (เข้าโหมดเนื้อเรื่องเดิม); การ์ดเตี้ยลงจาก 256px เหลือ ~170px ให้ 3 ใบพอดีจอ 390×844 และทุกใบสูงเท่ากัน (grid `auto-rows-fr` ยืดตามใบที่สูงสุด) — เอาลูกศรฟ้าออก (ทั้งการ์ดเป็นปุ่มอยู่แล้ว), ภาพสูง 80px คงสัดส่วน/การครอปเดิมในคอลัมน์ภาพกว้างเท่ากันทุกใบ (ข้อความเริ่มแนวเดียวกัน), คอลัมน์ข้อความกว้างเต็มที่เหลือ, ชื่อโหมดตัดบรรทัดเฉพาะระหว่างกลุ่มคำ และใช้ `text-h3` บนจอแคบกว่า 375px
- **โหมดวิจัย: เปลี่ยนสายบทเรียนทั้งสาย** (`RESEARCH_FLOW_STEPS` ใน `src/lib/flow.ts`) — ไม่มีคลิปในเครื่องแล้ว (เล่นเป็นกลุ่ม ดูคลิป/เนื้อหาบนจอใหญ่ร่วมกัน): การ์ดหัวข้อ "รู้ทันสื่อ รู้ทันเอไอ" → G16 คิดก่อนโพสต์ → G3 เอไอหรือของจริง → G15 ลองถาม AI → การ์ดหัวข้อ "รู้ทันภัยหลอกลวงออนไลน์" → G1 เกมจริงหรือมั่ว → G6 เกมจำลองแชทไลน์ → G13 ต่อไอติม → (ถามเก็บคะแนน/กระดานคะแนน) → แบบประเมินหลังเรียน → หน้าจบ
  - หน้าใหม่ `/lessons/<id>/section` (การ์ดหัวข้อ, **placeholder**): เลย์เอาต์เดียวกับหน้าชื่อคลิป + ข้อความ "รับชมเนื้อหาบนจอใหญ่ร่วมกัน" ปุ่ม "ต่อไป" ไม่มี auto-advance; ไม่มีเพลงพื้นหลัง (เหมือนหน้าคลิป); log `section_card_view` / `section_card_continue`
  - สายที่เดินตามลำดับสเตปใช้เอนจินเดียวกัน (`nextFlowStep(track, kind, id)`, `isStepTrack`) — แทน `nextScamFlowStep`; `progress.flowTrack` เพิ่มค่า `"research"`
  - `/lessons` โหมดวิจัย resume ด้วย `firstIncompleteResearchStep()` (เกมแรกที่ยังไม่มีดาว — ถ้าเป็นเกมแรกของหัวข้อ เริ่มที่การ์ดหัวข้อ; G13 ไม่บันทึกดาว จึงนับว่าผ่านเมื่อทำแบบประเมินหลังเรียนแล้ว → เล่นทวนจากต้นสาย); หน้าแรก (`/`) โหมดวิจัยไป `/lessons` เสมอ (ไม่ resume เข้าหน้าคลิปแบบสายเดิม)
  - `finishFunGame` (ปุ่มจบบนกระดานคะแนน และปุ่ม "ไม่" ของ popup ถามเก็บคะแนน ซึ่งเปลี่ยนมาเรียกฟังก์ชันนี้): โหมดวิจัยที่ยังไม่ทำแบบประเมินหลังเรียน → `/self-assessment/post` ก่อนหน้าจบ
  - ⚠️ ยังไม่ได้แก้ data export: funnel `all_lessons_done` และคอลัมน์ `lessons_completed` นับบทที่ "ดูคลิป **และ** เล่นเกม" ครบตาม `FLOW_SEQUENCE` — สายใหม่ไม่มีคลิป จึงจะว่าง/0 สำหรับ session ใหม่ทุกคน (ต้องตกลงนิยามใหม่กับทีมวิจัย แล้ว deploy edge function)
- การ์ด "รู้ทันภัยหลอกลวงออนไลน์" มีสาย Flow ของตัวเองแล้ว (`SCAM_FLOW_STEPS` ใน `src/lib/flow.ts`): ละครสั้น EP.1 → G16 คิดก่อนโพสต์ → EP.5 → G15 ลองถาม AI → EP.6 → G17 โล่กันโกง → G19 เรียงผลไม้ → (ถามเก็บคะแนน/กระดานคะแนน) → หน้าจบคอร์ส — เก็บสายที่เล่นใน `progress.flowTrack` (`"online-scam"`; ไม่มีค่า = สายเดิม ซึ่งปุ่ม/หน้าแรก/โหมดวิจัยล้างค่าให้ทุกครั้งที่เข้าสายเดิม); หน้าคลิป/หน้าเกมไปสเตปถัดไปด้วย `nextScamFlowStep()`; EP.1/EP.5/EP.6 เปิด `showClipIntro` (หน้า "รับชมคลิป" + ชื่อตอน ก่อนเล่น เหมือนคลิปสายเดิม — เฉพาะโหมด Flow, โหมดอิสระเล่นคลิปเลย); เริ่มที่ EP.1 ทุกครั้ง (ยังไม่มี resume); เทสต์ `src/tests/unit/flow.test.ts`
- หน้าคลิป (`src/app/lessons/[id]/video/page.tsx`) เมื่อเข้ามาจากโหมดอิสระ: ปุ่ม "ข้าม" บน header (และปุ่มข้ามตอนคลิปโหลดช้า) เปลี่ยนเป็น "กลับ" (ไอคอนลูกศรซ้าย) และพากลับ **หน้ารายการวิดีโอ** แทนหน้าหมวดหมู่ — ผ่าน `/lessons?view=videos` (`LessonSelector` อ่านด้วย `useSearchParams` แล้วล้าง `?view=` ออกเมื่อออกจากหน้ารายการวิดีโอ); หน้าคลิปส่ง `mode: "back" | "skip"` ไปกับ event `videoSkipReady` ให้ `AppLayout` เลือกป้ายปุ่ม; โหมดเนื้อเรื่อง (Flow) ยังเป็น "ข้าม" ไปเกมของบทเหมือนเดิม; ปุ่ม "ดูจบแล้ว" หลังคลิปจบยังกลับหน้าหมวดหมู่เหมือนเดิม
- เมนู drawer: แสดงปุ่ม "รีเซ็ตข้อมูล" ในโหมดวิจัยด้วย (เดิมซ่อนตาม US-DATA-03) — รีเซ็ตแล้วได้ session ใหม่ จึงทำแบบประเมินก่อน/หลังเรียนซ้ำได้และรอบใหม่จะไม่มีคู่กับรอบเดิม; คิวคำตอบที่ยังไม่ sync (`naplab_ml_sa_pending`) ไม่ถูกล้าง

### Fixed
- `docs/supabase-schema.sql`: แก้ชื่อเกม G20 ใน seed ตาราง `game_id` จาก "ผักบุ้งลอยฟ้าช" (มี ช เกินท้าย) เป็น "ผักบุ้งลอยฟ้า" — ชื่อนี้แสดงที่หัวกระดานคะแนนของ G20/G20K; อัปเดตหมายเหตุใน [08 ข้อ 5.4](./software/08-leaderboard-add-game.md)

**Bump rationale:** เปลี่ยนสายบทเรียนโหมดวิจัยทั้งสาย (หน้าใหม่ `/lessons/<id>/section`), เพิ่มสาย Flow "รู้ทันภัยหลอกลวงออนไลน์", เพิ่มคลิปละคร/มิวสิควิดีโอ และชุดข้อประเมินหลังเรียน `sa-v1-post` (เพิ่มแถว seed ใน schema แบบ backward-compatible) — เป็นฟีเจอร์ใหม่โดยไม่ทำให้ของเดิมพัง จึงอัปเดต MINOR จาก `0.29.4` เป็น `0.30.0` ตามที่ผู้ใช้กำหนด

## [0.29.4] - 2026-11-20

### Changed
- กระดานคะแนนที่เปิดจากเมนูเกมสนุก (`LeaderboardPopup` โหมด browse): ไฮไลต์แถวของผู้เล่นปัจจุบันเป็นสีเหลือง (แถวคะแนนดีที่สุด, sticky ในรายการ หรือปักไว้ใต้รายการพร้อมอันดับจริงถ้าอยู่นอก top 10) เมื่อเครื่องมีโปรไฟล์ผู้เล่นที่เคยกรอกชื่อไว้ — ไม่บันทึกคะแนนใดๆ ในโหมดนี้; เพิ่มตัวเลือก `browseShowsPlayer` ใน `useLeaderboardBoard` (หน้า `?view=browse` ยังเหมือนเดิม)

**Bump rationale:** เพิ่มการแสดงผลฝั่ง UI โดยไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.29.3` เป็น `0.29.4` ตามที่ผู้ใช้กำหนด

## [0.29.3] - 2026-11-16

### Changed
- หน้าดึงข้อมูล `/admin/data-export`: ซ่อน checkbox "เฉพาะคนที่ทำแบบประเมินครบทั้งก่อนและหลังเรียน" ชั่วคราว เพราะติ๊กแล้ว Edge Function ตอบ 500 (น่าจะเพราะฐานข้อมูล Cloud ไม่มี view `self_assessment_pairs`) — ใช้คอลัมน์ `sa_has_pair` ใน `participants.csv` แทน; บันทึกอาการ/สาเหตุ/วิธีเปิดใหม่ไว้ที่ [12 ข้อ 14](./software/12-data-export-page.md#14-สิ่งที่ไม่ทำในรอบนี้)
- `POST /api/admin/export`: log สถานะ + `sb-request-id` ลง console เมื่อ Edge Function ตอบไม่สำเร็จ (เดิมส่ง 500 ต่อให้เบราว์เซอร์เงียบ ๆ ทำให้ Vercel ไม่มี log)

**Bump rationale:** ซ่อนตัวกรองที่ทำให้ดึงข้อมูลล้มเหลวและเพิ่ม log ฝั่ง server โดยไม่เปลี่ยน API/schema (API ยังรับ `self_assessment_pair_only` เหมือนเดิม) จึงอัปเดต PATCH จาก `0.29.2` เป็น `0.29.3` ตามที่ผู้ใช้กำหนด

## [0.29.2] - 2026-11-16

### Changed
- G15 ลองถาม AI: หน้าสรุปท้ายเกม (สิ่งที่ได้เรียนรู้ 3 เรื่อง) เปลี่ยนมาใช้ `GameSolutionCard` (แถบเขียว "ถามครบแล้ว" + การ์ดขอบเทา) และปุ่ม `Button3D` "กดเพื่อไปต่อ" ให้หน้าตาเหมือนหน้าเฉลยของเกมอื่น (เช่น G16) แทนการ์ด `premium-card` / ปุ่ม `btn-primary` สีเขียวอมฟ้าแบบเดิม — แต่ละข้อเป็นแถบพื้นเขียวอ่อนพร้อมไอคอนในวงกลมแบบรายการเหตุผลของ G16
- เมนู drawer (☰): ซ่อนปุ่ม "กระดานคะแนน" ชั่วคราว (flag `SHOW_DRAWER_LEADERBOARD` ใน `AppLayout.tsx`) — ปุ่มกระดานคะแนนบนหน้ารายการเกมสนุกยังใช้ได้ตามเดิม
- เกมเพื่อการเรียนรู้ (G1–G6, G15–G17 ฯลฯ ที่ไม่มีกระดานคะแนน): จบเกมแล้วแสดงคะแนน (เก่งมาก · ดาว · "ต่อไป") เป็น popup `LearningScorePopup` ทับหน้าเกม แบบเดียวกับ game-over popup ของเกมสนุก (ใช้ `GamePopupShell` + `Button3D` ร่วมกัน) แทนการเปลี่ยนไปหน้า `/lessons/:id/score` — ปลายทางหลังกด "ต่อไป" และ log `game_score_view` / `game_score_continue` เหมือนเดิม; route `/score` ยังอยู่เพื่อรองรับลิงก์เก่า แก้ [04-application-flow](./software/04-application-flow.md) และ [05-screen-design](./software/05-screen-design.md) ให้ตรง

**Bump rationale:** ปรับหน้าตา/การแสดงผล (popup คะแนนเกมเพื่อการเรียนรู้, ซ่อนปุ่มกระดานคะแนนในเมนูชั่วคราว, หน้าสรุป G15) โดยไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.29.1` เป็น `0.29.2` ตามที่ผู้ใช้กำหนด

## [0.29.1] - 2026-11-13

### Added
- ไอเดีย [US-CF-50-R1](./agile/user-stories/archives/US-CF-50-R1.md) ใน Product Backlog (Nice to Have): ตรวจชื่อซ้ำตอนลงทะเบียนชื่อครั้งแรกบนกระดานคะแนน ผ่านคำขอส่งคะแนนเดิม — บันทึกทางเลือก (ตรวจใน `POST /api/game-results` / ตาราง `players`) และประเด็นที่ต้องตัดสินใจ รอปรึกษา backend dev

### Changed
- G20 / G20K ผักบุ้งลอยฟ้า: ผักต้นถัดไปถูกโยนขึ้นมาจากใต้จอแล้วตกลงกระทะ (~1 วินาที, ระหว่างนี้ยังลากโยนไม่ได้) แทนการโผล่ในกระทะทันที — ถ้าโยนพลาด ผักโยนกลับขึ้นมาจากตำแหน่งที่ตกหายไปใต้จอ ถ้าลงถ้วย ต้นใหม่โยนขึ้นมาจากตำแหน่งสุ่มตามขอบล่าง (ฟิสิกส์อยู่ที่ `src/lib/g20PanToss.ts`); ช่วงฝึกเล่นและต้นสุดท้ายของรอบยังกลับกระทะทันทีเหมือนเดิม
- G13 ต่อไอติม: จบการฝึกเล่นแล้วสกู๊ปฝึกยังอยู่บนโคน (ไม่ถูกเด้งทิ้ง) และกด "เล่นอีกรอบ" จะเริ่มด้วยสกู๊ปแถม 1 ลูกบนโคน — สกู๊ปแถมนี้**ไม่นับเป็นคะแนน** (ความสูงเริ่มที่ 0 ชั้น, ความยาก/ตัวปล่อยที่ 2 คิดจากคะแนน) ถ้าโดนระเบิดจนสกู๊ปแถมหลุดก็หายไปเลย ไม่เพิ่มให้ใหม่; log `game_start` มี `free_scoops`
- เกมสนุกทุกเกม (G13, G18–G20K): กด "ใช่" ที่ "เก็บคะแนนไหม?" แล้วถ้าเครื่องมีโปรไฟล์ผู้เล่นอยู่แล้ว ข้าม popup กรอกชื่อไปกระดานคะแนนทันที (คะแนนบันทึกใต้ชื่อเดิม) — ถามชื่อเฉพาะตอนยังไม่มีโปรไฟล์ (เก็บคะแนนครั้งแรก / ล้างข้อมูลเบราว์เซอร์) ตาม [US-CF-50](./agile/user-stories/archives/US-CF-50.md); หน้า `?step=save` เดิมทำแบบเดียวกัน
- โหมดอิสระ › เกมสนุก: ซ่อน G20 รุ่นมีลูกศรเล็งชั่วคราว และใช้ G20K (เล็งด้วยจุดวิถีโยน ไม่มีลูกศรแรงโยน, lesson id `g20k`, log เป็น `game_id: "G20K"`) เป็นรุ่นหลักของ **"ผักบุ้งลอยฟ้า"** โดยถอดคำว่า `(ทดลอง)` ออกจากปุ่มเลือกเกมและหน้าแนะนำเกม (`GameIntro`) — กระดานคะแนนยังใช้ร่วมกับ `G20` เหมือนเดิม และ G20 เดิมยังเปิดทดสอบได้จาก `/dev/games`

**Bump rationale:** ปรับพฤติกรรมเกมสนุก (สกู๊ปแถมของ G13, การโยนผักขึ้นกระทะของ G20/G20K, ข้ามการกรอกชื่อเมื่อมีโปรไฟล์แล้ว) โดยไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.29.0` เป็น `0.29.1` ตามที่ผู้ใช้กำหนด

## [0.29.0] - 2026-11-11

### Added
- เกมต่อไอติม (G13) จบรอบแล้วแสดงผลเป็น popup ทับฉากเกมที่หยุดไว้ (Figma 3157:15331) — ถ้วยรางวัล คำชม ความสูงหอ ปุ่ม "จบเกม" / "เล่นอีกครั้ง" แทนการสลับไปหน้าสรุป (ทดลองเฉพาะ G13; G18–G20K ยังใช้หน้าสรุปเดิม)
- G13: กด "ใช่" ที่ "เก็บคะแนนไหม?" แล้วเปิด popup กรอกชื่อ และต่อด้วย popup กระดานคะแนน ซ้อนบนเกม (เฉพาะ popup บนสุดที่หรี่พื้นหลัง) แทนการไปหน้ากระดานคะแนน — G18–G20K ยังใช้หน้ากระดานคะแนน
- รันบน localhost (`localhost` / `127.0.0.1` / `::1`) กระดานคะแนนทุกเกมเก็บ/อ่านในเบราว์เซอร์ (`localLeaderboardService`) ไม่ส่งเข้า/ไม่ดึงจากฐานข้อมูล รวมถึงรายชื่อเกมใน popup เลือกเกม — เว็บที่ deploy ไม่เปลี่ยน; ชื่อเกม G13/G18–G20K ใส่ใน config ไว้แสดงเฉพาะกระดานในเครื่อง

### Changed
- popup กระดานคะแนนของ G13 ตามดีไซน์ Figma 3774:8834 (ปรับเพิ่มระหว่างรีวิว): การ์ดและปุ่ม "กดเพื่อเสร็จสิ้น" กว้างเท่าปุ่มไปต่อของเกม ปุ่มอยู่ตำแหน่งเดียวกับปุ่มไปต่อ การ์ดยืดสูงตามจอ; หัวการ์ดมีไอคอนเกม ชื่อเกมตัวใหญ่ "กระดานคะแนน" ตัวเล็ก; แถบหัวคอลัมน์และแถวผู้เล่นสูง 48px เว้น 8px เหรียญอันดับ 1–3 เป็น SVG (ตัดสายคล้องและห่วงออก); แถวของผู้เล่นเป็นสีเหลืองและติดขอบล่าง/บนของรายการเมื่อเลื่อนพ้นจอ (sticky) ทำให้รายการไม่ยืด/หดระหว่างเลื่อน — แถบเหลืองใต้รายการเหลือเฉพาะผู้เล่นที่อยู่นอก 10 อันดับ
- แยกแถวกระดานคะแนน (`LeaderboardRows`) และ logic บันทึก/โหลดกระดาน (`useLeaderboardBoard`) ออกจากหน้า leaderboard ให้หน้าและ popup ใช้ร่วมกัน — บันทึกคะแนนของรอบหนึ่งครั้งต่อ `attempt_uuid` แม้ effect จะรันซ้ำ

**Bump rationale:** เพิ่มความสามารถใหม่ (popup ผลเกม/กรอกชื่อ/กระดานคะแนนของ G13 และกระดานคะแนนในเครื่องบน localhost) โดยไม่เปลี่ยน API/schema จึงอัปเดต MINOR จาก `0.28.5` เป็น `0.29.0` ตามที่ผู้ใช้กำหนด

## [0.28.5] - 2026-11-10

### Changed
- หน้ากรอกชื่อและกระดานคะแนนที่มาต่อจากการเล่นเกม (`/lessons/<id>/leaderboard` ที่ไม่ใช่ `?view=browse`) ซ่อน top bar (☰ + โลโก้) เหมือนหน้าเกม — ออกจากหน้าได้ทางปุ่ม "กดเพื่อเสร็จสิ้น" เท่านั้น ส่วนการเปิดดูกระดานคะแนนเองจากเมนูยังแสดง header ตามปกติ
- รายการวิดีโอโหมดอิสระแสดงภาพปกของแต่ละคลิป: field `thumbnail` (ไม่บังคับ) ใน `videos.json` → ภาพปกจาก YouTube → ไอคอนวิดีโอกลาง เมื่อไม่มีหรือโหลดไม่ได้

### Fixed
- `/admin` ถูก prerender ตอน `next build` (ตอนนั้นยังไม่มี env Supabase เช่นใน Docker build) จนกลายเป็น 404 ถาวร — ตั้ง `dynamic = "force-dynamic"`

**Bump rationale:** ปรับ UI ของหน้าที่มีอยู่และแก้บั๊ก ไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.28.4` เป็น `0.28.5` ตามที่ผู้ใช้กำหนด

## [0.28.4] - 2026-11-06

### Fixed
- Edge Function `ml_functions` อนุญาตบัญชีที่เข้าสู่ระบบและไม่ใช่ anonymous ให้ดึงข้อมูลโดยไม่ต้องมี role ให้ตรงกับหน้าเว็บ — ต้อง deploy ฟังก์ชันใหม่ และปิดการสมัครเองใน Supabase Auth

**Bump rationale:** แก้การตรวจสิทธิ์ของฟังก์ชันดึงข้อมูลให้ตรงกับพฤติกรรมที่กำหนดไว้ จึงอัปเดต PATCH จาก `0.28.3` เป็น `0.28.4` ตามที่ผู้ใช้กำหนด

## [0.28.3] - 2026-11-06

### Changed
- หน้าดึงข้อมูลไม่สร้างตาราง `data_export_audit` อีกต่อไป — `POST /api/admin/export` ให้ Edge Function `ml_functions` (`supabase/functions/ml_functions/`) อ่านตารางที่มีอยู่แล้วแล้วส่งไฟล์กลับ ตั้ง `DATA_EXPORT_DIRECT=true` เมื่อยังไม่ได้รัน Edge Runtime คอลัมน์ `player_info.session_id` ยังต้อง migrate ก่อน deploy image ที่บันทึกคะแนนใหม่

### Added
- [wiki — Deploy Edge Function ดึงข้อมูล](./wiki/deploy-supabase-function.md): คำสั่ง `npx supabase functions deploy ml_functions` ที่ใช้ได้กับ CLI รุ่น 3 (ขึ้นบน Cloud โปรเจกต์ ML Project แล้ว 2026-11-06) รวมข้อที่ทำให้คำสั่งล้ม (`supabase` ไม่อยู่ใน PATH, ชื่อฟังก์ชัน, ธง `--remote=`), การตั้ง secret พอร์ต 5432, และทาง self-host 202/233
- เว็บเรียกฟังก์ชันนั้นจาก `POST /api/admin/export` เมื่อไม่ได้ตั้ง `DATA_EXPORT_DIRECT=true` และตั้ง `APP_MODE=research` เป็น secret ของฟังก์ชันบนโปรเจกต์ ML Project แล้ว

**Bump rationale:** เปลี่ยนทางเชื่อมต่อ backend ของหน้าดึงข้อมูลที่มีอยู่ (ผ่าน Edge Function `ml_functions` แทนการ query ในโปรเซส Next และเลิกใช้ตาราง audit) โดยหน้าเว็บ/รูปแบบไฟล์ที่ผู้ใช้เห็นเหมือนเดิม จึงอัปเดต PATCH จาก `0.28.2` เป็น `0.28.3` ตามที่ผู้ใช้กำหนด

## [0.28.2] - 2026-11-06

### Fixed
- หน้า `/admin/*` (ดึงข้อมูลเจ้าหน้าที่) เลื่อนลงไม่ได้ทั้งบนคอมและมือถือ — `<body>` ถูกล็อก `height: 100dvh; overflow: hidden` สำหรับแอปผู้เรียน ทำให้ส่วนที่ยาวเกินจอถูกตัด; ตอนนี้ wrapper ของ `/admin` ใน `AppLayout` เป็นพื้นที่เลื่อนเอง (`h-dvh overflow-y-auto` + `min-h-full`)

**Bump rationale:** แก้บั๊กของหน้าที่มีอยู่ ไม่มีความสามารถใหม่ จึงอัปเดต PATCH จาก `0.28.1` เป็น `0.28.2` ตามที่ผู้ใช้กำหนด

## [0.28.1] - 2026-11-06

### Changed
- หน้าดึงข้อมูล `/admin/data-export`: ตัดการตรวจ `app_metadata.role = data_exporter` ออก (quick fix — Supabase ยังไม่ได้กำหนด role) → ทุกบัญชีใน Supabase Auth ของเครื่องนั้นดึงข้อมูลได้ ยกเว้นเซสชัน anonymous — ⚠️ ต้องปิดการสมัครเองใน Supabase Auth ของทุกเครื่องที่เปิดหน้านี้ ([12 §5.2](./software/12-data-export-page.md#52-เจ้าหน้าที่เพิ่มบัญชีผู้ใช้-d4))

**Bump rationale:** ผ่อนเงื่อนไขการเข้าถึงของหน้าที่มีอยู่แล้ว ไม่มีความสามารถใหม่และไม่เปลี่ยน API/schema จึงอัปเดต PATCH จาก `0.28.0` เป็น `0.28.1` ตามที่ผู้ใช้กำหนด

## [0.28.0] - 2026-11-06

### Added
- เอกสาร [12 — หน้าดึงข้อมูล (Data Export)](./software/12-data-export-page.md): spec + แผนพัฒนาหน้า `/admin/data-export` (Supabase Auth + สิทธิ์ `app_metadata.role` — เจ้าหน้าที่สร้างบัญชีใน Studio; แต่ละเว็บดึงจาก DB ของตัวเองตาม `APP_MODE` — ปกติ → 202 (มี Leaderboard), วิจัย → 233 (มีแบบประเมินก่อน/หลัง), เจ้าหน้าที่ใช้ได้ทั้ง 2 เว็บ, ชุดที่เว็บนั้นไม่มีแสดงเป็น checkbox กดไม่ได้พร้อมหมายเหตุ; ข้อมูลรายคนรวมเป็น `participants.csv` 1 แถว/คน + ไฟล์แยก Event log / การใช้งานรายวัน-เดือน / Leaderboard; ดึงทุกคน/ราย session id; ตาราง audit) — ตัดสิน D1–D6 แล้ว 2026-11-06 (ตัดเพศออก, ไม่มีตัวกรองวันที่), ยังไม่แก้โค้ด; บันทึกข้อจำกัดที่พบ: `player_info` ไม่มี session id, รหัสผ่าน DB ฝังใน `scripts/export_logs.js`
- หน้าดึงข้อมูลเจ้าหน้าที่ `/admin/data-export` ตาม [12](./software/12-data-export-page.md) (🔍 In QA — ยังไม่ได้ทดสอบกับ Supabase Auth จริง): login ด้วย Supabase Auth ของเครื่องนั้น (`/admin/login`, cookie `httpOnly`, rate limit, ต้องมี `app_metadata.role = data_exporter`), `POST /api/admin/export` ส่งออก `participants.csv` (1 แถว/คน) + Event log / การใช้งานรายวัน-เดือน / Leaderboard เป็น `.csv` หรือ `.zip`, ตาราง `data_export_audit` — ปิดหน้า (404) เมื่อไม่ตั้ง env `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`
- คะแนน Leaderboard ใหม่บันทึก `player_info.session_id` (`session_link = exact`) และ event `leaderboard_score_saved` มี `attempt_uuid`; สคริปต์ `scripts/migrate-data-export.cjs` (**ต้องรันบน DB ทั้ง 202 และ 233 ก่อน deploy**) และ `scripts/backfill-leaderboard-session.cjs` (ผูกคะแนนเก่าแบบไม่กำกวม)
- อัปเกรด `@supabase/ssr` 0.5.2 → 0.12.7, `@supabase/supabase-js` 2.110.0 → 2.118.0 (pin เวอร์ชันตรง), เพิ่ม `fflate` 0.8.3

### Security
- เอา connection string + รหัสผ่าน DB ที่ฝังอยู่ออกจาก `scripts/export_logs.js` (ใช้ `DATABASE_URL` แทน), `.env.example` และ `docs/wiki/deploy-camt/docker-portainer-guide.md` — ⚠️ รหัสผ่านนั้นยังอยู่ใน git history: **ต้องเปลี่ยนรหัสผ่าน DB ที่ Supabase**

### Changed
- GitLab CI เหลือ 2 stage: `build` (`next-build`) → `deploy` (build + push container image ไป GitLab Container Registry แล้วเรียก Portainer webhook) — `development` และ `main` ได้ branch pipeline เสมอแม้มี MR เปิดอยู่ เพื่อให้ job push image ได้รัน (เดิม MR !1 ทำให้ไม่มี image `dev` ใหม่)

### Removed
- job `lint`, `typecheck`, `unit-test`, `e2e` และ `build-sonar` ออกจาก CI; ลบ `sonar-project.properties` เพราะโปรเจกต์ไม่ใช้ SonarQube แล้ว — ให้รัน lint / typecheck / test ในเครื่องก่อน push

**Bump rationale:** เพิ่มความสามารถใหม่ (หน้าดึงข้อมูลเจ้าหน้าที่ `/admin/data-export` + API `POST /api/admin/export`, ระบบ login ด้วย Supabase Auth, คอลัมน์ `player_info.session_id` และตาราง `data_export_audit`) โดยไม่ทำให้ของเดิมเสีย (client รุ่นเก่ายังบันทึกคะแนนได้) จึงอัปเดต MINOR จาก `0.27.1` เป็น `0.28.0` ตามที่ผู้ใช้กำหนด — ⚠️ ต้องรัน `scripts/migrate-data-export.cjs` บน DB ทั้ง 2 เครื่องก่อน deploy

## [0.27.1] - 2026-11-06

### Changed
- G17 โล่กันโกง เพิ่มความ "juicy": หางความเร็วหนาเท่าความสูงโล่ตลอดเส้น ยาว 0.25 วินาที (เดิม 0.1 วินาที บางกว่าโล่และเรียวลง) จางไปที่ปลาย; 🪄 โล่แยกมีแสงวาบเล็กๆ ที่โล่ทั้ง 3 อัน; ประกายไฟพุ่งออกจากจุดที่โล่ชนทุกครั้ง (ผนัง เพดาน แถบรับ บล็อก) — ถ้าเปิด reduced motion แค่กะพริบอยู่กับที่
- G17 🐢 ลดความเร็วได้ไม่ต่ำกว่าความเร็วเริ่มต้น (เดิมไม่ต่ำกว่าครึ่งหนึ่ง) — ลดได้แค่ส่วนที่เร่งขึ้นจากการเด้ง และไม่ดรอปถ้าโล่ยังเร็วเท่าตอนเริ่ม

**Bump rationale:** ปรับเอฟเฟกต์และสมดุลของเกมที่มีอยู่ ไม่มีของใหม่ที่เป็น API/ความสามารถใหม่ของระบบ จึงอัปเดต PATCH จาก `0.27.0` เป็น `0.27.1` ตามที่ผู้ใช้กำหนด

## [0.27.0] - 2026-11-04

### Added
- ระบบตัวอักษรหลักจาก Figma ([07-typography.md](./wiki/design/07-typography.md)): Noto Looped Thai ฟอนต์เดียวทั้งโครงการ + 10 text styles (Display, H1–H3, Body Large, Body, Button, Caption, Caption Underlined, Small Text) — utility `text-<style>` ตั้งขนาด + line height + น้ำหนักในตัว และ `gp-type-<style>` สำหรับเกมที่ย่อตามจอ (ไม่ต่ำกว่า 18px) ใน `globals.css`; ข้อยกเว้น (emoji, ตัวเลขคะแนนใหญ่, ของตกแต่งในภาพจำลองแอป, ข้อความ stage popup) ใส่ `data-type-exempt`
- เทสกันถอยหลัง: `typography-guard.test.ts` (อ่าน JSX — ห้ามขนาดตั้งเอง/`fontSize` inline/Mali นอก `StagePopup`) และ `typography.spec.ts` (หน้าแรก/ลงทะเบียน + 19 เกมใน dev hub ต้องเป็น Noto และขนาดอยู่ในชุด style)
- ปุ่มสลับโหมดปกติ/วิจัยใน drawer กลับมาชั่วคราวสำหรับทดสอบ (เฉพาะ dev build) — cookie `naplab_ml_dev_app_mode` override `APP_MODE` ทั้งใน layout และ `proxy.ts`

### Changed
- ฟอนต์: ตั้ง Noto ที่ `<html>` ครั้งเดียว — G2, G4, G5, G7–G11 ที่เคยแสดงฟอนต์ระบบของเครื่องตอนนี้เป็น Noto; Mali เหลือเฉพาะ `StagePopup` (ข้อความจบเกม G20/G20K ย้ายมาใช้ `StagePopup`)
- ทุกหน้า + เกม G1–G11, G13, G15–G20K ใช้ text styles: หน้าที่สร้างจาก Figma ขนาดเท่าเดิม; กล่องคำแนะนำระหว่างเล่นและเนื้อหาเปลี่ยนจากตัวหนาเป็น Regular; เกมเก่าที่ใช้ `clamp()` (เล็กสุด ~8–13px บนจอ 360px) ตอนนี้อย่างน้อย 18px — บางจอยาวขึ้นจนต้องเลื่อน; เมนูข้าง 17px → Button, เลขเวอร์ชัน 15px → Small Text
- `AGENT.md`: typography จาก Figma มาก่อนกติกาขนาดตัวอักษรเดิม; utility `text-*`/`gp-type-*` เป็นวิธีเดียวที่ถูก

### Removed
- ระบบปรับขนาดตัวอักษร 3 ระดับ (`data-size`, `--font-size-*`, การอ่าน cookie `naplab_ml_size`, prop `initialSize`) — UI ถูกซ่อนตั้งแต่ US-CF-01; ขนาดฐาน = Body 20px (`rem` เท่าเดิม); `.text-lead`, `.text-small-legacy`

### Not changed (legacy)
- G14 (iframe) ยังใช้ฟอนต์/ขนาดเดิมเพราะยังไม่ได้ใช้งาน; คอมโพเนนต์ที่ไม่มีหน้าใดใช้, ต้นแบบ GP และหน้า facilitator ไม่ได้ปรับ

**Bump rationale:** เพิ่มระบบตัวอักษรใหม่ทั้งโครงการ (utility `text-*` / `gp-type-*`, `data-type-exempt`, เทส guard) และปุ่มสลับโหมดสำหรับ dev — เป็นของใหม่ที่เข้ากันได้กับของเดิม ไม่มี API ที่ใช้อยู่เสีย จึงอัปเดต MINOR จาก `0.26.2` เป็น `0.27.0` ตามที่ผู้ใช้กำหนด

## [0.26.2] - 2026-11-03

### Changed
- เกมสนุกที่มีกระดานคะแนน (G13, G18–G20K): popup "ต้องการเก็บคะแนนหรือไม่?" กด **"ไม่"** แล้วไม่ไปกระดานคะแนนอีกต่อไป — ทิ้งคะแนนรอบนี้แล้วไปที่เดียวกับปุ่ม "กดเพื่อเสร็จสิ้น" บนกระดาน (โหมดอิสระ → หน้าหมวดหมู่ `/lessons`, Flow/G13 → `/lessons/complete`); "ใช่" เหมือนเดิม; อัปเดต [04](./software/04-application-flow.md), [05](./software/05-screen-design.md), [08](./software/08-leaderboard-add-game.md)
- G19 เรียงผลไม้ — เสียง: สลับ `tileSwap.mp3`, จับคู่ `tileMatched.ogg` เสียงสูงขึ้นทีละขั้น (บันไดเสียงเมเจอร์ สูงสุด 5 ขั้น) เมื่อจับคู่ได้ภายใน 3 วินาทีจากคู่ก่อนหน้า (รวมต่อ cascade) — ช้ากว่านั้นหรือมีการเกิด/ใช้ 🥤/🌟 คั่น เริ่มเสียงต่ำสุดใหม่; เกิด 🥤/🌟 เล่น `tilePowerUpCreated.wav` แทนเสียงจับคู่, ใช้ของพิเศษเล่น `tilePowerUpUsed.wav` (key เดิม `g19.tilePowerUp` แยกเป็น `g19.tilePowerUpCreated` / `g19.tilePowerUpUsed`); `audio.test.ts` อ่าน path ไฟล์จาก catalog แทนการเดาจากชื่อ key — ⚠️ `tileFall.wav` ยังไม่มีไฟล์ (เสียงผลไม้ตกเงียบ) และ `tilePowerUpUsed.wav` ใหญ่ 1.8 MB (96 kHz/24-bit) ควรแปลงเป็น MP3; อัปเดต [design-g19](./gdd/design-g19-fruit-match.md)
- G19: ช่องของพิเศษมีสีพื้นของตัวเอง — 🥤 ฟ้าอ่อน `#DDF2FF` ขอบ `#9CCFEF`, 🌟 เหลืองอ่อน `#FFF5C2` ขอบ `#E8C95C` (ผลไม้ปกติยังขาวขอบเทา)
- G17 โล่กันโกง: จอสั่นเมื่อลูกบอลชน (ขอบจอ < โล่ < กล่อง) ตาม mock `juicy_ball_bounce_game.html` — แรงสั่นสะสมได้ถึงเพดานแล้วค่อย ๆ หาย, สั่นเฉพาะพื้นที่เล่น (หัวเกม/toast นิ่งให้อ่านได้), ปิดเมื่อเปิด reduced motion; ไอเทม ↔️ โล่ค่อย ๆ ยืดออกสองข้าง 0.6 วิ พร้อมกรอบเหลืองกะพริบบอกขนาดใหม่ (hitbox เปลี่ยนทันที เปลี่ยนแค่การวาด)
- G18: ลดขนาดไฟล์ไอคอน `public/assets/icons/g18-simon.png` (1.5 MB → 1.0 MB)

**Bump rationale:** ปรับเสียงและหน้าตา G19 (เสียงชุดใหม่ + เสียงจับคู่ไล่ระดับตามคอมโบ, สีพื้นช่องของพิเศษ), เพิ่มลูกเล่นภาพ G17 (จอสั่น + โล่ยืด), ลดขนาดไอคอน G18 และเปลี่ยนปลายทางปุ่ม "ไม่" ของ popup เก็บคะแนนให้ข้ามกระดานคะแนน — ไม่มีฟีเจอร์หรือ API ใหม่ เป็นการปรับที่เข้ากันได้กับของเดิม จึงอัปเดต PATCH จาก `0.26.1` เป็น `0.26.2` ตามที่ผู้ใช้กำหนด

## [0.26.1] - 2026-11-02

### Changed
- G18 จำให้ขึ้นใจ: พื้นหลังหน้าเล่นใหม่ตาม mock `game-background.html` — ไล่สีฟ้าเทาอ่อน + สามเหลี่ยมเหลี่ยมโปร่ง ๆ, รูปทรงมันวาว (สามเหลี่ยม/ลูกบอล/ประกายดาว) ลอยขึ้นลงเบา ๆ และของตกแต่งที่มุมจอ (ห่วง หูฟัง กองการ์ด จอยเกม) — คอมโพเนนต์ `G18Background.tsx` + คลาส `.g18-bg*` ใน `globals.css` ขนาดตามกรอบเกม (container query) ไม่ใช่ขนาดหน้าต่าง, เปิด reduced motion แล้วรูปทรงหยุดนิ่ง, จอแนวนอนเตี้ย ๆ ซ่อนบางชิ้น; เป็นของตกแต่งอยู่หลังกระดาน กดไม่ได้ — ลบ `facet-bg.svg` (เบราว์เซอร์บางเครื่องยังแสดงร่างลายหินอ่อนเก่าที่แคชไว้ใต้ชื่อไฟล์เดิม)
- G18: กระดานสีเข้มที่ใส่ปุ่มสีทั้ง 4 มีเส้นขอบสีเข้มกว่า `#12121F` หนา 4px รอบกระดาน (อยู่นอกขอบ ไม่กินพื้นที่) — ตอนกระดานเป็นสีขาวเมื่อกดถูกครบ เส้นขอบนี้ยังคงสีเข้มเดิม
- G17 โล่กันโกง: เลิกใช้ pool ภาพของ G3 — คลังภาพชุดใหม่ของ G17 10 ภาพ `public/assets/g17/level/01–10.jpg` พร้อมเฉลย/คำอธิบายจุดสังเกตใหม่ใน `pictures` ของ `g17-levels.json` (7 ภาพ AI มี `aiDisclosure`, 3 ภาพถ่ายจริง) — ยังเล่นรอบละ 3 ด่าน สุ่มภาพด่านละ 1 ภาพไม่ซ้ำ; หน้า intro ตัดคำว่า "ภาพตัดต่อ" ออก (ไม่มีภาพตัดต่อในชุดนี้); อัปเดต [design-g17](./gdd/design-g17-scam-breaker.md)
- G15 ลองถาม AI: เปลี่ยนเนื้อหา placeholder เป็นชุดจริง 12 ข้อจากทีม (`g15-chat-items.json`, ภาพ `public/assets/g15-images/02–12` — ลบภาพเก่า `golden-shower-tree.jpg`, `lottery-ticket.jpg`) — ข้อ 06 แนบ SMS จำลองแทนภาพ (field ใหม่ `sms`, กล่องข้อความในฝั่งผู้ใช้); ยังเล่นรอบละ 3 คำถามเหมือนเดิม; อัปเดต [design-g15](./gdd/design-g15-ai-chat.md)

**Bump rationale:** ปรับหน้าตา G18 (พื้นหลังหน้าเล่นใหม่ + เส้นขอบกระดาน) และเปลี่ยนเนื้อหา placeholder ของ G15 (คำถาม 12 ข้อจากทีม) และ G17 (คลังภาพ 10 ภาพของตัวเอง) เป็นเนื้อหาจริง — ไม่มีฟีเจอร์หรือ API ใหม่ เป็นการปรับเนื้อหา/หน้าตาที่เข้ากันได้กับของเดิม จึงอัปเดต PATCH จาก `0.26.0` เป็น `0.26.1` ตามที่ผู้ใช้กำหนด

## [0.26.0] - 2026-11-02

### Added
- ระบบเสียง: **ซ่อนปุ่มควบคุมเสียงไว้ก่อน** (หัวข้อ "เสียง" ใน drawer ☰ และปุ่มเปิด/ปิดเสียงในเกม) ด้วย `AUDIO_CONTROLS_ENABLED = false` ใน `src/lib/audio/audioSettings.ts` จนกว่าทีมจะตัดสินว่าจะให้ผู้เล่นปิดเสียงได้ไหม ([11 ข้อ 6.7 / 12.8](./software/11-audio-system.md)) — ระหว่างปิดใช้ค่าเสียงเริ่มต้นเสมอ ไม่อ่านค่าที่เคยบันทึกในเครื่อง; E2E ของปุ่ม 2 เคส skip ตามค่านี้ + เคสใหม่ตรวจว่าไม่มีปุ่ม
- ระบบเสียงกลางระบบเดียวทั้งแอปตาม [11 — Audio System](./software/11-audio-system.md) (🔍 In QA): `howler@2.2.4` + wrapper `src/lib/audio/` (`audioEngine` / `audioCatalog` / `audioSettings` / `audioMath` / `useAudio` / `speech`) และ `AudioProvider` ใน `src/app/layout.tsx` — ช่อง BGM/SFX แยกเปิด-ปิด/ความดัง, BGM ตาม route + crossfade (ยังไม่มีไฟล์เพลง → เงียบจนกว่าจะเพิ่มใน catalog), ไม่โหลดไฟล์เสียงก่อนแตะจอครั้งแรก/บนหน้าคลิป, หยุดเสียงเมื่อสลับแอป, เน็ตช้า/Data Saver ไม่โหลด BGM เอง; SFX ใน G13 (รับไอติม/รับคู่/ระเบิด — รวมช่วงสอนเล่น), G17 (ชนแถบ/ชนขอบจอซ้าย-ขวา-บนเบากว่าเล็กน้อย/แตกกล่อง/ไอเทม), G19 (สลับ/จับคู่/ตก/ของพิเศษ), G20 + G20K (ลากเล็งแบบวน/โยน/ลงจาน/พลาด) โหลดตอนเข้าเกม, unload 60 วิหลังออกจากเกม; G18 ใช้ `audio.playTone` แทน `AudioContext` ของตัวเอง; TTS ของ G2/G4/G5/G9/G10/G12/QuizScreen ย้ายไปใช้ `speak()` ที่หรี่ BGM ระหว่างอ่าน, GP5 หรี่ BGM ตอนเปิดเสียงคลิป; ปุ่มเปิด/ปิดเสียงเกม (ไอคอน + "เปิด"/"ปิด") ใน `GameStageHeader` และมุมซ้ายบน `GameIntro`, หัวข้อ "เสียง" ใน drawer ☰ (drawer เลื่อนได้), ปุ่มรีเซ็ตล้างค่าเสียงด้วย, log `audio_setting_change`; `next.config.ts`: `public/audio/` ไม่ precache + runtime cache เสียง 64 ไฟล์/30 วัน + `Cache-Control: immutable` สำหรับ `/audio/*`; `proxy.ts` ไม่วิ่งกับ `/audio/`; unit test `audio.test.ts` (40 เคส) + E2E `audio.spec.ts` (5 เคส); อัปเดต `AGENT.md` (กติกาเสียงผ่าน `src/lib/audio` เท่านั้น), GDD G18/G19/G20, สถานะ feedback FB-2026-07-31 ข้อ 11
- เอกสาร [`docs/software/11-audio-system.md`](./software/11-audio-system.md) (🔍 In QA — ดูบรรทัดบน): สเปก + แผนการทำระบบเสียงกลางระบบเดียวทั้งแอป — ใช้ **Howler.js** (`howler@2.2.4`) + wrapper singleton บาง ๆ (`src/lib/audio/`) ที่เพิ่มสิ่งที่ Howler ไม่มี: 2 ช่อง BGM/SFX (volume/mute แยก), BGM เลือกตาม route พร้อม crossfade (หน้าคลิป/แบบทดสอบเงียบ), SFX กันยิงถี่ (`maxVoices`/`minIntervalMs`); BGM ใช้โหมด Web Audio (`html5: false`) เพราะ iOS fade โหมด HTML5 ไม่ได้ → กำหนด BGM เป็น loop สั้น 45–75 วิ + `unload()` เพลงที่ไม่ใช้; ปลดล็อกเสียงด้วย `autoUnlock` ของ Howler, หัวข้อ optimize (ข้อ 10): budget ที่ต้องวัดก่อน merge, ตัด `public/audio/` ออกจาก precache ของ PWA + runtime cache 64 ไฟล์/30 วัน + `Cache-Control` immutable, ลำดับโหลด (idle / หน้า intro เกม / ไม่โหลดบนหน้าคลิป), โหมดประหยัดเน็ต, BGM mono, SFX → MP3, unload SFX เมื่อออกจากเกม, hot path `playSfx` ไม่ setState/log + เพดาน 12 voices, ปิดเพลง = pause ให้ context suspend ได้, หยุดเมื่อสลับแอป, หรี่ BGM ตอน TTS/วิดีโอ, ค่าตั้งเก็บ localStorage + cookie, ปุ่มใน drawer/หน้าเกม, guideline ไฟล์เสียง (MP3, ใส่เวอร์ชันในชื่อไฟล์เพราะ PWA CacheFirst), งานแก้ร่วม (`proxy.ts` matcher, ย้าย `AudioContext` ของ G18) แผน 6 เฟส + open decisions + QA matrix

**Bump rationale:** เพิ่มระบบเสียงกลางระบบเดียวทั้งแอป (ช่อง BGM/SFX บน Howler.js) พร้อมเสียงเอฟเฟกต์ในเกม G13, G17, G19, G20/G20K, ย้ายเสียงโทน G18 และเสียงอ่านโจทย์ทุกเกมมาใช้ระบบเดียวกัน — เป็นฟีเจอร์ใหม่ที่ผู้เล่นได้ยินและเข้ากันได้กับของเดิม จึงอัปเดต MINOR จาก `0.25.0` เป็น `0.26.0` ตามที่ผู้ใช้กำหนด

## [0.25.0] - 2026-10-28

### Added
- G19 เรียงผลไม้: ฉากโต๊ะไม้มองจากด้านบน — พื้นหลังลายไม้แผ่น (`wood-bg.svg`), แจกันดอกไม้มุมซ้ายบน (`flower-vase.svg`), จานเปล่ามุมขวาล่าง (`plate.svg`) และเขียงไม้เอียงเข้ามาจากซ้ายล่าง (`cutting-board.svg`) — เป็นของตกแต่งอยู่หลังกระดาน กดไม่ได้ ไม่ทำให้เกิด scroll
- G19: ตะกร้าสานมองจากด้านบนรองใต้กระดาน (ขอบลายสาน + พื้นด้านในลายสานเข้ม + หูหิ้ว 2 ข้าง ตาม mock `candy_crush12.html`) — จอแคบกระดานเล็กลงเล็กน้อยให้หูตะกร้าไม่ล้นจอ (จอ 360px: 312 → 301px, ช่องยังเกิน 48px)
- G18 จำให้ขึ้นใจ: พื้นหลังหน้าเล่นเป็นลายเหลี่ยมสามเหลี่ยมโทนเทาอ่อน (`facet-bg.svg`) + แสงสว่างนุ่ม ๆ หลังกระดาน

### Changed
- G19: ภาพผลไม้เป็น PNG ชุดใหม่ (แอปเปิล แตงโม องุ่น กล้วย ส้ม) และของพิเศษ 🥤 น้ำปั่น / 🌟 มะเฟือง ใช้ภาพ `soda.png` / `star.png` แทน emoji; ลบ SVG ผลไม้ชุดเดิม
- G19: ช่องผลไม้ตาม Figma (node 3416:15496) — พื้นขาว ขอบเทา `#D9D9D9` 2px + ขอบล่าง 2px ทุกช่อง (เดิมแต่ละผลไม้มีสีพื้น/ขอบของตัวเอง), ผลไม้ใหญ่ขึ้นเป็น ~52px
- G17 โล่กันโกง: ใช้ไอคอนเกม `g17-breaker.png` ในรายการ "เกมเพื่อการเรียนรู้" และหน้า intro (เดิมใช้ไอคอนหมวด `edu-game.png` / ไอคอนโล่)

**Bump rationale:** ปรับหน้าตาเกม G17–G19 (ฉากโต๊ะและตะกร้าของ G19, ภาพผลไม้/ช่องใหม่, พื้นหลัง G18, ไอคอน G17) เป็นการเปลี่ยนที่ผู้เล่นเห็นได้แต่เข้ากันได้กับของเดิม จึงอัปเดต MINOR จาก `0.24.0` เป็น `0.25.0` ตามที่ผู้ใช้กำหนด

## [0.24.0] - 2026-10-28

### Added
- Frontend แบบทดสอบก่อน/หลังเรียน โหมดวิจัย (US-DATA-03 Task-10…14, 19 ตาม [10 ข้อ 9](./software/10-research-pre-post-backend.md#9-คู่มือต่องาน-frontend-สำหรับ-dev--ai-agent-ที่มาทำต่อ)): หน้าคำถามส่งคำตอบผ่าน `selfAssessmentService.submit()` (ไม่ await, `startedAt`, dev skip → `is_dev_skip`, กันกดซ้ำ, prefetch หน้าจบไว้ให้ส่งตอนออฟไลน์ได้) และ event `self_assessment_submitted` มี `submission_uuid`/`is_dev_skip`; `AppLayout` import service ให้คิว sync ทุกหน้า + ซ่อนปุ่ม "รีเซ็ตข้อมูล" ในโหมดวิจัย; pre/post ทำได้อย่างละครั้ง (hook `useSelfAssessmentDoneGuard` ที่หน้า intro/questions, ข้าม pre หลัง consent, ข้าม post เมื่อจบ Flow ซ้ำ → `/lessons/complete`); ตัดเส้นทาง `/pretest`/`/posttest` และ guard `isTestingGroup` ใน `proxy.ts` เมื่อ `APP_MODE=research`; E2E `src/tests/e2e/self-assessment.spec.ts` 7 เคส + `E2E_BASE_URL` ใน `playwright.config.ts`
- Backend แบบทดสอบก่อน/หลังเรียน (US-DATA-03 Task-02, 04–09, 15–18): `POST /api/self-assessment` (zod + ตรวจชุดข้อครบ, บันทึก submission + คำตอบ 12 แถวใน transaction เดียว, 201 / 200 duplicate `same_submission`·`phase_already_done` / 400 / 500) และ `GET /api/self-assessment?session_id=` (คืนแค่ `{ pre, post }`); `src/lib/selfAssessmentStore.ts`, `src/lib/sessionRows.ts` (`ensureSessionRow` ใช้ร่วมกับ `/api/action-logs`, `/api/page-views`), `SELF_ASSESSMENT_ITEM_SET` + `findItemSetProblem()`; ฝั่ง client `apiClient.saveSelfAssessment()` / `getSelfAssessmentStatus()` / `ApiHttpError` และ `selfAssessmentService` (คิว `naplab_ml_sa_pending` localStorage + cookie ไม่ทิ้งข้อมูล, sync อัตโนมัติ, `hasCompleted()`); สคริปต์ `migrate-self-assessment.cjs`, `backfill-self-assessment.cjs` (dry run / `--apply`), `export-self-assessment.cjs` (long / wide / items); unit test 28 เคสบน schema จริงด้วย PGlite (เพิ่ม devDependency `@electric-sql/pglite`)
- เอกสาร [`docs/software/10-research-pre-post-backend.md`](./software/10-research-pre-post-backend.md): design ของ backend ข้างบน (สัญญา API, กติกาคิว, สคริปต์, สถานะ deploy, วิธีเปลี่ยนชุดคำถาม, test) + คู่มือต่องาน frontend ทีละไฟล์ (AppLayout, หน้าคำถาม, guard ทำครั้งเดียว, ตัดเส้นทาง `/pretest`, E2E); ลิงก์จาก `docs/index.md` และ `AGENT.md`
- เอกสารสเปก [`docs/software/09-research-pre-post-data-collection.md`](./software/09-research-pre-post-data-collection.md): การเก็บข้อมูลแบบทดสอบก่อน/หลังเรียน (self-assessment) ในโหมดวิจัย — สภาพปัจจุบัน (คำตอบอยู่แค่ใน progress ของเครื่อง + `action_logs`) และข้อจำกัด, ตารางใหม่ `self_assessment_submissions` + view วิเคราะห์, `POST /api/self-assessment` (ใช้ pattern `attempt_uuid`/zod จาก `game-results`), คิวส่งใหม่ใน `progressService` ที่ไม่ทิ้งข้อมูล, สคริปต์ backfill/export, ความเสี่ยงการจับคู่ pre↔post และ checklist งาน — บันทึกคำตัดสินของทีม (2026-10-28): ซ่อนปุ่ม reset ในโหมดวิจัย, โหมดวิจัยใช้เฉพาะแบบ Likert (ตัดเส้นทาง `/pretest` และ guard `isTestingGroup` ใน `proxy.ts`), pre-test และ post-test ทำได้อย่างละครั้งเดียวต่อ session (guard ฝั่ง client + partial unique index `(session_id, phase)`) และเพิ่มหัวข้อ 5.4 กติกาผูกคำตอบกับรหัสข้อเมื่อสลับลำดับ
- User Story [`US-DATA-03`](./agile/user-stories/archives/US-DATA-03.md): เก็บผลแบบทดสอบก่อน/หลังเรียน (โหมดวิจัย) ขึ้นฐานข้อมูล — แตกงานจากสเปก 09 เป็น Task-DATA03-00…20 (เรื่องที่ต้องตัดสินก่อนเริ่ม, DB, server, client, สคริปต์, test, เอกสาร) รวมข้อแก้ DDL จากการตรวจ DB self-host 2026-10-28 (view ต้อง `security_invoker` + REVOKE เพราะ default privilege ให้ anon, FK `ON DELETE RESTRICT`, CHECK `answers`/`item_order`) และความต่างระหว่าง `supabase-schema.sql` กับ DB จริง; ลิงก์จาก Product Backlog (Should Have), Sprint 06 และสเปก 09 ข้อ 10
- `docs/supabase-schema.sql`: schema เก็บผลแบบทดสอบก่อน/หลังเรียน (ออกแบบใหม่ 2026-10-28) — ใช้ `sessions`/`action_logs` เดิม + ตารางใหม่ `self_assessment_item_sets`, `self_assessment_items` (seed `sa-v1` จาก `src/data/self-assessment-items.json`), `self_assessment_submissions`, `self_assessment_answers` (1 แถวต่อข้อ, CHECK 1–5, FK รหัสข้อ/ชุดคำถาม, `shown_position`) และ view `self_assessment_primary` / `self_assessment_scores` / `self_assessment_pairs` (`security_invoker` + REVOKE จาก anon/authenticated)

### Changed
- `scripts/migrate-self-assessment.cjs`: หาบล็อก self-assessment ใน `docs/supabase-schema.sql` เจอแม้ไฟล์เป็น CRLF (checkout บน Windows) — เดิม throw "block not found" และ unit test สคริปต์ล้มบน Windows
- DB self-host `100.75.146.233`: backfill คำตอบแบบทดสอบก่อน/หลังเรียน 5 ชุด (60 คำตอบ, 2 คู่ pre↔post) จาก `action_logs.payload` เข้า `self_assessment_submissions` / `self_assessment_answers` (`source='backfill'`) — `action_logs` ไม่ถูกแก้ (US-DATA-03 Task-15)
- `docs/supabase-schema.sql`: ส่วนตารางเดิมแก้ให้ตรงกับ DB self-host จริง (`100.75.225.202`, `100.75.146.233`) — ลำดับคอลัมน์ตาม DB, ตัด `ON DELETE CASCADE` / `ON UPDATE CASCADE`, ตัด `UNIQUE (session_id, test_type)` ของ `quiz_attempts` และ `UNIQUE` ของ `game_id.name`, ตัด index `idx_*` ที่ DB ไม่มี, เปิด RLS ทุกตาราง (แทน REVOKE เฉพาะสองตาราง) — เทียบโครงสร้างอัตโนมัติแล้วตรงทุกคอลัมน์/constraint/index/RLS (US-DATA-03 Task-00b)
- [03 — Data Schema](./software/03-data-schema.md) v1.9: เพิ่มหัวข้อ "ข้อมูลส่วนบุคคลเก็บที่ไหนบ้าง" (DB + cookie/localStorage, รวมชื่อบนใบประกาศที่ไปอยู่ใน `action_logs.payload`, คอลัมน์ GPS ที่ไม่ถูกใช้, IP ที่ไม่ลง DB), เพิ่มตาราง `self_assessment_*`, แก้คำอธิบาย `action_logs.created_at` เป็นเวลา server
- สเปก 09: ข้อ 9.4 ใช้ข้อความ consent เดิม + ลิงก์รายการข้อมูลส่วนบุคคล, ข้อ 9.5 ใช้แนวทางเดิม, นอกขอบเขตเพิ่ม "ข้อมูลเกมแบบละเอียด" (รอบนี้ทำเฉพาะ pre/post) — US-DATA-03 ปิด Task-00b/00d/00e/03
- สเปก 09 ข้อ 5–6, 8, 10–11: เปลี่ยนจากเก็บคำตอบเป็น JSONB ก้อนเดียวเป็นตารางคำตอบรายข้อ, FK `sessions` เป็น `RESTRICT`, เพิ่ม `source_log_id`/`client_meta` สำหรับ backfill, API บันทึก submission + คำตอบใน transaction เดียว, export แบบยาวอ่านจาก `self_assessment_answers`; สถานะเอกสารเป็น 🏗 In Progress — US-DATA-03 ปิด Task-00a/00c/01
- DB self-host `100.75.146.233` (โหมดวิจัย): สร้างตาราง/view/seed ข้างบนด้วย migration `create_self_assessment_tables` (2026-10-28) — ตรวจแล้วมี 4 ตาราง + 3 view, seed `sa-v1` 12 ข้อ, RLS เปิด และ anon/authenticated ไม่มีสิทธิ์ select; ยังไม่แตะ Supabase หลัก (cloud) และ `100.75.225.202`

**Bump rationale:** เพิ่มความสามารถใหม่ — เก็บผลแบบทดสอบก่อน/หลังเรียน (โหมดวิจัย) ลงตารางเฉพาะในฐานข้อมูล (API + คิวฝั่ง client ที่ไม่ทิ้งข้อมูล + สคริปต์ migrate/backfill/export) และต่อหน้าจอ (ทำได้อย่างละครั้ง, ซ่อนปุ่มรีเซ็ต, ตัดเส้นทางแบบทดสอบปรนัยเก่าในโหมดวิจัย) ตาม US-DATA-03 จึงอัปเดต MINOR จาก `0.23.1` เป็น `0.24.0` ตามที่ผู้ใช้กำหนด

## [0.23.1] - 2026-10-27

### Added
- G13 ต่อไอติม: กล่องชนสำหรับทดสอบ (เฉพาะ dev / dev hub) — ปุ่ม "กล่องชน" ในพื้นที่เล่น หรือเปิดด้วย `?hitbox=1` แสดงพื้นที่รับไอติม (เขียว) / พื้นที่โดนระเบิด (แดงเส้นประ) และจุดล่างของของที่ตกที่ใช้เช็คชนจริง (ทึบเมื่ออยู่ในพื้นที่) — วาดจาก `getCatchZone` ตัวเดียวกับการเช็คชน
- กระดานคะแนน: ไอคอนเกมหน้าชื่อเกม (ขนาด ~24px ข้างชื่อเกม 20px, จัดกึ่งกลางพร้อมชื่อเป็นก้อนเดียว) ใช้ `icon` เดียวกับเมนูเลือกเกม

### Changed
- G13 ต่อไอติม: พื้นที่รับของเหลือตั้งแต่กลางลูกบนสุดถึงยอดลูกบนสุด (กรวยว่าง = ขอบปากกรวยเหมือนเดิม) — รับลูกใหม่แล้วยอดขยับขึ้นทันที ขอบล่างค่อยๆ เลื่อนจากกลางลูกเดิมขึ้นไปกลางลูกใหม่ (~0.6 วินาที) และลงทันทีเมื่อโดนระเบิด (แทนพื้นที่ที่ยืดจากใต้ขอบปากกรวยของ 0.22.1)

**Bump rationale:** ปรับพื้นที่รับของ G13 + เครื่องมือทดสอบ + ไอคอนบนกระดานคะแนน ต่อจาก 0.23.0 จึงอัปเดต PATCH จาก `0.23.0` เป็น `0.23.1` ตามที่ผู้ใช้กำหนด

## [0.23.0] - 2026-10-27

### Added
- เอกสารแผน [`docs/agile/implementation_plan/archives/fun-game-viewport-scaling-plan.md`](./agile/implementation_plan/archives/fun-game-viewport-scaling-plan.md): ระบบปรับขนาดเกมสนุก (G13, G18–G20, G20K) ตามพื้นที่จอจริง — วิเคราะห์ขนาด viewport จาก log ภาคสนาม (median มือถือ 384 × 666, ใน LINE สูง 636, กว้าง 320 px 11%), สถานะแต่ละเกม, ทางเลือกที่พิจารณา, ขั้นตอน S0–S6 และไฟล์ที่ต้องแก้
- ระบบปรับขนาดเกมสนุกตามจอ (ทำตามแผนข้างบน ทางเลือก C): `src/lib/gameViewport.ts` + `useStageScale` — ตัวคูณ `s = clamp(min(w/388, h/844), 0.6, 1)` จากขนาด root ของเกม (อ้างอิง iPhone 12 Pro, จอใหญ่ไม่ขยาย) ตั้ง `--gp-s`/`--gp-t` แบบต่อเนื่อง, log `game_viewport` ครั้งเดียวต่อการเปิดเกม (ขนาดจอ, dpr, `s`, `text_zoom`) และกล่องค่าดีบักเมื่อเปิดด้วย `?vpdebug=1`
- Test: `src/tests/unit/gameViewport.test.ts`, `src/tests/e2e/fun-game-viewport.spec.ts` (5 เกม × 5 ขนาดจอจาก log ภาคสนาม)

### Changed
- G13 ต่อไอติม: โลกของเกมเป็นหน่วยเวที (px จอ ÷ `s`) — บนจอเล็ก/จอเตี้ยใน LINE กรวย ไอติม ระเบิด ลูกศร/มือบทฝึก ย่อตามสัดส่วนแทนที่จะกินจอ (บน iPhone 12 Pro หน้าตาเท่าเดิม); ตัวเลข +1/−2 ไม่ต่ำกว่า 20px บนจอ; หัวการ์ดเวลา/ความสูงย่อตามจอได้แล้ว (เดิมไม่อยู่ใต้ `.gp-compact`)
- G19 เรียงผลไม้: ขนาดกระดานวัดจากพื้นที่ใต้หัวการ์ดจริง 264–352px (เดิม `min(352px, 56dvh)`)
- G18 / G19 / G20 / G20K: หัวการ์ดและหน้าสรุปย่อแบบต่อเนื่องตามจอ; G20/G20K ใช้ `fitStage`/`toStage` กลาง (ผลเท่าเดิม)
- `AGENT.md`: เพิ่มกติกาเกมสนุกต้องใช้ `useStageScale` ห้ามวาดสไปรต์เป็น px ตายตัว; design doc G13/G18/G19/G20 เพิ่มหัวข้อการปรับขนาดตามจอ

**Bump rationale:** เพิ่มระบบใหม่ (ปรับขนาดเกมสนุกทั้ง 5 เกมตามจอ + event log `game_viewport`) ต่อจาก 0.22.1 จึงอัปเดต MINOR จาก `0.22.1` เป็น `0.23.0` ตามที่ผู้ใช้กำหนด

**หมายเหตุ:** โค้ดส่วน G13 ของระบบนี้ถูก commit ไปพร้อม `afef380` (0.22.1) ซึ่ง import `src/lib/gameViewport.ts` / `useStageScale.ts` ที่ยังไม่ได้ commit — 0.22.1 จึง build ไม่ผ่าน; ไฟล์ที่ขาดเข้ามาใน `aa2df7f` (0.23.0) ให้ใช้ 0.23.0 แทน 0.22.1

## [0.22.1] - 2026-10-27

### Changed
- G13 ต่อไอติม: พื้นที่รับของไม่เลื่อนขึ้นตามลูกไอติมลูกใหม่ แต่ยืดจากใต้ขอบปากกรวยขึ้นไปถึงยอดลูกบนสุด (กรวยว่าง = ขอบปากกรวย) — ระเบิดและไอติมของบทฝึกใช้พื้นที่เดียวกัน (บันทึกย้อนหลัง: commit `12ef488` ไม่ได้เพิ่มหัวข้อนี้ไว้)

## [0.22.0] - 2026-10-27

### Changed
- หน้าแนะนำเกม G1 / G3 / G6 / G13: ใช้รูปแบบเดียวกับเกมสนุก (G18–G20) — พื้นขาว + `gp-compact` ย่อตามจอเล็ก; G13 เลิกใช้พื้นไล่สีฟ้า-ส้ม และแยกข้อความเป็นวัตถุประสงค์ ("ลากกรวยไอติมเพื่อรับลูกไอติมให้ได้สูงที่สุด") + กติกา ("หลบลูกระเบิด ภายในเวลาที่กำหนด")
- หน้าเลือกรูปแบบการเรียนรู้ (`/lessons`): เลิกตัดบรรทัดเองทั้งหัวข้อ "โปรดเลือกรูปแบบการเรียนรู้ของคุณ" และคำอธิบายการ์ด — ขึ้นบรรทัดใหม่ตามความกว้างกล่อง (หัวข้อกว้างเท่าการ์ด 352px, คำอธิบายในคอลัมน์ 148px); คำอธิบายโหมดเนื้อเรื่องใหม่ "เรียนรู้ตามลำดับขั้นตอนเนื้อหาเข้าใจง่าย"
- กระดานคะแนน: เอาไอคอนถ้วยรางวัลออก หัวข้อและกระดานเลื่อนขึ้น; ชื่อเกมห่างจากหัวข้อ "กระดานคะแนน" และแถบสีม่วงเท่ากัน (8px)

**Bump rationale:** ปรับ UI หลายหน้าจอ (หน้าแนะนำเกม 4 เกม, หน้าเลือกโหมด, กระดานคะแนน) ต่อจาก 0.21.1 จึงอัปเดต MINOR จาก `0.21.1` เป็น `0.22.0` ตามที่ผู้ใช้กำหนด

## [0.21.1] - 2026-10-27

### Changed
- G20 / G20K ผักบุ้งลอยฟ้า: เปลี่ยนภาพผักจากไอคอนบรอกโคลีชั่วคราว (`broccoli.svg`) เป็นภาพผัดผักบุ้ง `public/images/games/veggie.png` (กรอบภาพใหญ่ขึ้น 1.5 เท่าเป็น 162 หน่วย คงสัดส่วนภาพ ฟิสิกส์เท่าเดิม; วาดต่ำลง 16 หน่วยให้โคนผักจมในกระทะ และตัดภาพตามรูปชามตอนลงชามไม่ให้ล้นออกด้านข้าง — แทนภาพผักบุ้งมัดยางแดง `morning-glory.svg` ที่ใช้ชั่วคราว) และอัปเดต `docs/gdd/design-g20-veggie-toss.md`

## [0.21.0] - 2026-10-22

### Added
- G17 โล่กันโกง: กล่องที่แตกจะแตกกระจายเป็นเศษรูปทรงสุ่ม (แบบกระจกร้าว) ที่ยังเป็นส่วนของภาพประจำด่าน กระเด็นออก หมุน ร่วง และจางหายไป (เห็นชัด 0.25–0.4 วินาที แล้วจาง 0.1–0.25 วินาที) — หน้าผ่านด่านรอให้เศษของกล่องสุดท้ายหายก่อน; ถ้าเครื่องตั้ง "ลดการเคลื่อนไหว" เศษจะจางอยู่กับที่
- G17: โล่กะพริบสลับขนาดเก่า/ใหม่เมื่อเก็บ 🍄 และมีหางจาง ๆ ตามหลังโล่ที่กำลังเคลื่อนที่ (ยาวขึ้นเมื่อโล่เร็วขึ้น)
- G17: ของช่วยใหม่ ↔️ แถบรับยาวขึ้น (×1.3 ต่อชิ้น สูงสุด 2 เท่า และไม่เกิน 50% ของความกว้างจอ)

### Changed
- G17: กล่องที่มีของช่วยถูกกำหนดตอนสร้างกำแพง ด้วยการสุ่มแบบ seed จากวันที่เริ่มเล่น (เวลาไทย) + ด่าน รูปแบบ `DD-MM-YYYY-LV-X` — ผู้เล่นทุกคนเจอกล่องของช่วยตำแหน่งเดียวกันในวันเดียวกัน; จำนวนของช่วยแต่ละชนิดต่อด่านกำหนดใน `src/data/g17-levels.json` (`items`) — LV1: 🪄 4, 🍄 2, 🐢 3, ↔️ 1 · LV2: 🪄 3, 🍄 1, 🐢 2, ↔️ 1 · LV3: 🪄 4, 🍄 1, 🐢 1, ↔️ 1 (เลิกใช้โอกาสดรอป 25% แบบสุ่ม)
- G17: ของช่วยจะดรอปเฉพาะเมื่อเก็บแล้วมีผลจริง (นับรวมของที่กำลังร่วงอยู่), ไม่ซ้ำชนิดกับชิ้นก่อนหน้า และชนิดนั้นยังไม่ครบจำนวนของด่าน — ถ้าไม่ผ่าน จะสลับเป็นชนิดอื่นที่ผ่าน (สุ่มด้วย seed เดียวกัน) หรือไม่ดรอปเลย; log `enter_level` เพิ่ม `seed` และจำนวนกล่องของช่วย

### Fixed
- G18 จำให้ขึ้นใจ: บนจอเตี้ย ปุ่มสีล้นออกนอกกระดาน — กระดานคำนวณขนาดจากพื้นที่ที่เหลือจริง (เช็คความสูงก่อน แล้วความกว้าง) คงเป็นสี่เหลี่ยมจัตุรัส และ padding/ช่องห่าง/มุมโค้ง/ความนูนของปุ่มย่อตามกระดาน; ต่ำกว่า 200px จะเลื่อนดูได้แทน

**Bump rationale:** เพิ่มฟีเจอร์ใหม่ใน G17 (เอฟเฟกต์กล่องแตก, เอฟเฟกต์โล่, ของช่วย ↔️, ระบบของช่วยแบบ seed รายวัน) และแก้บั๊กกระดาน G18 ต่อจาก 0.20.6 จึงอัปเดต MINOR จาก `0.20.6` เป็น `0.21.0` ตามที่ผู้ใช้กำหนด

## [0.20.6] - 2026-10-21

### Changed
- Leaderboard G18, G19, G20, G20K ย้ายจากกระดานในเครื่อง (localStorage) ไปใช้ฐานข้อมูล (`POST /api/game-results` / `GET /api/leaderboard`): ย้าย config เข้า `LEADERBOARD_GAMES` (ชื่อเกมดึงจาก `game_id`), เพิ่ม `MAX_SCORE_BY_GID` (G18 100, G19 20,000, G20 15), เพิ่ม G18–G20 ในเมนูเลือกเกม — G20K ใช้ `gid: "G20"` จึงแชร์กระดานเดียวกับ G20 และไม่มีรายการแยกในเมนู; คะแนนเก่าในเครื่อง (`naplab_ml_local_leaderboard`) ไม่ถูกย้ายไป DB
- `handleFinishGame` (`src/app/lessons/[id]/game/page.tsx`) เปิด popup เก็บคะแนนให้ทุกเกมที่มี config และส่ง `score` (เดิมเฉพาะ `localOnly`) · ปุ่ม "กดเพื่อเสร็จสิ้น" บนหน้ากระดานแสดงทุกครั้งที่ไม่ใช่โหมด browse (เดิมเฉพาะ G13/`localOnly`)
- อัปเดต `docs/software/08-leaderboard-add-game.md` (ตารางสถานะ, ข้อ 5.7 หลายรุ่นใช้กระดานเดียว), `docs/gdd/design-g20-veggie-toss.md` (G20K), `docs/software/04-application-flow.md`
- `docs/supabase-schema.sql`: seed ตาราง `game_id` เพิ่ม G15–G20 (ลองถามเอไอ, คิดก่อนโพสต์, โล่กันโกง, จำให้ขึ้นใจ, เรียงผลไม้, ผักบุ้งลอยฟ้าช) และแก้ชื่อ G13 จาก "ต่อไอติมรู้ทันสื่อ" เป็น "ต่อไอติมฝึกสมอง" ให้ตรงกับ Supabase หลัก
- เปลี่ยนชื่อเกม G13 เป็น "ต่อไอติมฝึกสมอง" ในเอกสารที่ยังใช้งาน (`docs/index.md`, product backlog, user stories US-GAME-13/13-R1, US-CF-13/14, US-FLOW-01, `docs/gdd/design-g13.md`, `docs/software/03-data-schema.md`, `docs/software/05-screen-design.md`, research-dev-summary) — ไม่แตะ `archives/` และรายงานรายสัปดาห์ย้อนหลัง

### Added
- `docs/software/08-leaderboard-add-game.md`: คู่มือเพิ่มเกมเข้า Leaderboard สำหรับ dev/AI agent — flow คะแนนจากเกมถึง DB, ตารางสถานะรายเกม, checklist ย้ายเกม localOnly (G18–G20) ไป DB และเพิ่มเกมใหม่ (รวมจุดที่ยังเขียนเช็ค G13 ตรงๆ ในหน้าเกม/หน้ากระดาน), ข้อควรระวัง, query ตรวจ DB และวิธีทดสอบ — ลิงก์จาก `docs/index.md` และ `AGENT.md`

**Bump rationale:** ย้าย Leaderboard ของ G18, G19, G20, G20K จากกระดานในเครื่องไปใช้ฐานข้อมูล (G20K แชร์กระดานกับ G20) พร้อมเอกสารคู่มือเพิ่มเกมเข้า Leaderboard ต่อจาก 0.20.5 จึงอัปเดต PATCH จาก `0.20.5` เป็น `0.20.6` ตามที่ผู้ใช้กำหนด

## [0.20.5] - 2026-10-21

### Changed
- ไอคอนเกมใหม่ใน `public/assets/icons/` แทนไอคอนชั่วคราว: G15 ลองถาม AI (`g15-ask-ai.png`), G16 คิดก่อนโพสต์ (`g16-posting.png`), G18 จำให้ขึ้นใจ (`g18-simon.png`), G19 เรียงผลไม้ (`g19-fruit-match.png`), G20 ผักบุ้งลอยฟ้า และรุ่นทดลอง G20K (`g20-veggie-tross.png`) — ใช้ทั้งหน้าเลือกเกมและหน้าเริ่มเกม (`GameIntro` ใช้ `imageSrc` แทนไอคอน Lucide) และในรายการเลือกเกมของกระดานคะแนน (G18, G19, G20, G20K)
- ไอคอนหมวด "เกมเพื่อการเรียนรู้" / "เกมสนุก" เปลี่ยนเป็น `edu-game.png` / `fun-game.png` (G17 ที่ยังไม่มีไอคอนเฉพาะเกมใช้ `edu-game.png`); `public/images/lessons/category-learning.png` และ `category-fun.png` ไม่ได้ใช้ในแอปแล้ว

**Bump rationale:** เพิ่มไอคอนเฉพาะเกมของ G15, G16, G18, G19, G20 และไอคอนหมวดเกมใหม่ ต่อจาก 0.20.4 จึงอัปเดต PATCH จาก `0.20.4` เป็น `0.20.5` ตามที่ผู้ใช้กำหนด

## [0.20.4] - 2026-10-21

### Changed
- เกมเล่นซ้ำ (G13, G18, G19, G20, G20K): ซ่อนบรรทัด "สถิติดีที่สุด" และป้าย "🎉 สถิติใหม่ของคุณ!" ในหน้าจบรอบไว้ก่อน ผ่านตัวสลับ `SHOW_RESULT_BEST_SCORE` ใน `src/lib/gameScore.ts` (ตั้ง `true` เพื่อเปิดกลับ; เกมยังเก็บ/log สถิติดีที่สุดและใช้เป็นคะแนนกระดานตามเดิม)
- เกมเล่นซ้ำ (G13, G18, G19, G20, G20K): สลับสไตล์ปุ่มหน้าจบรอบ — "จบเกม" (G13 โหมด flow: "เสร็จสิ้นบทเรียน") ใช้ `Button3D` ขนาดเต็ม, "เล่นอีกครั้ง" ใช้ `Button3D variant="secondary"` ใหม่ (หน้าขาวขอบเทา สูง 64 ขอบล่าง 6px กดยุบ/เด้งกลับแบบเดียวกับปุ่มหลัก); ลำดับปุ่มเหมือนเดิม

**Bump rationale:** ซ่อนสถิติดีที่สุดในหน้าจบรอบและสลับสไตล์ปุ่มเล่นอีกครั้ง/จบเกมของเกมเล่นซ้ำ ต่อจาก 0.20.3 จึงอัปเดต PATCH จาก `0.20.3` เป็น `0.20.4` ตามที่ผู้ใช้กำหนด

## [0.20.3] - 2026-10-20

### Changed
- G17 โล่กันโกง: ยกเลิกเพดานโล่ 6 อัน — 🪄 แยกโล่ได้ทุกครั้งไม่ว่าจะมีโล่บนจอกี่อัน (`MAX_BALLS = Infinity`; ใส่ตัวเลขกลับเพื่อจำกัดได้) — อัปเดต `docs/gdd/design-g17-scam-breaker.md`

**Bump rationale:** ยกเลิกเพดานจำนวนโล่จาก 🪄 ของ G17 โล่กันโกง ต่อจาก 0.20.2 จึงอัปเดต PATCH จาก `0.20.2` เป็น `0.20.3` ตามที่ผู้ใช้กำหนด

## [0.20.2] - 2026-10-20

### Changed
- G17 โล่กันโกง: ลูกที่เด้งเปลี่ยนจากไอคอนลูกบอล (`public/assets/g17/ball.svg` — ไม่ได้ใช้แล้ว) เป็นโล่วาดบน canvas (`drawShield`) ตามภาพอ้างอิงของทีม — ขอบเงิน หน้าโล่สีฟ้าแบ่งครึ่งอ่อน/เข้ม เงาสะท้อน และประกายมุมขวาบน ขนาดพอดีวงกลมชนเดิม (ฟิสิกส์ไม่เปลี่ยน); ข้อความในเกมกลับมาเรียก "โล่" ("แตะจอเพื่อปล่อยโล่", ข้อความของช่วย, หน้าเริ่มเกม, ป้าย screen reader) — อัปเดต `docs/gdd/design-g17-scam-breaker.md`

**Bump rationale:** เปลี่ยนลูกบอลของ G17 โล่กันโกงเป็นโล่วาดบน canvas และกลับมาเรียก "โล่" ในเกม ต่อจาก 0.20.1 จึงอัปเดต PATCH จาก `0.20.1` เป็น `0.20.2` ตามที่ผู้ใช้กำหนด

## [0.20.1] - 2026-10-20

### Changed
- G18 จำให้ขึ้นใจ: การ์ดหัวจอช่วงฝึกเล่นจัดแบบเดียวกับ G20 ผักบุ้งลอยฟ้า — "โหมด ฝึกเล่น" ย้ายไปฝั่งซ้าย ฝั่งขวาแสดง "ขั้นที่ n/3" ตามด่านฝึก (เล่นจริงเหมือนเดิม: ซ้ายว่าง ขวา "ด่าน n")

**Bump rationale:** ปรับการ์ดหัวจอช่วงฝึกเล่นของ G18 จำให้ขึ้นใจให้แสดงขั้นที่ฝึกแบบ G20 ต่อจาก 0.20.0 จึงอัปเดต PATCH จาก `0.20.0` เป็น `0.20.1` ตามที่ผู้ใช้กำหนด

## [0.20.0] - 2026-10-20

### Added
- G19 เรียงผลไม้: ชิ้นพิเศษจากต้นแบบ `candy crush10.html` — เรียง 4 ได้ 🥤 น้ำปั่น (ล้างแถว+คอลัมน์), เรียง 5 ขึ้นไป/รูปตัว L-T รวม ≥ 5 ได้ 🌟 มะเฟือง (ล้างผลไม้สีที่สลับด้วย), 🌟+🌟 ล้างทั้งกระดาน, 🌟+🥤 เปลี่ยนสีหนึ่งเป็น 🥤 แล้วระเบิดพร้อมกัน — สลับชิ้นพิเศษได้เสมอ (ใช้ 1 ครั้ง) ชิ้นที่ถูกระเบิด 20 คะแนน, สีสุ่มของ 🌟 ใช้ชุดสุ่ม `special` ของวัน, คำใบ้นับชิ้นที่ระเบิดได้ — ต่างจากต้นแบบ: 🌟 สลับกับผลไม้ล้างสีนั้นสีเดียว; หน้าตายังเป็นอีโมจิจนกว่า Figma จะมีไอคอน (รายละเอียดใน `docs/gdd/design-g19-fruit-match.md`)

### Changed
- หน้าเลือกโหมด: การ์ดโหมดทำใหม่ตาม Figma (node 3347:15420) — ภาพประกอบใหม่ (กองหนังสือ / ป้ายบอกทาง จาก Figma), ชื่อโหมด + คำอธิบาย, ลูกศรฟ้ามุมขวาล่าง, มุมโค้ง 20px เงา 2px (ไม่มีเส้นคั่น/คำบรรยายแล้ว ภาพเก่า `free_mode_ico.png` / `story_mode_ico.png` ยังอยู่ใน `public/` แต่ไม่ได้ใช้)
- หน้ากรอกชื่อเก็บคะแนนเกมสนุก: ตาม Figma (node 3347:15533) ไม่มีกรอบการ์ด, ลบคำบรรยาย "ชื่อนี้จะแสดงพร้อมคะแนนของคุณ…", ปุ่ม "ยืนยัน" (เดิม "กดเพื่อยืนยัน")
- หน้าเรียนครบ: ลบคำบรรยาย "ท่านเรียนรู้ครบทุกกิจกรรมแล้ว…", ปุ่ม "กลับหน้าหลัก" (เดิม "กดเพื่อกลับไปหน้าหลัก")
- G1 จริงหรือมั่ว: คำอธิบายหน้าเริ่ม "อ่านข้อความต่อไปนี้ และพิจารณาคำตอบให้เหมาะสม"
- G16 คิดก่อนโพสต์: เอาปุ่ม "โพสต์" จำลองมุมขวาบนออก (กันเข้าใจผิดว่ากดได้), จัดหัวกรอบ "สร้างโพสต์" / "แสดงความคิดเห็น" ไว้กลาง
- G18 จำให้ขึ้นใจ: หน้าเริ่ม "ดูไฟกะพริบ แล้วกดให้ถูกตามลำดับ" / "ถ้ากดผิด จะจบรอบทันที", ปิดข้อความเด้งหลังแต่ละตา (`SHOW_TURN_POPUP`) ช่วงพักกลับเป็น 1.3 / 1.6 วิ, หน้าจบเกม "ทำได้ต่อเนื่อง x ด่าน"
- G20 ผักบุ้งลอยฟ้า: ใช้ฉากครัวของ G20K (ผักอยู่ในกระทะบนเตา y 760 ชามบนโต๊ะ), จานนิ่งเลเวล 1–5 เลื่อนตั้งแต่เลเวล 6 ความเร็ว 1 แล้ว +1 ทุก 2 เลเวล (สูงสุด 6), บทฝึกขั้น 3 เล็งเอียงซ้ายไม่ได้ ต้องชิ่งกำแพงขวา, หน้าเริ่ม "โยนผักบุ้งให้ลอยไปบนจาน สามารถโยนชิ่งกำแพงได้" / "โยนได้ 15 ครั้ง ไม่จับเวลา", หน้าจบเกมไม่มี "ไปถึงเลเวล x"
- G20K (ทดลอง): ต่างจาก G20 แค่การเล็ง — ไม่มีลูกศรแรงโยน เล็งด้วยจุดวิถีโยน บทฝึกใช้เส้นนำทางแทนลูกศรเป้าหมาย (ชื่อใน Dev Game Hub "ทดลอง: ไม่มีลูกศร"); ได้การเปลี่ยนเลเวล/ข้อความ/บทฝึกขั้น 3 เหมือน G20
- หน้าเลือกโหมด (`src/app/lessons/page.tsx`): สลับไอคอนของการ์ด "เนื้อเรื่อง" กับ "อิสระ" — เนื้อเรื่องใช้ `free_mode_ico.png`, อิสระใช้ `story_mode_ico.png` (ไม่ได้เปลี่ยนชื่อไฟล์ภาพ) · ไอคอนป้ายบอกทางของการ์ด "อิสระ" ขยายให้สูงเท่าข้อความข้าง ๆ พอดี (ตั้งแต่บนชื่อโหมดถึงล่างคำอธิบาย ปรับตามข้อความที่ตัดบรรทัดจริง — prop ใหม่ `iconFitsText` ของ `ModeCard`) ส่วนไอคอนหนังสือของ "เนื้อเรื่อง" ขนาดเดิม · ซ่อนคำอธิบายบรรทัดบนของการ์ดโหมด ("การเรียนรู้เรียงต่อไปเรื่อยๆ" / "เลือกการเรียนรู้ได้อย่างอิสระ") ชั่วคราวด้วย `SHOW_MODE_BODY = false` — ข้อความยังอยู่ในโค้ด เปิดคืนได้ · ป้ายบอกทางคงความสูงขั้นต่ำ 184px (`iconFitsText.minPx` = 0.9 × 204px ซึ่งเป็นขนาดตอนยังมีคำอธิบายบนจอ 390px) จึงไม่หดตามข้อความที่สั้นลง

**Bump rationale:** รวมงานปรับหน้าตาและข้อความหลายเกมจากความเห็นทีม (หน้าเลือกโหมดและหน้ากรอกชื่อตาม Figma ใหม่, G1/G16/G18/G20/G20K) และเพิ่มกลไกใหม่ในเกม — ชิ้นพิเศษเรียง 4 / เรียง 5 ของ G19 — ต่อจาก 0.19.10 จึงอัปเดต MINOR จาก `0.19.10` เป็น `0.20.0` ตามที่ผู้ใช้กำหนด

## [0.19.10] - 2026-10-19

### Changed
- G18 จำให้ขึ้นใจ: ลำดับไฟสุ่มด้วย seed ของวัน (วันที่เวลาไทย แบบ G13/G19) แทน `Math.random` — ทุกคนได้ลำดับไฟเดียวกันทั้งวัน, "เล่นอีกครั้ง" วันเดียวกันได้ลำดับเดิม, บทฝึกใช้ชุดสุ่มแยก (`tutorial`) จากเกมจริง (`sequence`); log `tutorial_start` / `run_start` มี `seed`

**Bump rationale:** G18 จำให้ขึ้นใจสุ่มลำดับไฟด้วย seed ของวัน (แบบ G13/G19) ทุกคนได้ไฟชุดเดียวกันทั้งวัน ต่อจาก 0.19.9 จึงอัปเดต PATCH จาก `0.19.9` เป็น `0.19.10` ตามที่ผู้ใช้กำหนด

## [0.19.9] - 2026-10-19

### Added
- G13 ต่อไอติม: หมดเวลาแล้วเกมหยุดนิ่งและขึ้นข้อความเด้ง "เก่งมาก! 🎉 / เล่นครบ 2 นาทีแล้ว" บนพื้นที่เล่นก่อนไปหน้าสรุป — สไตล์เดียวกับข้อความจบเกมของ G19/G20/G20K (คอมโพเนนต์ร่วมใหม่ `StagePopup`)
- G18 จำให้ขึ้นใจ: ข้อความเด้งบนกระดานหลังกดครบแต่ละตา (สไตล์เดียวกัน) — ถูก "เก่งมาก! 🎉 / จำได้ครบ n ดวง", ผิด "กดผิดปุ่ม / มาดูคะแนนกันนะ" — เฉพาะเล่นจริง บทฝึกไม่มี (กล่องบทสอนบอกถูก/ลองใหม่อยู่แล้ว); ช่วงพักหลังกดถูกยืดเป็น 1.6 วิ และหลังกดผิดเป็น 2 วิ ให้อ่านทัน

**Bump rationale:** เพิ่มข้อความเด้งตอนหมดเวลาใน G13 ต่อไอติม และหลังกดครบแต่ละตาใน G18 จำให้ขึ้นใจ (คอมโพเนนต์ร่วม `StagePopup` สไตล์เดียวกับข้อความจบเกมของ G19/G20/G20K) ต่อจาก 0.19.8 จึงอัปเดต PATCH จาก `0.19.8` เป็น `0.19.9` ตามที่ผู้ใช้กำหนด

## [0.19.8] - 2026-10-19

### Changed
- G20 ผักบุ้งลอยฟ้า (และ G20K): กล่องข้อความบทฝึกเปลี่ยนเป็นสไตล์เดียวกับกล่องบทสอนของ G13/G18 — ตัวหนา 22px (เดิม 20px ขอบเทาอย่างเดียว) ขอบเหลืองอำพัน = คำแนะนำและคำแนะนำสดตอนลาก, ขอบเขียว + ✓ = "ตรงแล้ว ปล่อยนิ้วได้เลย" และคำชมตอนลงถ้วย, ขอบเทา = "ยังไม่ลงถ้วย ลองใหม่นะ"
- G19 เรียงผลไม้: ป้าย 💡 ของบทสอนเปลี่ยนจากขอบฟ้า 3px (ตามต้นแบบ) เป็นสไตล์กล่องคำแนะนำเดียวกับ G13/G18/G20 — ขอบเหลืองอำพัน 2px มุมโค้ง 16px ตัวหนา 22px

**Bump rationale:** กล่องข้อความบทฝึกของ G20 ผักบุ้งลอยฟ้า (และ G20K) และป้าย 💡 ของ G19 เรียงผลไม้เปลี่ยนเป็นสไตล์กล่องบทสอนเดียวกับ G13/G18 ต่อจาก 0.19.7 จึงอัปเดต PATCH จาก `0.19.7` เป็น `0.19.8` ตามที่ผู้ใช้กำหนด

## [0.19.7] - 2026-10-19

### Changed
- G19 เรียงผลไม้: บทสอนรอบแรกหน้าตาตามต้นแบบ `candy crush10.html` — ทั้งจอมืดลง (75%) เหลือช่องสว่างรอบคู่ที่ต้องสลับและผลไม้ที่จะเรียงต่อกัน, เส้นประสีฟ้าลากตามมือ 👆, ป้าย 💡 "ลากผลไม้มาเรียง / ให้ได้ 3 ช่องติดกัน!" (อยู่นิ่ง ไม่เด้งแบบต้นแบบ เหมือนกล่องบทสอนเกมอื่น) เหนือ/ใต้กระดานตามตำแหน่งคู่ที่ชี้ (จอเตี้ยย้ายฝั่งให้ไม่บัง) — กติกาบทสอนเดิมไม่เปลี่ยน (ค้างจนเรียงได้ครั้งแรก แตะผ่านชั้นมืดได้)
- G18 จำให้ขึ้นใจ: แถบสถานะสีเทาบอกสถานะเกมอย่างเดียว คำแนะนำบทฝึกย้ายไปกล่องบทสอนแยกเหนือกระดาน (สไตล์เดียวกับ G13: ขอบเหลือง = คำแนะนำ, ขอบเขียว ✓ = ทำถูก, ขอบเทา = ลองใหม่) พร้อมคำแนะนำด่าน 1 "ดูให้ดีว่าปุ่มไหนกะพริบ" / "กดปุ่มที่มือชี้" — มือ 👆 เปลี่ยนจากมือเด้งเป็นมือกด-ยกแบบเดียวกับ G19/G13 (วงกลมเหลืองอำพันตอนกด)

**Bump rationale:** บทสอนรอบแรกของ G19 เรียงผลไม้แบบจอมืดเจาะช่องตามต้นแบบ candy crush10.html และกล่องบทสอนแยก + มือกด-ยกแบบเดียวกันใน G18 จำให้ขึ้นใจ ต่อจาก 0.19.6 จึงอัปเดต PATCH จาก `0.19.6` เป็น `0.19.7` ตามที่ผู้ใช้กำหนด

## [0.19.6] - 2026-10-15

### Changed
- G19 เรียงผลไม้: เมื่อไม่มีคู่ไหนสลับได้อีก **สับกระดานใหม่อัตโนมัติ** (ไม่เสียครั้ง เล่นต่อได้) แทนการจบรอบ — ข้อความกลางกระดาน "ไม่มีคู่ให้สลับ / สับผลไม้ใหม่ให้นะ 🔀" ค้าง 2 วิ (screen reader อ่านผ่าน `role="status"`) แล้วขึ้นกระดานใหม่จากชุดสุ่ม `shuffle` ของ seed วันนั้น (สับครั้งที่ n ของวันได้กระดานเดียวกันทุกคน, log `reshuffle`) — แบบจบรอบยังเก็บไว้ที่ `RULES.onNoMoves = "end"`
- G19 เรียงผลไม้: มือคำใบ้ 👆 ชี้คู่ที่เคลียร์ผลไม้ได้มากที่สุดทันที (เรียง 5 ก่อน 4 ก่อน 3, รูปตัว L/T นับทุกผล) แทนการสุ่มจากทุกคู่ที่เรียงได้ — คู่ที่ดีเท่ากันยังสุ่มเลือก
- G20 ผักบุ้งลอยฟ้า (และ G20K): เอา "โยนได้อีก n" ออกจากการ์ดหัวจอ (ซ้ำกับป้าย "เหลือ n ต้น" ใต้ผัก) — ป้ายใต้ผักให้ screen reader อ่านได้แทน; ช่วงบทฝึกยังแสดง "โหมด ฝึกเล่น"
- การ์ดหัวจอเกมสนุก (`GameStageHeader`: G13, G17–G20K): ตัวเลขสีฟ้าเลื่อนลง 5px ไม่ให้สระ/วรรณยุกต์ (เช่น ฝึ / ชั้) ชนป้ายด้านบน

**Bump rationale:** G19 เรียงผลไม้สับกระดานใหม่จาก seed ของวันเมื่อไม่มีคู่ให้สลับ และมือคำใบ้ชี้คู่ที่เคลียร์ได้มากที่สุด, เอา "โยนได้อีก" ออกจากหัวจอ G20/G20K และขยับตัวเลขในการ์ดหัวจอเกมสนุกลง 5px ต่อจาก 0.19.5 จึงอัปเดต PATCH จาก `0.19.5` เป็น `0.19.6` ตามที่ผู้ใช้กำหนด

## [0.19.5] - 2026-10-14

### Added
- เกมสนุกที่มีกระดานคะแนน (G13, G18–G20K): กด "จบเกม" แล้วขึ้น popup "ต้องการเก็บคะแนนหรือไม่?" (`SaveScorePopup`, Figma `3157:15321`) ทับหน้าผลของเกม — "ไม่" ทิ้งคะแนนรอบนี้แล้วไปกระดานคะแนนของเกมนั้น (`?skipped=1`), "ใช่" ไปหน้ากรอกชื่อ (`?step=save`) เก็บแล้วไปกระดานคะแนน (log `leaderboard_save_chosen` / `leaderboard_save_declined`)
- กระดานคะแนน: แอนิเมชันทำลายสถิติตัวเอง — คะแนนวิ่งขึ้นจากสถิติเดิมถึงคะแนนใหม่ แถวของผู้เล่น (สีเหลืองระหว่างวิ่ง) เลื่อนขึ้นแทนที่แถวที่แซงทีละแถวขณะตัวเลขวิ่ง แถวเหลืองที่ปักไว้นับตามไปด้วย (ข้ามเมื่อเป็นคะแนนแรก / ไม่ทำลายสถิติ / `prefers-reduced-motion`; log `leaderboard_personal_best`)

### Changed
- หน้ากรอกชื่อเพื่อเก็บคะแนนตาม Figma "Insert Name" (`3157:15657`): การ์ดไอคอนผู้ใช้ + คำอธิบาย + ช่องชื่อ + ปุ่ม `Button3D` "กดเพื่อยืนยัน" — ผู้เล่นที่มีชื่อแล้วเติมชื่อเดิมให้ (ไม่ข้ามหน้านี้แล้ว), ชื่อว่าง = ช่องชื่อสั่น + ขอบแดง + "กรุณากรอกชื่อของคุณ"; เอาปุ่ม "ไม่เก็บคะแนน", popup ยืนยัน และ toast "ยังไม่ได้กรอกชื่อ" ออก
- หน้ากระดานคะแนนตาม Figma "Leaderboard" (`3157:15491`): ไอคอนถ้วยรางวัล + ชื่อเกม, แถบหัวตารางสีม่วง, แถวขาว (วงอันดับ · ชื่อ · ช่องคะแนน, อันดับ 1–3 เป็นเหรียญ 🥇🥈🥉) เลื่อนได้เฉพาะรายการ, แถวของผู้เล่นปักไว้ใต้รายการเป็นสีเหลือง, ปุ่ม "กดเพื่อเสร็จสิ้น" (เดิม "ต่อไป"/"เสร็จสิ้นบทเรียน") — เอาวงอันดับใหญ่ด้านบนและแคปซูลชื่อ+คะแนนออก

**Bump rationale:** เพิ่ม popup ถามเก็บคะแนนตอนจบเกมสนุก, หน้ากรอกชื่อและหน้ากระดานคะแนนแบบใหม่ตาม Figma และแอนิเมชันทำลายสถิติตัวเอง ต่อจาก 0.19.4 จึงอัปเดต PATCH จาก `0.19.4` เป็น `0.19.5` ตามที่ผู้ใช้กำหนด

## [0.19.4] - 2026-10-14

### Added
- G20 ผักบุ้งลอยฟ้า (และ G20K รุ่นทดลองฉากร้านอาหาร): บทฝึก 3 ขั้นครั้งเดียวตอนเข้าเกม (ก่อนรอบแรก — "เล่นอีกครั้ง" ไม่มี และไม่กลับมาเมื่อไม่แตะจอ) การ์ดหัวจอแสดง "โหมด ฝึกเล่น" / "ขั้นที่ n/3" ไม่เสียครั้งโยน ไม่นับคะแนน ซ่อนป้าย "เหลือ n ต้น" แต่ละขั้นต้องโยนลงถ้วย 1 ครั้ง (ไม่ลง = ขึ้นคำแนะนำใหม่ ลองได้ไม่จำกัด) — ขั้น 1 ตามต้นแบบ `shootball10.html`: ถ้วยกลางจอ เกมหยุด ผักเรืองแสงฟ้า เส้นประ + 👆 เลื่อนขึ้น กล่อง "เอานิ้วลากเพื่อ / โยนให้ลงถ้วย" (DOM ตัวอักษร 20px) · ขั้น 2 ถ้วยชิดขวา สอนว่าผักลอยเป็นเส้นโค้ง มีจุดตามรอยผัก (โยนไม่ลง = ลบรอย) · ขั้น 3 ถ้วยชิดซ้าย เส้นประนำทางชิ่งกำแพงขวาลงถ้วย (วงกลมตรงจุดชน) — ระหว่างลากนิ้วมี**ลูกศรเป้าหมาย** (ทรง/ความยาวเดียวกับลูกศรเล็ง) + 👆 ค้างที่ปลาย และกล่องบอกสด ๆ ว่า "แรงยังไม่พอ / แรงมากไป / เอียงไปทางซ้าย·ขวาอีกนิด" หรือ "✓ ตรงแล้ว ปล่อยนิ้วได้เลย" (ลูกศรเป้าหมายเปลี่ยนเป็นเขียว) — ตำแหน่งถ้วยและการปัดของแต่ละขั้นกำหนดตายตัว ตรวจกับฟิสิกส์ที่ 60 และ 120 Hz แล้ว (G20K คำนวณใหม่จากจุดผักที่สูงกว่า) · log ใหม่ `tutorial_start`, `tutorial_step`, `tutorial_dismiss`, `tutorial_throw`, `tutorial_serve`, `tutorial_miss`, `tutorial_complete` + ปุ่ม "ข้ามฝึก" เฉพาะ `npm run dev`

### Changed
- G20 ผักบุ้งลอยฟ้า (และ G20K): ความยากของจานช้าลง — เลเวล 1–7 จานนิ่ง (เลเวล 1 กลางจอ, 2–7 ตำแหน่งสุ่ม) เลเวล 8 ขึ้นไปจานเริ่มเลื่อนช้า (1.5) แล้วเร็วขึ้น 0.75 ทุก 2 เลเวล สูงสุด 6 (เดิมเริ่มเลื่อนตั้งแต่เลเวล 3 ความเร็ว 2 + 0.5 ต่อเลเวล)

**Bump rationale:** เพิ่มบทฝึก 3 ขั้น (ไม่นับคะแนน) และปรับความเร็วจานให้ช้าลงใน G20 ผักบุ้งลอยฟ้า และ G20K ต่อจาก 0.19.3 จึงอัปเดต PATCH จาก `0.19.3` เป็น `0.19.4` ตามที่ผู้ใช้กำหนด

## [0.19.3] - 2026-10-14

### Added
- G18 จำให้ขึ้นใจ: บทฝึก 3 ด่านก่อนรอบแรก (ทุกครั้งที่เปิดเกม) — การ์ดหัวจอแสดง "โหมด ฝึกเล่น" แทน "ด่าน n" (แบบ G13), กดผิดไม่จบรอบ ขึ้น "ยังไม่ใช่ปุ่มนี้ มาดูไฟอีกครั้งนะ" แล้วเล่นไฟชุดเดิมซ้ำ, ไม่นับคะแนน (จบบทฝึกแล้วเริ่มเล่นจริงที่ด่าน 1 ไฟชุดใหม่) — ด่าน 1 ตามต้นแบบ `simon13.html`: ไฟเล่นจบแล้วจอมืดลง เจาะช่องสว่างรอบปุ่มที่ต้องกด + มือ 👆 เด้งชี้ · ด่าน 2 สอนว่า "ไฟดวงเดิมมาก่อน แล้วตามด้วยดวงใหม่" ช่องสว่าง + 👆 พาไล่ทีละปุ่ม คั่นด้วย "✓ ถูกต้อง!" 1.2 วิ ระหว่างสองปุ่ม · ด่าน 3 ลองเอง (log ใหม่ `tutorial_start`, `tutorial_complete`, ฟิลด์ `tutorial` ใน `enter_level`/`level_complete`/`wrong_press`)

### Changed
- G18 จำให้ขึ้นใจ: วงกลมกลางเป็นวงกลมดำ สว่างขาวเฉพาะตอนไฟกำลังเล่นลำดับ (เดิมขาวตลอด)
- G18 จำให้ขึ้นใจ: ปุ่มสียุบ/เด้งแบบปุ่มตอบในเกมบทเรียน (`GameAnswerButton`) — ฐานสีเข้มเป็นชั้นของตัวเอง หน้าปุ่มเลื่อนลงทับใน 90 ms ขณะนิ้วกดค้าง (หรือปุ่มติดไฟ) แล้วเด้งกลับเมื่อปล่อย; ย้ายแสงเรืองไปที่หน้าปุ่ม ไม่มีเงาดำโผล่ด้านหลังตอนกด

**Bump rationale:** เพิ่มบทฝึก 3 ด่าน (ไม่นับคะแนน) ให้ G18 จำให้ขึ้นใจ พร้อมปรับวงกลมกลางและการกดปุ่มสี ต่อจาก 0.19.2 จึงอัปเดต PATCH จาก `0.19.2` เป็น `0.19.3` ตามที่ผู้ใช้กำหนด

## [0.19.2] - 2026-10-14

### Added
- G15 ลองถาม AI: หน้าแนะนำเกมก่อนเริ่ม (`GameIntro` ตัวเดียวกับ G16 คิดก่อนโพสต์) — ไอคอน AI + ชื่อเกม + วัตถุประสงค์ + "เลือกถาม 3 เรื่อง" + ปุ่ม "กดเพื่อเริ่ม" (log `game_intro_start`) แล้วจึงเข้าหน้าแชท

**Bump rationale:** เพิ่มหน้าแนะนำเกม (start menu) ให้ G15 ลองถาม AI ต่อจาก 0.19.1 จึงอัปเดต PATCH จาก `0.19.1` เป็น `0.19.2` ตามที่ผู้ใช้กำหนด

## [0.19.1] - 2026-10-12

### Added
- G20K ผักบุ้งลอยฟ้า (ทดลอง: ร้านอาหาร) — สำเนาทดลองของ G20 (`src/components/G20KVeggieTossKitchen.tsx`, log เป็น `game_id: "G20K"`) เปิดในโหมดอิสระ › เกมสนุก ชื่อ "ผักบุ้งลอยฟ้า (ทดลอง)" (lesson id `g20k`) + Dev Game Hub — จบเกมไปกระดานคะแนนในเครื่องแยกของตัวเอง (`G20K` ไม่ปนกับ G20 และไม่อยู่ในเมนูเลือกกระดานคะแนน) กติกา/UI เหมือนเดิม แต่ฉากใหม่: ผนังร้านมีกันสาด+ชั้นวางขวดโหล ชามวางบนโต๊ะไม้ ผนังกระเบื้องคั่นกลาง และผักอยู่ในกระทะบนเตาด้านล่าง — ฉากเต็มจอ (ชิดขอบล่าง เริ่มใต้มุมโค้งของการ์ดหัวจอ ด้านข้าง/ด้านบนที่เหลือวาดฉากต่อ ไม่ยืดภาพ) , ลูกศรเล็งยาวได้ไม่เกินรัศมีจากผักถึงขอบล่างโต๊ะ (408 หน่วยสนาม จำกัดระยะลาก/แรงโยนตามไปด้วย), จุดวิถีโยนต่อจากปลายลูกศรจนตกต่ำกว่าผิวโต๊ะ (เปิด/ปิดที่ `SHOW_TRAJECTORY`) — ทดสอบว่าฉากที่เห็นความสูงช่วยให้ผู้เล่นโยนเป็นวิถีโค้งไหม (ดู `docs/gdd/design-g20-veggie-toss.md` หัวข้อ "รุ่นทดลอง G20K")

**Bump rationale:** เพิ่มเกมรุ่นทดลอง G20K (ผักบุ้งลอยฟ้า ฉากร้านอาหาร) ให้ผู้ทดสอบเล่นเทียบกับ G20 ในโหมดอิสระ ต่อจาก 0.19.0 จึงอัปเดต PATCH จาก `0.19.0` เป็น `0.19.1` ตามที่ผู้ใช้กำหนด

## [0.19.0] - 2026-10-12

### Added
- G20 ผักบุ้งลอยฟ้า: ป้าย "เหลือ n ต้น" ใต้ผักที่จุดเริ่มโยน บอกจำนวนผักที่ยังโยนได้ (ค่าเดียวกับ "โยนได้อีก" บนการ์ดหัวจอ) — ป้ายขาวขอบเทาตัวอักษร 20px อยู่ใต้ภาพผัก 4px ถ้าสนามเตี้ยจะขยับขึ้นพอให้ไม่ล้นขอบล่าง ไม่รับการแตะ (ลากโยนทับได้)
- G13 ต่อไอติมฝึกสมอง: ตัวเลขคะแนนเด้งเล็ก ๆ เหนือยอดหอทุกครั้งที่ความสูงเปลี่ยน — "+1" (รับไอติม), "+2" (ไอติมคู่) สีเขียว, "−n" (ระเบิดทำไอติมหล่น n ลูก) สีแดง ขอบขาวให้อ่านได้ทั้งฟ้ากลางวัน/กลางคืน ตัวอักษร 24px (ตามกฎ ≥ 20px) จางเข้า ลอยขึ้น 36px แล้วจางออกใน 1.1 วิ (เปิด reduced motion = จางเข้า-ออกอย่างเดียว ไม่ลอย) — ขึ้นในบทสอนด้วย ระเบิดที่ไม่มีไอติมให้หล่นไม่ขึ้นตัวเลข

### Changed
- G13 ต่อไอติมฝึกสมอง: ท้องฟ้าพื้นหลังต่อขึ้นไปถึงขอบบนจอ อยู่ใต้การ์ดหัวจอด้วย (มุมโค้งล่างของการ์ดเห็นท้องฟ้าแทนพื้นครีม) — วาดบน canvas แถบแยกหลังการ์ดหัวจอด้วยฟังก์ชันเดียวกับฉากเกม (`drawSky`) ในพิกัดเดียวกัน ต่อขึ้นไปตามจริง ไม่ยืดภาพ (ไล่สี มืดลงตามความสูง ดาว) — พื้นที่เกม/การชน/การลากกรวยไม่เปลี่ยน
- ปุ่มตอบในเกม (`GameAnswerButton` — G1 จริงหรือมั่ว, G3 เอไอ หรือ ของจริง, G6 จำลองแชทไลน์ รวมถึง G16 และ GP5 ที่ใช้ปุ่มเดียวกัน): เอาขอบขาว 2px ออก และสร้างแบบเดียวกับปุ่มไปต่อสีฟ้า (`Button3D`) — ฐานสีเข้มเป็นชั้นของตัวเองใต้หน้าปุ่ม 8px กดแล้วหน้าปุ่มเลื่อนลงทับใน 90ms ฐานซ่อนเมื่อทับสนิท (เดิมขอบล่างเป็นเงาใต้หน้าปุ่มที่มีขอบขาว) สี ไอคอน และตัวอักษร 24px เหมือนเดิม

**Bump rationale:** เพิ่มฟีเจอร์ใหม่ในเกม (ตัวเลขคะแนนเด้งของ G13, ป้ายจำนวนผักที่เหลือของ G20) พร้อมปรับปุ่มตอบในเกมให้ไม่มีขอบขาวแบบปุ่มไปต่อ และท้องฟ้าของ G13 ต่อขึ้นหลังการ์ดหัวจอ ต่อจาก 0.18.7 จึงอัปเดต MINOR จาก `0.18.7` เป็น `0.19.0` ตามที่ผู้ใช้กำหนด

## [0.18.7] - 2026-10-12

### Changed
- หน้าเลือกโหมด (`src/app/lessons/page.tsx`): การ์ด "เนื้อเรื่อง" และ "อิสระ" ใช้ไอคอนจริงจาก `public/images/mode-selection/` (`story_mode_ico.png` ป้ายบอกทาง / `free_mode_ico.png` กองหนังสือ) แทนช่องลายตารางหมากรุก placeholder — วาง 132×132 กึ่งกลางช่อง 132×152 ผ่าน `next/image` (ไฟล์ต้นฉบับ 1254px ~0.6–0.9 MB ถูกย่อเป็น WebP ~15–17 KB)
- โหมดอิสระ: หน้ารายการ "เกมเพื่อการเรียนรู้", "เกมสนุก" และ "วิดีโอ" (`src/app/lessons/page.tsx`) แสดง scroll bar ตลอดเวลาเมื่อรายการยาวเกินจอ — ใช้ `CustomScrollArea` + สไตล์ `PAGE_SCROLL_TRACK_CLASS` / `SCROLL_THUMB_CLASS` แบบเดียวกับหน้าลงทะเบียน (เดิมใช้ native scrollbar ที่ซ่อนตัวเองบนมือถือ iOS Safari / LINE) รายการที่พอดีจอไม่แสดงราง
- G13 ต่อไอติมฝึกสมอง: แถบหัวจอระหว่างเล่นเปลี่ยนเป็นการ์ดหัวจอ `GameStageHeader` แบบเดียวกับ G17–G20 — ซ้าย "เวลา / m:ss" (ระหว่างฝึกเล่น "โหมด / ฝึกเล่น") ขวา "ความสูง / n ชั้น"; ช่องในการ์ดกว้างอย่างน้อย 85px และขยายได้ถ้าค่ายาว — ลบ `GameHudBar` (ไม่มีเกมไหนใช้แล้ว) ย้ายสไตล์ปุ่ม QA เฉพาะ dev (`HUD_DEV_BUTTON_CLASS`) ไปไว้ที่ `GameStageHeader`
- G13 ต่อไอติมฝึกสมอง: หน้าจบเกมใช้ดีไซน์เดียวกับ G18–G20 — พื้นขาว ถ้วยรางวัล "เก่งมาก!" (0 ชั้น = "มาลองอีกรอบกัน!"), "หอไอติมสูง n ชั้น", "สถิติดีที่สุด" / "🎉 สถิติใหม่ของคุณ!" ตั้งแต่รอบที่ 2, ปุ่ม `Button3D` "เล่นอีกครั้ง" อยู่บน + ปุ่มขอบเทาจบเกมอยู่ล่าง (เดิมปุ่มจบเกมเป็นปุ่มหลักอยู่บน และ "เล่นอีกรอบ" อยู่ล่าง) — ปุ่มจบในโหมดอิสระเปลี่ยนจาก "ต่อไป" เป็น "จบเกม" แบบเกมอื่น โหมด Flow ยังเป็น "เสร็จสิ้นบทเรียน"

**Bump rationale:** G13 ต่อไอติมใช้การ์ดหัวจอและหน้าจบเกมแบบเดียวกับเกมสนุกอื่น, scroll bar แสดงตลอดในรายการโหมดอิสระ และไอคอนจริงบนการ์ดเลือกโหมด ต่อจาก 0.18.6 จึงอัปเดต PATCH จาก `0.18.6` เป็น `0.18.7` ตามที่ผู้ใช้กำหนด

## [0.18.6] - 2026-10-12

### Changed
- G17 โล่กันโกง: ปรับหน้าตาระหว่างเล่นตาม Figma (Scammer Game Prototype, node `3028:13103`) — พื้นหลังไล่สีฟ้าอ่อน, การ์ดหัวจอสีขาวมุมล่างโค้งแสดง "เหลือ n" (กล่อง) / "ด่าน n", บล็อกเว้นช่อง 2px ขอบขาว 1px เว้นขอบจอ 17px (ยังตัดภาพของด่านเหมือนเดิม), แถบรับเปลี่ยนเป็นแถบสีเทา `#595959` 140×20px ไม่มีป้าย 🚨 191 👮, ลูกเปลี่ยนจากโล่ 🛡️ เป็นไอคอนลูกบอล 24px (`public/assets/g17/ball.svg`) และข้อความในเกมเรียก "ลูกบอล" แทน "โล่" — อัปเดต `docs/gdd/design-g17-scam-breaker.md`
- G18 จำให้ขึ้นใจ: ปรับหน้าตาระหว่างเล่นตาม Figma (node `3028:13081`) — พื้นหลังไล่สีฟ้าอ่อน, การ์ดหัวจอ "ด่าน n" แบบเดียวกับ G17 (แยกเป็นคอมโพเนนต์ `GameStageHeader` ใช้ร่วมกัน), กระดาน `#23233A` ปุ่มสีแบบยกนูนเหนือฐานสีเข้ม เรียงใหม่ แดง/เหลือง บน · เขียว/น้ำเงิน ล่าง พร้อมสีตาม Figma (`src/data/g18-simon-pads.json`, เสียงประจำปุ่มเดิม), วงกลมกลางจาก Figma และป้ายสถานะใต้กระดาน "จำปุ่มสีให้ดี" (ช่วงไฟกะพริบ) / "กดปุ่มสีตามที่เห็น" (ตาผู้เล่น) แทนแถบสถานะเดิม — **ซ่อนปุ่ม "ดูอีกครั้ง" ไว้ก่อน** ให้ตรงกับ Figma (เปิดคืนได้ที่ `SHOW_REPLAY_BUTTON`) และตัดข้อความแนะนำปุ่มนี้ออกจากหน้าเริ่มเกม — อัปเดต `docs/gdd/design-g18-memory-pads.md`
- G19 เรียงผลไม้: ปรับหน้าตาระหว่างเล่นตาม Figma (node `3028:13037`) — พื้นหลังไล่สีเขียวอ่อน, การ์ดหัวจอ "สลับได้อีก n" / "คะแนน n" (`GameStageHeader`, ตัวเลข "+ N" ยังนับเข้าคะแนนเหมือนเดิม), เอาแผงกระดานออก บล็อก 64px ห่าง 8px/12px สีพื้นและขอบตามชนิดผลไม้, ผลไม้เปลี่ยนจากอีโมจิเป็นไอคอน SVG จาก Figma (`public/assets/g19/`) หน้าตาเหมือนกันทุกเครื่อง, มือสาธิต/การแตะ-ลากคำนวณตำแหน่งตามช่องว่างใหม่ — **ซ่อนบรรทัดคำแนะนำใต้กระดาน**ให้ตรงกับ Figma (เปิดคืนได้ที่ `SHOW_TIP`), กดค้างที่ผลไม้ = ผลนั้นขึ้นกรอบน้ำเงินทึบ และระหว่างลาก ช่องที่จะสลับด้วยขึ้นกรอบประน้ำเงิน (แม้สลับแล้วจะไม่เรียง) — อัปเดต `docs/gdd/design-g19-fruit-match.md`
- G20 ผักบุ้งลอยฟ้า: ปรับหน้าตาระหว่างเล่นตาม Figma (node `3028:13071`) — พื้นหลังไล่สีเขียวอ่อนแทนน้ำเงิน-แดง-เหลือง, การ์ดหัวจอ "โยนได้อีก n" / "ด่าน n" (`GameStageHeader`), สนามไม่มีกรอบ/เงา, ผักเปลี่ยนจากอีโมจิ 🥬 เป็นไอคอนบรอกโคลีจาก Figma (`public/assets/g20/broccoli.svg` — ภาพชั่วคราว ชื่อ/ข้อความยังเรียก "ผักบุ้ง") — **คงชามไว้** (ไม่เปลี่ยนเป็นจาน+มีด-ส้อมแบบใน Figma) และ**ซ่อนกระทะไว้ก่อน** (โค้ดวาดยังอยู่ เปิดคืนได้ที่ `SHOW_PAN`; ข้อความ "แตะที่กระทะ" เปลี่ยนเป็น "แตะที่ผัก" ระหว่างซ่อน) — ลูกศรเล็งหยุดก่อนถึงนิ้ว 48 หน่วยสนาม (~35px) ให้ปลายลูกศรอยู่ใต้นิ้วเล็กน้อย นิ้วไม่บัง (แรงโยนคิดจากระยะลากเต็มเหมือนเดิม) ขอบลูกศรเปลี่ยนจากขาวเป็นเทาเข้มให้เห็นบนพื้นเขียวอ่อน และลูกศรวาดทับชาม (เดิมอยู่ใต้ชาม) — อัปเดต `docs/gdd/design-g20-veggie-toss.md`

**Bump rationale:** ปรับหน้าตาระหว่างเล่นของเกมสนุก G17–G20 ตาม Figma (การ์ดหัวจอร่วม `GameStageHeader`) พร้อมไฮไลต์ตอนกด/ลากใน G19 และลูกศรเล็งของ G20 ต่อจาก 0.18.5 จึงอัปเดต PATCH จาก `0.18.5` เป็น `0.18.6` ตามที่ผู้ใช้กำหนด

## [0.18.5] - 2026-10-09

### Added
- กระดานคะแนนของเกมสนุก G18 จำให้ขึ้นใจ, G19 เรียงผลไม้ และ G20 ผักบุ้งลอยฟ้า: กด "จบเกม" แล้วไปหน้ากรอกชื่อ/กระดานคะแนนแบบเดียวกับ G13 (ใช้สถิติดีที่สุดตั้งแต่เปิดเกม) และแสดงในรายการเกมของเมนู "กระดานคะแนน" — **ยังไม่ส่ง/ดึงคะแนนจากฐานข้อมูล** คะแนนเก็บในเครื่องผู้เล่นเท่านั้นผ่าน `localLeaderboardService` (localStorage, คะแนนดีที่สุดต่อผู้เล่น) จึงเห็นเฉพาะคะแนนที่เล่นบนเครื่องนั้น; API ยังปฏิเสธ gid ของสามเกมนี้ตามเดิม รอต่อฐานข้อมูลภายหลัง (ดู `LOCAL_LEADERBOARD_GAMES` ใน `src/lib/leaderboard.ts`)

### Changed
- ซ่อนแถบด้านบน (☰ + โลโก้) ระหว่างเล่นเกม (`/lessons/[id]/game`) ทั้งเกมเพื่อการเรียนรู้และเกมสนุก — ปุ่ม "DEV ข้าม" (เฉพาะ build dev/QA) ย้ายไปลอยมุมขวาบนแทนบนหน้าเกม
- ปุ่ม "ต่อไป" ในการ์ดคะแนนหลังจบเกม (`GameScoreCard`) ใช้แอนิเมชันกด/ปล่อยแบบเดียวกับ `Button3D` (เดิมหน้าปุ่มกระโดดลง 6px ทันที)

**Bump rationale:** เพิ่มกระดานคะแนนในเครื่องให้ G18–G20 ซ่อนแถบด้านบนตอนเล่นเกม และแอนิเมชันปุ่มหน้าจบเกม ต่อจาก 0.18.4 จึงอัปเดต PATCH จาก `0.18.4` เป็น `0.18.5` ตามที่ผู้ใช้กำหนด

## [0.18.4] - 2026-10-09

### Changed
- หน้าเลือกบทเรียน (`src/app/lessons/page.tsx`): การ์ดเลือกโหมด การ์ดหมวดหมู่ การ์ดรายการเกม/วิดีโอ และปุ่ม "ย้อนกลับ" ใช้แอนิเมชันกด/ปล่อยแบบเดียวกับ `Button3D` ผ่านตัวช่วย `Press3D` — ฐานสีเทาเป็นชั้นของตัวเองอยู่ใต้หน้าการ์ด 8px หน้าการ์ดเลื่อนลงทับแบบนุ่มใน 90ms ฐานซ่อนเมื่อทับสนิทแล้ว และกลับมาทันทีตอนปล่อย (เดิมแค่ขยับทั้งใบลง 2px)
- ปุ่มตอบในเกม (`GameAnswerButton` — G1 จริงหรือมั่ว, G3 เอไอ หรือ ของจริง, G6 จำลองแชทไลน์ รวมถึง G16 และ GP5 ที่ใช้ปุ่มเดียวกัน): หน้าปุ่มเลื่อนลงแบบนุ่มใน 90ms พร้อมเงาขอบที่หดเหลือ 0 ด้วยสีเดิมและความเร็วเท่ากัน ขอบล่างจึงอยู่กับที่ ไม่กระพริบกลางการกด (เดิมกระโดดลงและเงาหายในทีเดียว); ขอบ/ระยะกดเป็น 8px × `--gp-s` ย่อตามจอเล็กเหมือนตัวปุ่ม

### Fixed
- การ์ดในหน้าเลือกบทเรียนที่ข้อความยาวจนขึ้นหลายบรรทัด (เช่น ชื่อคลิปวิดีโอ) ไม่เสียขอบสามมิติสีเทาอีก — เดิมปุ่มนอกมีแค่ความสูงขั้นต่ำ หน้าการ์ดที่สูงขึ้นจึงบังฐานจนมิด

**Bump rationale:** ขัดเกลาแอนิเมชันกด/ปล่อยของปุ่มในหน้าเลือกบทเรียนและปุ่มตอบในเกม ต่อจาก 0.18.3 จึงอัปเดต PATCH จาก `0.18.3` เป็น `0.18.4` ตามที่ผู้ใช้กำหนด

## [0.18.3] - 2026-10-09

### Changed
- ระยะใต้ปุ่มในแถบปุ่มล่างจอ (ปุ่มไปต่อ/ปุ่มตอบ ทั้ง 28 จุด: หน้าลงทะเบียน หน้าแรก บทเรียน คลิป แบบประเมินตนเอง หน้าจบ `GameIntro` และเกม G1/G3/G6/G16–G20/GP5) ลดจาก 64px เป็น 36px ทุกอุปกรณ์/เบราว์เซอร์ — คง 64px เฉพาะ Safari บน iPhone ที่แถบ URL อยู่ล่างจอทับหน้าเว็บ; ใช้ utility ใหม่ `pb-action-bar` / `gp-pb-action-bar` (ตัว `gp-` ย่อตาม `.gp-compact`) อ่านค่าจากตัวแปร `--action-bar-pb` ใน `src/app/globals.css`
- ตรวจจับ Safari บน iPhone ด้วยสคริปต์ inline ใน `src/app/layout.tsx` (รันก่อน paint แรก ปุ่มไม่กระโดด) → ตั้ง `data-ios-safari` บน `<html>` — ไม่นับเบราว์เซอร์อื่นบน iPhone ที่ใช้ WebKit เหมือนกัน (Chrome, Firefox, Edge, LINE, Facebook, Instagram ฯลฯ) และ iPad (แถบ URL อยู่บน)
- `AGENT.md`: แถบปุ่มล่างจอใหม่ให้ใช้ `pb-action-bar` แทน `pb-[64px]`

**Bump rationale:** ปรับระยะใต้ปุ่มล่างจอให้กินพื้นที่น้อยลงนอก Safari บน iPhone ต่อจาก 0.18.2 จึงอัปเดต PATCH จาก `0.18.2` เป็น `0.18.3` ตามที่ผู้ใช้กำหนด

## [0.18.2] - 2026-10-09

### Added
- `Button3D` prop `inactive`: สีเทาแบบปุ่มปิดใช้งาน (Figma "Def-def") แต่ยังกดได้และยังมีแอนิเมชันกด — บอก screen reader ว่ายังใช้ไม่ได้ผ่าน `aria-disabled`; `disabled` เดิมไม่เปลี่ยน (เทาและกดไม่ได้)

### Changed
- หน้าลงทะเบียน (ที่อยู่ — `src/app/consent/location/page.tsx`): ปุ่ม "ยินยอมและเริ่มเรียนรู้" เป็นสีเทาจนกว่าจะเลือกจังหวัด/อำเภอ/ตำบลและติ๊ก PDPA ครบ แต่ยังกดได้ — กดตอนยังไม่ครบจะไม่ submit แต่ไฮไลต์ช่องที่ขาด (ขอบ/พื้นแดง + ข้อความแดงชิดซ้ายพร้อมไอคอน 20px `#D92D20`) เลื่อนหน้าไปหาช่องแรกที่ขาด (ช่องติ๊ก PDPA อาจอยู่นอกจอบนมือถือ) โฟกัสช่องนั้น และสั่นช่องที่ขาดสั้น ๆ (ไม่สั่นถ้าเปิด reduced motion) พร้อมยิง event `consent_submit_incomplete` — นับเฉพาะช่องที่กดเลือกได้แล้ว และข้อความหายเองทีละช่องเมื่อกรอกแล้ว

### Fixed
- เลือกอำเภอแล้วไม่เลือกตำบลแรกให้อัตโนมัติอีก — ผู้เล่นต้องเลือกตำบลเอง ป้องกันการข้ามช่องนี้แล้วได้ข้อมูลที่ไม่ตรงจริง

**Bump rationale:** ปรับการตรวจข้อมูลที่ยังกรอกไม่ครบและแก้การเลือกตำบลอัตโนมัติในหน้าลงทะเบียนที่อยู่ ต่อจาก 0.18.1 จึงอัปเดต PATCH จาก `0.18.1` เป็น `0.18.2` ตามที่ผู้ใช้กำหนด

## [0.18.1] - 2026-10-09

### Changed
- หน้าลงทะเบียน (ที่อยู่ — `src/app/consent/location/page.tsx`): เปิดรายการได้ทีละอัน ระหว่างเปิดหน้าเพจเลื่อนไม่ได้ (เลื่อนได้แค่ในรายการ) และกดปุ่ม "ยินยอมและเริ่มเรียนรู้" ไม่ได้ — แตะตรงปุ่มแค่ปิดรายการ ไม่ submit; รายการวาดชั้นบนสุด (portal) ทับปุ่มยินยอมได้ แสดงอย่างน้อย 3 ตัวเลือก (น้อยกว่านี้เฉพาะเมื่อมีตัวเลือกไม่ถึง 3) สูงสุด 320px ตามที่เหลือถึงขอบจอ — ถ้าใต้ปุ่มที่ไม่พอ 3 ตัวเลือก เลื่อนหน้าขึ้นให้ก่อน; ยังเลื่อนออกมาจากใต้ปุ่มเหมือนเดิม (ตัดที่ขอบล่างปุ่ม)
- หน้าลงทะเบียนทั้งสองขั้นและรายการ dropdown ใช้ `CustomScrollArea` — scroll bar แสดงตลอดเมื่อเนื้อหาเกินกรอบในทุกเบราว์เซอร์ (รวม iOS Safari / LINE in-app ที่ scroll bar ปกติซ่อนเอง) รางเทา `#D9D9D9` + thumb `#7F7F7F` แบบเดียวกับ `GameSolutionCard` (`src/lib/scrollbarStyles.ts`); `CustomScrollArea` เพิ่ม prop เสริม `scrollRef` / `locked` / `maxHeight` / `contentProps` (ที่ใช้อยู่เดิมไม่กระทบ)

### Fixed
- ปุ่ม `Button3D` (ปุ่มไปต่อทุกหน้า): ตอนกด/ปล่อยไม่มีเศษฐานปุ่มสีน้ำเงินเข้มค้างให้เห็นอีก — ฐานแยกเป็นชั้นของตัวเอง หน้าปุ่มเลื่อนลงทับแบบนุ่มใน 90ms (8px × `--gp-s`) ฐานซ่อนเมื่อหน้าปุ่มทับสนิทแล้ว และกลับมาทันทีตอนปล่อย ไม่สลับสีกลางการกด

**Bump rationale:** แก้บั๊กแอนิเมชันปุ่มไปต่อ และปรับพฤติกรรม dropdown / scroll bar ในหน้าลงทะเบียนที่เพิ่งออกใน 0.18.0 จึงอัปเดต PATCH จาก `0.18.0` เป็น `0.18.1` ตามที่ผู้ใช้กำหนด

## [0.18.0] - 2026-10-09

### Changed
- หน้าลงทะเบียน (ช่วงอายุ — `src/app/consent/page.tsx`, Figma 2917:16405): การ์ดช่วงอายุเป็นการ์ดพื้นขาวแบน ขอบเทา `#A5A5A5` ตัวอักษร `#7F7F7F` มีวงกลม radio ทางซ้าย (`/images/consent/radio-unselected.svg` จาก Figma) — ที่เลือกอยู่ = พื้นฟ้าอ่อน `#D9F1FA` ขอบ/ตัวอักษร/จุด radio สีฟ้า `#00A3E0` (เลิกใช้ปุ่มฟ้าสามมิติ)
- หน้าลงทะเบียน (ที่อยู่ — `src/app/consent/location/page.tsx`, Figma 2917:16418): ปุ่มเลือกจังหวัด/อำเภอ/ตำบลและช่องติ๊ก PDPA กลับมาใช้สีเทาตามดีไซน์แทนสีม่วงของธีม (ขอบ `#A5A5A5` ตัวอักษร/ลูกศร `#7F7F7F`, ช่องติ๊กขอบ `#D9D9D9`) — เลือกค่าแล้ว/ตัวเลือกที่เลือกอยู่/ติ๊กแล้ว ใช้ฟ้าอ่อน + ฟ้าแบบเดียวกับการ์ดช่วงอายุ; รายการตัวเลือกเป็นแถวเต็มกว้างสูง 62px คั่นเส้น `#D9D9D9` ตัวอักษร `#595959`
- รายการตัวเลือกที่อยู่เลื่อนลงมาจากใต้ปุ่ม (คลาส `dropdown-slide-down` ใน `src/app/globals.css`, ตัดขอบที่กลางปุ่มแบบ Figma Component 58) ลูกศรหมุนแบบนุ่ม — ถ้าเปิด reduced motion จะแค่ค่อย ๆ ปรากฏ ไม่เลื่อน
- G13: ย่อสไปรต์ทั้งเกมเป็น 0.9 เท่า (`SPRITE_SCALE`) ให้ไอศกรีมเรียงขวางจอมือถือได้ราว 5 ลูก — กติกา/ความเร็ว/จังหวะเวลาเท่าเดิม

**Bump rationale:** ปรับ UI ที่ผู้ใช้เห็นในหน้าลงทะเบียนทั้งสองขั้นตามดีไซน์ Figma ใหม่ + แอนิเมชันรายการ และขนาดสไปรต์ G13 จึงอัปเดต MINOR จาก `0.17.0` เป็น `0.18.0`

## [0.17.0] - 2026-10-07

### Changed
- ซ่อนแถบ progress ใต้ header ไว้ก่อน — `SHOW_PROGRESS_BAR = false` ใน `src/components/AppLayout.tsx` (โค้ดคำนวณ + event `flowStepProgress` ของเกมยังอยู่ครบ เปลี่ยนเป็น `true` เพื่อเปิดกลับ)
- G20 "ผักบุ้งลอยฟ้า": หน้าจบรอบใช้แบบเดียวกับ G18 / G19 (ถ้วยรางวัล, หัวข้อ "เก่งมาก!" สีดำ, บรรทัดคะแนนเดียว "เสิร์ฟลงจานได้ N จาน / ไปถึงเลเวล N", สถิติดีที่สุด, ปุ่ม `Button3D` "เล่นอีกครั้ง" + "จบเกม") แทนหัวข้อฟอนต์ Mali สีส้ม/ตัวเลขใหญ่/ปุ่มส้มเดิม — ไม่ได้จานเลยขึ้น "มาลองอีกรอบกัน!" พร้อมคำแนะนำวิธีโยน
- G20: ด้านในจานเป็นสีเทาไล่เฉด (ผนังด้านในไกลสว่าง ใต้ขอบหน้าเข้มขึ้น) แทนสีน้ำตาล และตัวจานด้านหน้าเริ่มจากแนวโค้งขอบหน้า ทำให้ครึ่งหน้าของปากจานเป็นสีเทาด้วย
- หน้าลงทะเบียน (ที่อยู่ — `src/app/consent/location/page.tsx` ใช้ทั้งโหมดปกติ/วิจัย): ปุ่มเลือกจังหวัด/อำเภอ/ตำบล ตัวเลือกในรายการ และช่องติ๊ก PDPA ใช้สีม่วงของธีม (`--primary`) — พื้นขาว ขอบม่วง 2px เท่ากันทุกด้าน ตัวอักษร/ลูกศร/เครื่องหมายถูกสีม่วง กดแล้วพื้นม่วงอ่อน ให้ดูออกว่ากดได้ (ไม่ใช้สีฟ้าเพราะจะดูเหมือนปุ่มไปต่อ) ปุ่มที่ยังกดไม่ได้คงสีเทา ตัวเลือกที่เลือกอยู่มี ✓ — ลูกศรวาด inline แทน `/images/consent/dropdown-arrow.svg` (ไฟล์ยังอยู่แต่ไม่มีใครใช้แล้ว)

### Fixed
- ปุ่ม "ข้าม" บน header ของหน้าคลิปเริ่มนับตั้งแต่หน้าชื่อคลิป "เริ่มชมคลิป" (URL เดียวกัน) — หน้าคลิปเป็นคนนับเองเมื่อเข้าช่วงวิดีโอแล้ว (ยังนับรวมเวลารอโหลด) แจ้ง header ผ่าน event `videoSkipReady` และปรับเวลาเป็น 5.59 วิ (`HEADER_SKIP_DELAY_MS`)

**Bump rationale:** ปรับ UI หลายจุดที่ผู้ใช้เห็น (ซ่อนแถบ progress, หน้าจบรอบ/จานของ G20, สีหน้าลงทะเบียน) พร้อม bug fix เวลานับปุ่มข้ามคลิป จึงอัปเดต MINOR จาก `0.16.0` เป็น `0.17.0`

## [0.16.0] - 2026-10-07

### Added
- หน้าแรก (`src/app/page.tsx`) แสดงเลขเวอร์ชัน + โหมดของ deployment เช่น `0.16.0 (normal)` / `(research)` ที่มุมซ้ายล่าง (15px — ข้อยกเว้นกฎ ≥ 20px ตามที่ผู้ใช้ขอ เพราะเป็นข้อมูลให้ทีมเช็ก ไม่ใช่เนื้อหาผู้เรียน)
- G13 "ต่อไอติม": ไอติม/ระเบิดสุ่มด้วย seed ตามวันที่ (เวลาไทย) ทุกคนได้ชุดเดียวกันทั้งวัน (ย้ายตัวสุ่มของ GP8 ไปเป็นโมดูลกลาง `src/lib/seededRandom.ts`) + บทฝึกเล่นด้วยมือสาธิตก่อนเริ่มจับเวลา (ลากซ้าย-ขวา / รับไอติม / หลบระเบิด) พร้อมลูกศรนำทาง — และรับไอติม/ระเบิดได้เฉพาะตอนตกถึงลูกบนสุดของหอเท่านั้น
- `GameHudBar` (`src/components/GameHudBar.tsx`) — แถบหัวจอระหว่างเล่นแบบ G13 ใช้ร่วมกันใน G13 / G18 / G19 / G20 ให้เกมสนุกหน้าตาเดียวกัน (ซ้าย = สิ่งที่เหลือ, ขวา = ผลงานพร้อมไอคอนถ้วย)
- เกม prototype ใหม่ GP8 "เรียงผลไม้" (`GP8FruitMatch.tsx`) — เกมเรียงผลไม้ 3 ผลขึ้นไป (match-3) เพื่อความสนุก (ไม่มีเนื้อหาบทเรียน) ดัดแปลงจากต้นแบบ HTML `candy crush4.HTML` ของทีม: กระดาน 5×5 ผลไม้ 5 ชนิด หน้าตาเดียวกับต้นแบบ (เพิ่มแผงกระดานใหญ่ 1 แผงรองผลไม้ทั้งหมด ข้อความบอกสถานะอยู่ใต้กระดาน เป็นตัวหนังสือล้วนไม่มีกล่อง 20px บรรทัดเดียว — ย่อข้อความให้สั้นพอดีจอ 320px) ลากหรือแตะ 2 ช่องที่ติดกันเพื่อสลับ เรียงแล้วผลไม้ย่อหายไป (450 ms) ผลไม้หล่นลงมาแทน (600 ms — ช้ากว่าต้นแบบให้มองทัน) และเรียงต่อเองได้ คะแนนที่เพิ่งได้ขึ้นเป็น "+ 30" ต่อท้ายคะแนนบนหัวจอ แล้วนับโอนเข้าคะแนน (คะแนนวิ่งขึ้น / "+ 30" วิ่งลง) ใกล้หมดแล้วตกลงจางหาย ใช้ครบ 20 ครั้งแล้วมีข้อความชม "เก่งมาก! 🎉" ลอยขึ้นกลางกระดาน (ตัวหนังสือล้วน จางเข้า/ออก) ก่อนไปหน้าคะแนน ด่านสุ่มด้วย seed ตามวันที่ (เวลาไทย) ทุกคนได้ด่านเดียวกันทั้งวัน (กระดานเริ่มต้น / ผลไม้ที่หล่นเติมรายคอลัมน์ / การสับกระดาน เหมือนกันหมด) — เปลี่ยนตัวจับเวลา 60 วิเป็นสลับได้ 20 ครั้ง (สลับแล้วไม่เรียงไม่เสียครั้ง) ตัดหน้า "จบเกม" เป็นหน้าคะแนนเชิงบวก + สถิติดีที่สุด ใช้ `GameIntro` แทนหน้าเริ่มของต้นแบบ เพิ่มมือสาธิต — รอบแรกเป็นบทสอนค้างจนกว่าจะเรียงได้ครั้งแรก หลังจากนั้นเป็นคำใบ้ตอนเริ่มรอบและเมื่อไม่ได้ขยับ 7 วิ (แตะแล้วหาย) (กรอบกะพริบ + มือ 👆 กดผลไม้ที่ควรลากแล้วเลื่อนไปช่องที่ต้องสลับ วนซ้ำ) และเมื่อไม่มีคู่ให้สลับแล้วจะจบรอบไปหน้าคะแนน (เดิมสับกระดานใหม่อัตโนมัติ — โค้ดยังเก็บไว้ สลับกลับได้ที่ `RULES.onNoMoves`) เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp8-fruit-match.md`
- เกม prototype ใหม่ GP9 "ผักบุ้งลอยฟ้า" (`GP9VeggieToss.tsx`) — เกมโยนผักบุ้งจากกระทะลงจาน (แนวชู้ตลูกบอลลงห่วง) เพื่อความสนุก (ไม่มีเนื้อหาบทเรียน) ยกฉากเล่นมาจากต้นแบบ HTML `shootball7.html` ของทีม: สนาม canvas 540×960 กระทะ/จาน/ผักบุ้ง พื้นหลังไล่สี ป้ายมนขาว ฟอนต์ Mali แตะครึ่งล่างแล้วลากนิ้วขึ้นเพื่อโยน (มีเส้นประเล็ง) ชิ่งกำแพงซ้าย-ขวาได้ ลงจานแล้วขึ้นเลเวล (จานกลางจอ → ย้ายที่ → เลื่อนไปมาเร็วขึ้นทีละนิด) — เปลี่ยนตัวจับเวลา 60 วิเป็นโยนได้ 15 ครั้ง ตัดหน้า "จบเกม" เป็นหน้าผลงานเชิงบวก (จำนวนจาน / เลเวลที่ไปถึง / สถิติดีที่สุด) ใช้ `GameIntro` แทนหน้าเริ่มของต้นแบบ เพิ่มแถบข้อความบอกสถานะ ผักบุ้งค้างบนจาน 0.9 วิก่อนขึ้นเลเวล จำกัดความเร็วจานสูงสุด 6 (ต้นแบบ 8) ฟิสิกส์คิดตามเวลาจริงให้จอ 120 Hz ไม่เร็วเกิน ย้ายป้ายจำนวนครั้ง/เลเวลขึ้นไปเหนือสนาม และเข้มสีตัวเลข/ปุ่มให้ contrast ผ่าน — เพิ่มฟอนต์ `mali` ใน `src/lib/fonts.ts`, เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp9-veggie-toss.md`

### Changed
- จำนวนข้อต่อรอบ: G1 "จริงหรือมั่ว" สุ่ม 3 ข้อจากคลัง 10 ข้อ (มั่ว 2 / จริง 1 คิดดาวตามสัดส่วนเหมือน G3), G3 "AI หรือ ของจริง" เหลือ 5 ข้อ (`questionsPerRound` 6 → 5), G6 "จำลองแชทไลน์" สุ่ม 3 สถานการณ์จาก 10 — ใช้เหมือนกันทุกโหมด
- โหมดของแอป (normal / research) ตั้งจาก env `APP_MODE` ฝั่ง server ต่อ deployment แทนปุ่มสลับใน dev (`src/lib/appMode.ts`)
- ข้ามคลิป placeholder ของ topic-2 และ topic-5 (เข้าเกมเลย และไม่แสดงในรายการวิดีโอของโหมดอิสระ)
- GP8 (ปัจจุบัน G19): ข้อความแนะนำใต้กระดานเป็นข้อความคงที่
- **เลิกสถานะ prototype ของ GP3/GP4/GP6/GP7/GP8/GP9 → เปลี่ยนรหัสเป็น G15–G20** (ต่อจากเลขที่ว่างถัดไป เพราะ G1–G14 ใช้ไปแล้ว): GP3 → **G15** ลองถาม AI, GP4 → **G16** คิดก่อนโพสต์, GP6 → **G17** โล่กันโกง, GP7 → **G18** จำให้ขึ้นใจ, GP8 → **G19** เรียงผลไม้, GP9 → **G20** ผักบุ้งลอยฟ้า — เปลี่ยนชื่อไฟล์ component (`G15AIChatSimulator.tsx` …), ข้อมูล (`src/data/g15-chat-items.json`, `g16-post-items.json`, `g17-levels.json`, `g18-simon-pads.json`), โฟลเดอร์ภาพ (`public/assets/g15-images/`, `g16-images/`), class CSS (`g19-guide-*`), `game_id` ใน event log (`G15`…`G20`; เดิม GP3 ใช้ตัวเล็ก `gp3`) และ seed stream ของ G19 (กระดานรายวันจึงต่างจากของเดิม) — design doc ย้ายจาก `docs/gdd/prototype/` ไป `docs/gdd/design-g15-ai-chat.md`, `design-g16-think-before-post.md`, `design-g17-scam-breaker.md`, `design-g18-memory-pads.md`, `design-g19-fruit-match.md`, `design-g20-veggie-toss.md` (สถานะเป็น 🔍 In QA) — GP1/GP2/GP5 ยังเป็น prototype เหมือนเดิม, utility `gp-compact`/`gp-*` คงชื่อเดิมเพราะใช้ร่วมกัน (bullet เก่าด้านล่างอ้างชื่อ/พาธเดิมก่อนเปลี่ยน)
- เปิด G15–G20 ใน **โหมดอิสระเท่านั้น** (ไม่อยู่ในโหมดเนื้อเรื่อง/โหมดวิจัย — `FLOW_SEQUENCE` ไม่เปลี่ยน): G15/G16/G17 อยู่หมวด "เกมเพื่อการเรียนรู้", G18/G19/G20 อยู่หมวด "เกมสนุก" (lesson id `g15`…`g20`, `src/app/lessons/page.tsx` + `src/app/lessons/[id]/game/page.tsx`) — จบเกมไปหน้าคะแนนแล้วกลับหน้าเลือกบทเรียนแบบเกมโหมดอิสระอื่น ยังไม่มีไอคอนเฉพาะเกมจึงใช้ไอคอนหมวดไปก่อน; Dev Game Hub ติดสถานะ "รอตรวจ QA"
- GP6 "โล่กันโกง": เปลี่ยนบล็อกจากกล่องข้อความมิจฉาชีพเป็น **บล็อกภาพ** — ทุกบล็อกเป็นบล็อกเปล่า (ไม่มีข้อความ) แต่ละด่านสุ่มภาพ 1 ภาพจากคลังภาพ G3 (`g3-questions.json`, ไม่ซ้ำกันในเกม) มาตัดแบ่งตามตำแหน่งบล็อก/กำแพงบนกริด เรียงต่อกันเห็นเป็นภาพเดียว (กำแพงทึบเป็นส่วนของภาพแบบหรี่มืด + ลายเฉียง) หน้าจบด่านแสดงภาพเต็มพร้อมเฉลยมีไอคอนกำกับ (AI / ตัดต่อ / ภาพจริง) + คำอธิบาย + `aiDisclosure` จาก G3 แทนรายการข้อความ — ไฟล์ข้อมูลเปลี่ยนชื่อเป็น `src/data/gp6-levels.json` (เหลือแค่ผังด่าน ตัดชุดข้อความออก), event log เปลี่ยน field เป็น `picture_id` / `pictures`, อัปเดต `docs/gdd/prototype/design-gp6-scam-breaker.md`
- GP6 "โล่กันโกง": **เอากำแพงทึบทำลายไม่ได้ออกจากเกม** — ช่อง `#` ในผังด่าน 2–3 (`src/data/gp6-levels.json`) เปลี่ยนเป็นบล็อกทำลายได้ (ภาพยังเต็มกริด ทั้ง 3 ด่านจึงเป็นกริดเต็ม 10×6 เหมือนกัน) ตัดโค้ดกำแพง (ชนเด้ง / วาดลายเฉียง) ออกจาก `GP6ScamBreaker.tsx` และ event `enter_level` ตัด field `walls` — อัปเดต `docs/gdd/prototype/design-gp6-scam-breaker.md`
- GP6 "โล่กันโกง": **บล็อกทุกก้อนเป็นขนาด 1×1 ช่อง ทุกด่าน** (เดิมกว้างสุ่ม 1–3 ช่อง) — ด่านละ 60 ก้อน ตัด `BRICK_MAX_SPAN` / field `span` ออกจากโค้ด — อัปเดต `docs/gdd/prototype/design-gp6-scam-breaker.md`
- GP6 "โล่กันโกง": มุมบล็อกเป็น **มุมฉากเหลี่ยม** (เดิมมุมมน 8px) — ทั้งตัวภาพและเส้นขอบ
- GP6 "โล่กันโกง": บล็อกชิดกันไม่มีช่องว่าง (`BRICK_INSET` 2 → 0, เดิมห่างกัน 4px) เหลือแค่เส้นขอบขาวบาง ๆ คั่นระหว่างบล็อก
- GP7 "จำให้ขึ้นใจ": เหลือ **1 ชีวิตต่อรอบ** — กดผิดครั้งเดียวจบรอบไปหน้าคะแนนทันที และ**ไม่เฉลยปุ่มที่ถูก** (ตัดการเล่นซ้ำแบบช้า กรอบประบอกปุ่มที่ถูก และข้อความบอกชื่อสีหลังกดผิด) ข้อความหน้าแนะนำบอกกติกาใหม่ / ตัดจุดนับขั้นใต้กระดานและปุ่มเปิด/ปิดเสียง (เสียงเปิดตลอด) / หัวจอเปลี่ยนเป็นแบบและสีเดียวกับ GP8 (ป้าย "ด่าน" ตัวเล็กเหนือตัวเลขด่านตัวใหญ่ สีส้มเข้ม บนพื้น #F6F8F1) ปุ่ม QA ข้ามด่าน (เฉพาะ dev) ย้ายไปกลางหัวจอและใช้คำว่า "จบรอบ" แบบ GP8 / event `wrong_press` ตัด field `ends_run`, `level_complete` ตัด `level_misses` — อัปเดต `docs/gdd/prototype/design-gp7-memory-pads.md`

### Fixed
- ปุ่ม "ข้าม" บน header ของหน้าคลิป (โผล่หลังเข้าหน้า 5 วิ) หายไปจาก merge `0785525` ที่แก้ conflict ทับ — นำกลับมาใน `AppLayout.tsx` + ตัวจัดการ `videoSkipRequest` ในหน้าคลิป (log `video_skip_manual`)

**Bump rationale:** ฟีเจอร์ใหม่หลายรายการตั้งแต่ `0.15.0` (เปิด G15–G20 ในโหมดอิสระ, บทฝึกเล่น/seed รายวันของ G13, แถบหัวจอร่วมของเกมสนุก, เลขเวอร์ชันบนหน้าแรก, ตั้งโหมดผ่าน `APP_MODE`) พร้อม bug fix ปุ่มข้ามคลิป จึงอัปเดต MINOR จาก `0.15.0` เป็น `0.16.0`

## [0.15.0] - 2026-10-01

### Added
- เกม prototype ใหม่ GP7 "จำให้ขึ้นใจ" (`GP7MemoryPads.tsx` + `src/data/gp7-simon-pads.json`) — เกมจำลำดับไฟแบบ Simon เพื่อความสนุก (ไม่มีเนื้อหาบทเรียน) ดัดแปลงจากต้นแบบ HTML `simon10.html` ของทีม: กระดาน/ปุ่ม 4 สีหน้าตาเดียวกับต้นแบบ เล่นไม่จำกัดด่าน (ด่าน n มีไฟ n ดวง) คะแนน = จำนวนด่านที่ผ่าน + สถิติดีที่สุด มีเสียงโทนประจำปุ่ม จุดนับขั้น และปุ่ม "ดูอีกครั้ง" — ตัดหน้า "จบเกม" ออก กดผิดครั้งแรกในด่านจะเฉลยปุ่มที่ถูกแล้วเล่นซ้ำช้าลง ครั้งที่ 2 จบรอบด้วยหน้าคะแนนเชิงบวก เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp7-memory-pads.md`

### Changed
- ไอคอนเกมชุดใหม่ (`public/assets/icons/`) ใช้ในหน้าเลือกบทเรียน (`src/app/lessons/page.tsx`), หน้าแนะนำของ G1 / G3 / G6 / G13 และ leaderboard — G13 เปลี่ยนจากกรวยวาฟเฟิล SVG เป็นรูปไอติม
- `GameIntro`: เมื่อใช้รูปไอคอนเกม (`imageSrc`) ไอคอนใหญ่ขึ้นเป็น 264px และจัดชิดบน แบบอื่นยังจัดกึ่งกลางเหมือนเดิม

**Bump rationale:** เพิ่มเกม prototype ใหม่ GP7 (ฟีเจอร์ใหม่ ไม่ใช่แค่ bug fix) พร้อมไอคอนเกมชุดใหม่ จึงอัปเดต MINOR จาก `0.14.0` เป็น `0.15.0`

## [0.14.0] - 2026-10-01

### Added
- เกม prototype ใหม่ GP3 "ลองถาม AI" (`GP3AIChatSimulator.tsx` + `src/data/gp3-chat-items.json`) — จำลองหน้าแชท Generative AI ให้เลือกถาม 3 เรื่อง เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp3-ai-chat.md`
- เกม prototype ใหม่ GP4 "คิดก่อนโพสต์" (`GP4ThinkBeforePost.tsx` + `src/data/gp4-post-items.json`) — จำลองหน้าสร้างโพสต์ 6 โพสต์ ให้อ่านแล้วเลือก "โพสต์เลย / ไม่โพสต์" (ปุ่มชุดเดียวกับ G6) เฉลยจุดที่เปิดเผยข้อมูลส่วนตัวของตัวเอง ครอบครัว และลูกหลาน เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp4-think-before-post.md`
- เกม prototype ใหม่ GP5 "คลิปจริง หรือ คลิปปลอม" (`GP5RealOrFakeVideo.tsx` + `src/data/gp5-video-items.json`) — เลย์เอาต์/flow เดียวกับ G3 แต่เปลี่ยนโจทย์จากภาพเป็นคลิปวิดีโอ (AI / Deepfake / คลิปจริง) มีปุ่มเปิดเสียงและดูเต็มจอ รองรับทั้งไฟล์คลิปในโปรเจกต์และฝังคลิป YouTube — ตอนนี้มี 6 คลิปจาก YouTube (ปลอม 3 จริง 3) เล่นครบทุกข้อสลับลำดับ เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp5-real-or-fake-video.md`
- เกม prototype ใหม่ GP6 "โล่กันโกง" (`GP6ScamBreaker.tsx` + `src/data/gp6-scam-phrases.json`) — เกมเด้งลูกทำลายบล็อก ดัดแปลงจากต้นแบบ HTML `ballbounce.html` ของทีม: ลากแถบเบอร์ตำรวจ 191 รับโล่ 🛡️ ให้เด้งไปทำลายบล็อกข้อความมิจฉาชีพ 3 ด่าน วางบนกริด 10×6 ตามผังใน JSON (บล็อกกว้างตามความยาวข้อความ, ด่าน 2–3 มีกำแพงทึบทำลายไม่ได้, โล่เร็วขึ้นทีละน้อยทุกครั้งที่เด้งจากแถบ (เพดาน 1.5 เท่า)) และเปิดข้อความใหม่ด่านละ 4 ข้อ (4 → 8 → 12) ข้อความละ 1 กล่องต่อด่าน ช่องที่เหลือเติมกล่องเปล่าสีเขียวขนาดสุ่มจนเต็มกริด ต้องทำลายทุกกล่อง (ยกเว้นกำแพงทึบ) จึงผ่านด่าน จบด่านอธิบายข้อความที่เพิ่งเจอทีละข้อ ตัดตัวจับเวลา/เกมโอเวอร์ และไอเทมที่ทำให้เล่นยากขึ้นออกตามกติกา accessibility เข้าถึงผ่าน Dev Game Hub, design doc ที่ `docs/gdd/prototype/design-gp6-scam-breaker.md`
- Dev Game Hub ส่ง prop `onExit` (optional) ให้เกม เพื่อให้ prototype กลับหน้ารวมเกมได้จากปุ่มในหน้าจบเอง

### Changed
- ย่อ UI ของเกม GP3–GP6 บนมือถือจอเล็ก/เตี้ย: เพิ่มคลาส `.gp-compact` + utility `gp-*` (เช่น `gp-h-104`, `gp-text-24`, `gp-tap-min-h-56`) ใน `src/app/globals.css` — ระยะห่าง/ความสูง/ไอคอนย่อเหลือ 82% (จอสูง ≤ 780px หรือกว้าง < 375px) และ 68% (จอสูง ≤ 660px) ตัวอักษรย่อน้อยกว่าและไม่ต่ำกว่า 18px ปุ่มกดยังสูง ≥ 48px — canvas ของ GP6 อ่านค่าสเกลเดียวกันจาก CSS
- คอมโพเนนต์ร่วม `GameIntro`, `GameSolutionCard`, `Button3D`, `GameAnswerButton` เปลี่ยนมาใช้ utility `gp-*` แต่ค่าเริ่มต้นเป็น 1 จึงแสดงผลเหมือนเดิมทุกที่ที่ไม่อยู่ใน `.gp-compact` (หน้า consent / lessons / G1 / G3 / G6 ฯลฯ ไม่เปลี่ยน)

### Fixed
- GP3 "ลองถาม AI": คำถามให้เลือกบังข้อความตอบของ AI บนจอเล็ก — ย่อปุ่มตัวเลือกเหลือสูง 48px (ระยะห่าง/บรรทัดแน่นขึ้น) และซ่อน app bar + ช่องพิมพ์จำลองบนจอเล็ก (จอสูง ≤ 780px หรือกว้าง < 375px) ด้วยคลาสใหม่ `gp-hide-compact` ใน `src/app/globals.css`

**Bump rationale:** เพิ่มเกม prototype ใหม่ GP3–GP6 และระบบย่อ UI จอเล็ก `.gp-compact` (ฟีเจอร์ใหม่ ไม่ใช่แค่ bug fix) จึงอัปเดต MINOR จาก `0.13.0` เป็น `0.14.0`

## [0.13.0] - 2026-09-18

### Added
- ระบบ Pre/Post-test (self-assessment): หน้าจอชุดใหม่ใต้ `src/app/self-assessment/[phase]/` (คำถาม → หน้าจบ) พร้อม `selfAssessmentPhase.ts` และชุดคำถาม `self-assessment-items.json`
- เกมใหม่ 2 เกม (GenAI Drag and Drop, prototype): `GP1PromptBuilder.tsx` และ `GP2PromptBuilder.tsx` เข้าถึงผ่าน Dev Game Hub
- สลับโหมด normal/research สำหรับ dev — คุมผ่าน `progressService.ts` และปุ่มใน `AppLayout.tsx` เพื่อแยก flow ทดสอบกับ flow จริง

### Changed
- ปรับ UI ของหน้า consent, lessons, game, video, summary และ complete ให้ใช้ดีไซน์ใหม่ (`Button3D`, `GameAnswerButton`, `GameScoreCard`, `GameSolutionCard`, `CompletionCard`) แทนปุ่ม/การ์ดเดิม — กระทบ `G1FactCheck`, `G3AIOrNot`, `G6LineSimulation`, `G11StopTheFinger`, `G13ScoopStacker`
- ย้ายหน้าเลือกจังหวัด/ตำแหน่งใน consent ไป `src/app/consent/location/page.tsx` แยกจากหน้า consent หลัก

**Bump rationale:** เพิ่มฟีเจอร์ใหม่หลายส่วน (pre/post-test, เกม GP1/GP2, โหมด normal/research) จึงอัปเดต MINOR จาก `0.12.3` เป็น `0.13.0`

## [0.12.3] - 2026-08-18

### Fixed
- ชื่อเกมใน popup เลือกกระดานคะแนน (US-CF-52) ไม่ตรงกับฐานข้อมูล (ขึ้นชื่อเก่า hardcode) — ถอดชื่อ hardcode ออกจาก config ทั้งหมด และให้โหลดชื่อจากตาราง `game_id` ผ่าน endpoint ใหม่ `GET /api/leaderboard/games`; popup มี state loading/error ระหว่างดึงข้อมูล

**Bump rationale:** แก้บั๊กชื่อเกมหลุดจาก DB โดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.12.2` เป็น `0.12.3`

## [0.12.2] - 2026-08-18

### Changed
- รวมงานจาก branch `cc-dev` (merge เข้าสู่ `staging`): ถอดไอคอนผู้ใช้ (avatar) ออกจากมุมมองแชท/ข่าว — `G6LineSimulation.jsx`, `NewsMessageView.jsx`

**Bump rationale:** รวม (merge) การถอดไอคอนผู้ใช้จาก branch `cc-dev` เป็นการปรับ UI โดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.12.1` เป็น `0.12.2`

## [0.12.1] - 2026-08-18

### Changed
- รวมงานจาก branch `cc-dev`: ปรับสีปุ่มและตั้งธีมสีของแอปเป็นโทนม่วง (purple) เป็นค่าคงที่ — กระทบ `globals.css`, `layout.tsx`, `AppLayout.tsx`, หน้า video/leaderboard และคอมโพเนนต์เกม G1/G3/G6/G8/G11/G13

**Bump rationale:** รวม (merge) การปรับสีปุ่ม/ธีมจาก branch `cc-dev` โดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.12.0` เป็น `0.12.1`

## [0.12.0] - 2026-08-18

### Added
- เปิดกระดานคะแนนจากเมนูได้ (US-CF-52): navigation drawer มีปุ่ม "กระดานคะแนน" เปิด popup เลือกเกม (`LeaderboardGamePicker`) แสดงเฉพาะเกมที่เก็บคะแนน (`BROWSABLE_LEADERBOARD_GAMES`; ตอนนี้ = G13) แต่ละ slot มีไอคอน + ชื่อเกม
- หน้า Leaderboard รองรับโหมด browse (`?view=browse`): เหรียญบนสุดเป็น trophy, แสดง "กระดานคะแนน" + ชื่อเกม, ไม่มีชื่อผู้เล่น/ไฮไลต์ และไม่เรียก API ด้วย `player_uuid`; ปุ่มล่างเป็น "เลือกเกม" เปิด popup เพื่อสลับเกม
- `LeaderboardGame` เพิ่มฟิลด์ `icon` และผูก `/assets/g13-waffle-cone.svg` ให้ G13

### Documentation
- เพิ่ม [US-CF-52](./agile/user-stories/archives/US-CF-52.md) และซิงก์ [Application Flow](./software/04-application-flow.md) / [Screen Design](./software/05-screen-design.md)

**Bump rationale:** เพิ่มฟีเจอร์ใหม่ (เปิด/เลือกดูกระดานคะแนนจากเมนูแบบ browse) จึงอัปเดต MINOR จาก `0.11.8` เป็น `0.12.0`

## [0.11.8] - 2026-08-18

### Changed
- หน้า Leaderboard (US-CF-50) จัดคะแนนในกล่องให้อยู่กึ่งกลาง (`text-center`) แทนชิดขวา
- แถวของผู้เล่นปัจจุบันใช้กรอบสีสว่างเพื่อไฮไลต์: อันดับ 1–3 ใช้สีสว่างของอันดับนั้น (`bg`), อันดับ 4 ลงไปใช้สีหลักของแอป (`--primary`)

**Bump rationale:** ปรับรายละเอียด UI หน้ากระดานคะแนน (จัดกึ่งกลางคะแนน + ไฮไลต์แถวผู้เล่น) โดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.11.7` เป็น `0.11.8`

## [0.11.7] - 2026-08-18

### Added
- หน้า Leaderboard (US-CF-50) แสดงอันดับจริงของผู้เล่นบนเหรียญหัวหน้าจอเสมอ แม้จะหลุดจาก top-10 ที่แสดงบนกระดาน — `GET /api/leaderboard` เพิ่ม field `currentPlayer` ที่คำนวณ `DENSE_RANK` ข้ามทั้งเกม (ไม่ติด `LIMIT`); client ใช้เป็น fallback ของอันดับและคะแนน โดยไม่เพิ่มแถวผู้เล่นเข้าลิสต์

**Bump rationale:** เพิ่มความสามารถให้ผู้เล่นนอก top-10 เห็นอันดับตัวเอง (field API ใหม่ + พฤติกรรม) เป็นส่วนขยายเล็กภายใน US-CF-50 จึงอัปเดต PATCH จาก `0.11.6` เป็น `0.11.7`

## [0.11.6] - 2026-08-18

### Changed
- หน้า Leaderboard (US-CF-50) เปลี่ยนไอคอนถ้วยเป็นเลขอันดับ และทาสีแถว/กล่องคะแนนตามอันดับ 1–3 (ทอง/เงิน/ทองแดง) ส่วนอันดับ 4 ลงไปใช้การ์ดขาว + กล่องคะแนนเทา `#9F9F9F`
- ปรับทรงให้ตรงดีไซน์: การ์ดแถวเป็นสี่เหลี่ยมมุมมน `rounded-[22px]` และกล่องคะแนนเป็นแคปซูล `rounded-full`
- ลดความสูงแถวให้กระชับ (`min-h-[82px]`→`min-h-[60px]`, วงกลมอันดับ 56px→48px, ช่องไฟระหว่างแถว `gap-3`→`gap-2.5`)
- พื้นหลังการ์ดอันดับ 1–3 เป็น gradient ไล่จากสีเข้มของอันดับด้านซ้ายไปสีปกติด้านขวา และเปลี่ยนขอบวงกลมเลขเป็นสีสว่างของอันดับให้เด้งบน gradient
- ชื่อผู้เล่นขนาด 26px; อันดับ 1–3 เป็นสีขาว + `text-shadow: 0 2px 4px rgba(0,0,0,0.5)` ให้อ่านชัดบนพื้นสี ชื่อยาวตัดด้วย ellipsis
- แคปซูลใต้ชื่อเกมเป็น `{ชื่อ} ได้รับ {คะแนน} คะแนน` (จัดกึ่งกลางแบบ `w-fit`; ชื่อยาวตัดเป็น `…` โดยคงส่วน "ได้รับ N คะแนน")
- เหรียญอันดับของผู้เล่นบนหัวหน้าจอ (`HeaderRankBadge`) ขยายเป็น 100×100px และแสดงทุกอันดับ อันดับ 4 ลงไปเป็นเหรียญเทา ขอบเทาเข้ม `#787878`

**Bump rationale:** ปรับ UI หน้ากระดานคะแนนให้ตรงดีไซน์ (US-CF-50) โดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.11.5` เป็น `0.11.6`

## [0.11.5] - 2026-08-18

### Changed
- หน้า Consent ใส่กรอบ/พื้นหลังการ์ดให้ข้อ 1 (ช่วงอายุ) ให้สอดคล้องกับข้อ 2 (พื้นที่) และถอดไอคอน location ออกจากหัวข้อพื้นที่

**Bump rationale:** ปรับ UI หน้ายินยอมให้สม่ำเสมอ ไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.11.4` เป็น `0.11.5`

## [0.11.4] - 2026-08-18

### Changed
- หน้า Consent ถอดระบบเช็คตำแหน่งจาก GPS เหลือเฉพาะการเลือกจังหวัด/อำเภอ/ตำบลเอง เพราะพิกัดมักไม่ตรง และผู้เรียนอาจต้องการกรอกบ้านเกิดหรือที่อยู่ปัจจุบันตามความประสงค์

### Documentation
- บันทึกผลตอบรับ [FB-2026-08-18 GPS Consent](./agile/feedback/FB-2026-08-18-gps-consent.md) และซิงก์สเปกพื้นที่แบบแมนนวลในเอกสารซอฟต์แวร์/GDD/แนวทางเขียนโค้ด

**Bump rationale:** ถอด GPS จากหน้า Consent ตาม feedback โดยไม่เพิ่มฟีเจอร์ใหม่ จึงอัปเดต PATCH จาก `0.11.3` เป็น `0.11.4`

## [0.11.3] - 2026-08-18

### Changed
- หน้า Landing ถอดกรอบ teal, พื้นเขียวอ่อน และเงารอบโลโก้ออก ให้ไอคอนแอปวางบนพื้นขาวโดยตรง

**Bump rationale:** ปรับภาพโลโก้หน้าแรกโดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.11.2` เป็น `0.11.3`

## [0.11.2] - 2026-08-18

### Fixed
- ปุ่ม "ข้ามวิดีโอ" (US-CF-49) ไม่ปรากฏเมื่อตัวเล่นพร้อมแล้วแต่เบราว์เซอร์บล็อก autoplay (เช่น LINE in-app browser) — ผู้เรียนต้องกดเล่นเอง ไม่ใช่กรณีโหลดช้า จึงไม่เสนอข้าม

### Documentation
- อัปเดต [US-CF-49](./agile/user-stories/archives/US-CF-49.md) เป็นเวอร์ชันเอกสาร 1.1 ให้ครอบคลุมกรณี autoplay ถูกบล็อก

**Bump rationale:** แก้พฤติกรรมปุ่มข้ามวิดีโอโดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.11.1` เป็น `0.11.2`

## [0.11.1] - 2026-08-18

### Fixed
- หัวแชทจำลองใน G1 (`NewsMessageView` สกิน LINE/SMS) และ G6 เหลือเฉพาะโปรไฟล์กับชื่อหรือเบอร์โทร — ถอดปุ่มกลับ, ปุ่มโทร, วิดีโอคอล, ค้นหา และเมนูออก เพื่อไม่ให้ผู้สูงอายุเข้าใจผิดว่ากดออกจากเกมหรือโทรออกได้; ปุ่ม "โทรแจ้งสายด่วน" บนการ์ดสรุป G6 (`tel:`) ยังคงไว้ตามสเปก

### Documentation
- อัปเดต [design-g6](./gdd/design-g6.md) เป็นเวอร์ชันเอกสาร 2.1 ให้หัวแชทตรงกับกติกาใหม่
- อัปเดต [US-CF-08](./agile/user-stories/archives/US-CF-08.md) เป็นเวอร์ชันเอกสาร 1.2 ให้สอดคล้องกับ header ที่ตัดปุ่มจำลองออก
- อัปเดต [US-GAME-06-R1](./agile/user-stories/archives/US-GAME-06-R1.md), [Product Backlog](./agile/01-product-backlog.md) และ [Core Mechanics](./gdd/01-mechanics.md) ให้ชี้สเปกหัวแชทและลิงก์ US-CF-08 ที่ถูก archive แล้ว

**Bump rationale:** แก้ UI ที่ทำให้เข้าใจผิดโดยไม่เพิ่ม functionality ใหม่ จึงอัปเดต PATCH จาก `0.11.0` เป็น `0.11.1`

## [0.11.0] - 2026-08-17

### Added
- หัวข้อหน้า Leaderboard แสดงแคปซูลชื่อผู้เล่น + คะแนนรอบนี้ แทนข้อความ "ผู้เล่น: ชื่อ"
- หากกด "เก็บคะแนน" ทั้งที่ชื่อว่าง แสดง toast แบบ Android ข้อความ "ยังไม่ได้กรอกชื่อ" และเปลี่ยนกรอบช่องชื่อเป็นสีแดง

### Changed
- หน้า Leaderboard ถอดปุ่ม "อัปเดตคะแนน", "กรอกชื่อเพื่อเก็บคะแนน" และ "เสร็จสิ้นบทเรียน" ที่ซ้อนในรายการ แล้วใช้แถบปุ่มล่างติดจอแบบมินิเกม: ปุ่มเดียวเมื่อเก็บคะแนนแล้ว หรือสองปุ่มติดกันเมื่อดูแบบไม่เก็บคะแนน
- หน้ากรอกชื่อย้ายปุ่ม "ไม่เก็บคะแนน" / "เก็บคะแนน" ไปแถบล่างติดจอเช่นกัน

### Documentation
- อัปเดต [US-CF-50](./agile/user-stories/archives/US-CF-50.md) เป็นเวอร์ชันเอกสาร 1.4 ให้ครอบคลุมปุ่มล่างติดจอ แคปซูลชื่อ+คะแนน และ toast ชื่อว่าง
- อัปเดต [Screen Design](./software/05-screen-design.md) เป็นเวอร์ชันเอกสาร 1.2 ให้ตรงกับ layout ปุ่มล่างติดจอและแคปซูลใต้ชื่อเกม

**Bump rationale:** แคปซูลชื่อ+คะแนน, แถบปุ่มล่างติดจอ และ toast ชื่อว่าง เป็น functionality ใหม่แบบ backward-compatible จึงอัปเดต MINOR จาก `0.10.0` เป็น `0.11.0`

## [0.10.0] - 2026-08-17

### Added
- เพิ่ม popup ยืนยันก่อนเก็บ/ไม่เก็บคะแนนบนหน้า Leaderboard (US-CF-50): กด "เก็บคะแนน" ถาม "ต้องการเก็บคะแนนหรือไม่?" และกด "ไม่เก็บคะแนน" ถาม "ไม่ต้องการเก็บคะแนนหรือไม่?" — ปุ่ม "ใช่" ทำตามที่เลือก, ปุ่ม "ไม่ใช่" ปิด popup

### Changed
- ปุ่ม "บทเรียนถัดไป" หน้าสุดท้ายของมินิเกม G1/G3/G6 auto-advance ใน 5 วินาที (เดิมใช้ 30 วินาทีเหมือนหน้าเฉลยข้อกลาง); ข้อกลางยังนับ 30 วินาทีและหยุดนับเมื่อแตะ/เลื่อนอ่านเฉลยตามเดิม

### Fixed
- แก้ Leaderboard ลบ pending score เร็วเกินไปเมื่อกด "ไม่เก็บคะแนน" (US-CF-50): หากผู้เล่นเปลี่ยนใจมากรอกชื่อในหน้าเดิม ระบบจะส่งคะแนนไปฐานข้อมูลได้ตามปกติ และจะล้างคะแนนเมื่อออกจาก flow แบบไม่เก็บคะแนนจริง

### Documentation
- อัปเดต [US-CF-50](./agile/user-stories/archives/US-CF-50.md) เป็นเวอร์ชันเอกสาร 1.3 พร้อมระบุพฤติกรรม browse-only, popup ยืนยัน และผล Runtime QA ของเส้นทางเปลี่ยนใจเก็บคะแนน
- อัปเดต [Screen Design](./software/05-screen-design.md) ให้มี popup ยืนยันในหน้ากรอกชื่อ Leaderboard

### Validated
- ผู้ใช้ยืนยัน Runtime QA: กด "ไม่เก็บคะแนน" → "กรอกชื่อเพื่อเก็บคะแนน" → คะแนนถูกบันทึกสำเร็จ
- `npx tsc --noEmit`, targeted ESLint และ unit tests ของ Leaderboard ผ่าน
- ทดสอบ query เชื่อมต่อฐานข้อมูลสำเร็จ

**Bump rationale:** เพิ่ม popup ยืนยันเป็น functionality ใหม่แบบ backward-compatible จึงอัปเดต MINOR จาก `0.9.0` เป็น `0.10.0`; รวมการแก้บั๊ก pending score ในรุ่นเดียวกัน เพราะ `0.9.1` ยังไม่ได้ commit

## [0.9.0] - 2026-08-17

### Added
- เริ่ม implementation [US-CF-50](./agile/user-stories/archives/US-CF-50.md) ระยะ name-entry:
  - เพิ่ม route `/lessons/[id]/leaderboard` ตาม layout draft โดยใช้ธีมและ design tokens เดิม ไม่มี artwork เพิ่ม
  - รองรับกรอกชื่อ 1–30 ตัวอักษร, ปุ่ม "ไม่เก็บคะแนน" แบบ browse-only และปุ่ม "เก็บคะแนน"
  - เพิ่ม local player profile `{ player_uuid, name }`, validation/recovery เมื่อข้อมูลเสีย และล้างพร้อมคำสั่ง reset แอป
  - เพิ่มรายการอันดับจริงจาก `GET /api/leaderboard` โดย derive `gid` จาก lesson route และ query ตาราง `game_id`/`player_info`
  - รองรับ Top 10, dense rank, loading skeleton, empty/error/retry states, refresh, score pill และชื่อยาวแบบ ellipsis
  - เพิ่ม unit tests สำหรับ local profile และ route→gid mapping; `tsc --noEmit` และ targeted ESLint ผ่าน
- แยกการเชื่อมต่อ PostgreSQL/Supabase ทั้งหมดไปที่ `src/lib/database.ts`:
  - สร้าง `pg` Pool แบบ lazy singleton, helper `queryDatabase()`/`checkDatabaseConnection()` และกำหนด DNS เป็น `ipv4first`
  - เพิ่มข้อความวินิจฉัยเมื่อใช้ `db.<project-ref>.supabase.co:6543` ผิดรูปแบบ; direct host ใช้ IPv6/5432 ส่วนเครือข่าย IPv4 ต้องใช้ Transaction pooler host/6543 จาก Dashboard
  - อัปเดต Route Handlers และ analytics ให้ใช้ `getDatabasePool()` จากโมดูลเดียว พร้อมถอด `src/lib/db.ts`
  - เพิ่มและรัน seed แบบ idempotent สำหรับทะเบียนเกม `G1`, `G2`, `G3`, `G5`, `G6`, `G13`; แก้ `GET /api/leaderboard?gid=G13` จาก 404 เป็น 200
- เชื่อม G13 เข้ากับ Leaderboard แบบครบเส้นทาง:
  - ส่งความสูงหอไอติมเป็นคะแนน G13 และเปลี่ยนปลายทางปุ่ม "เสร็จสิ้นบทเรียน" เป็น `/lessons/flow-g13/leaderboard`
  - เพิ่มปุ่มจบใต้ Leaderboard เพื่อไป `/lessons/complete` และคงหน้าชื่นชมปลาย Flow เดิม
  - เก็บ pending score ใน `sessionStorage`; บันทึกผ่าน `POST /api/game-results` หลังมี local player profile หรือทิ้งคะแนนเมื่อเลือก "ไม่เก็บคะแนน"
  - เพิ่ม `attempt_uuid` unique ให้แต่ละรอบเพื่อป้องกัน Strict Mode/การ retry บันทึกคะแนนซ้ำ
  - เพิ่ม `player_uuid`, constraints/indexes, RLS + revoke browser roles, validation ช่วงคะแนน และ rate limit ฝั่ง server
  - GET Leaderboard คืนเฉพาะ `is_current_player` เพื่อทำกรอบ + ป้าย "คุณ" โดยไม่เปิดเผย UUID ของผู้เล่น
  - ทดสอบ Supabase จริงแบบสร้างและลบข้อมูลทดสอบ: POST 201, GET 200 และการไฮไลท์ผู้เล่นถูกต้อง
- เพิ่มปุ่ม **"ข้ามเวลา"** แบบ Dev-only ใน HUD ของ G13 เพื่อเข้า summary ทันทีระหว่างทดสอบ โดยใช้ compile-time guard `process.env.NODE_ENV === "development"` ให้ production build ตัดโค้ดส่วนนี้ออก
- เพิ่มระบบช่วยเหลือเมื่อวิดีโอโหลดช้าหรือสะดุด (US-CF-49): แสดงปุ่มข้ามวิดีโอหลังรอเกินเวลาที่กำหนด, ซ่อนเมื่อวิดีโอกลับมาเล่น และบันทึก event สำหรับวิเคราะห์ปัญหา

### Fixed
- ลบปุ่ม "เล่นซ้ำ" ที่ซ้ำซ้อนออกจาก overlay หลังวิดีโอจบ (US-CF-47) เหลือปุ่มไปเล่นเกมเต็มความกว้างเพียงปุ่มเดียว โดยผู้เรียนยังเล่นซ้ำผ่าน native controls ของ YouTube/HTML5 ได้

### Documentation
- ปิดงาน [US-CF-48 — YouTube เล่นเสียงอัตโนมัติ](./agile/user-stories/archives/US-CF-48.md) เป็น Done หลังผู้ใช้ยืนยัน Runtime QA:
  - ซิงก์เอกสารกับ implementation จริงที่ใช้ `autoplay: 1`, `mute: 0`, `controls: 1` และ `onReady` → `playVideo()`
  - แก้ข้อกำหนดร่างเดิมที่ระบุ `unMute()`/`setVolume(100)`/`video_sound_autoplay` ซึ่งไม่ได้อยู่ในโค้ดและไม่จำเป็นต่อ flow ที่ผ่านการทดสอบ
  - อัปเดต Acceptance Criteria, Technical Tasks และ Product Backlog ให้ตรงกับสถานะ Done
- ขยายสเปก [US-CF-50 — Leaderboard แยกตามเกม](./agile/user-stories/archives/US-CF-50.md) ตาม product decision ล่าสุด:
  - ไม่มีระบบบัญชี ผู้เล่นกรอกชื่อครั้งแรกและใช้ local player profile `{ player_uuid, name }` เพื่อข้ามฟอร์มในการเข้าครั้งถัดไป
  - เก็บคะแนนทุกครั้งเป็น history แถวใหม่ ยอมให้ชื่อ/ผู้เล่นเดิมมีหลายรายการ และแสดง Top 10 แยกตาม `gid` เท่านั้น
  - ใช้ Next.js Route Handler + `pg` Pool เดิม ไม่เพิ่ม Supabase Edge Function ใน MVP
- เพิ่ม flow `/lessons/[id]/leaderboard`, name-entry guard, การ derive `gid` จากเกมใน route และ API contract เบื้องต้นใน [Application Flow](./software/04-application-flow.md)
- เพิ่มสเปกสองสถานะของหน้า Leaderboard, empty/error states และ accessibility ใน [Screen Design](./software/05-screen-design.md)
  - รับรอง draft หน้า name-entry/อันดับเป็น **layout reference เท่านั้น** โดยคง `AppLayout`, สี, typography, icon และ design tokens ของโปรเจกต์เดิม ไม่เพิ่ม artwork จากธีมในภาพ
  - หน้า name-entry มีปุ่ม "ไม่เก็บคะแนน" สำหรับ browse-only และ "เก็บคะแนน" สำหรับสร้าง local player profile
  - หน้าอันดับใช้หัวตาราง 3 คอลัมน์, score pill, ellipsis ชื่อยาว, badge อันดับ 1–3 แบบ icon/CSS และกรอบพร้อมป้าย "คุณ"
- เพิ่ม entity `game_id`/`player_info` และข้อกำหนดแยก `player_uuid` ออกจาก row `id` ใน [Data Schema](./software/03-data-schema.md) เพื่อให้หนึ่งผู้เล่นมีประวัติได้หลายรอบ
- ซิงก์รายการ US-CF-50 ใน [Product Backlog](./agile/01-product-backlog.md) และอัปเดต [Project Index](./index.md)

### Validated
- `tsc --noEmit` ผ่าน
- ผู้ใช้ยืนยัน Runtime QA ของ US-CF-48 ว่าวิดีโอเล่นพร้อมเสียงและ flow ทำงานถูกต้อง
- ทดสอบ Leaderboard กับ Supabase จริงแล้ว: บันทึกคะแนน, อ่าน Top 10 และไฮไลท์ผู้เล่นปัจจุบันถูกต้อง

**Bump rationale:** เพิ่ม Leaderboard และระบบช่วยเหลือวิดีโอโหลดช้าเป็น functionality ใหม่แบบ backward-compatible จึงอัปเดต MINOR จาก `0.8.5` เป็น `0.9.0`; รวมการแก้ UI ปุ่มเล่นซ้ำในรุ่นเดียวกัน

## [0.8.5] - 2026-08-07

### Fixed
- **ปุ่ม "ถัดไป" นับถอยหลังต่อขณะผู้เรียนดูคลิปซ้ำ → พาไปเกมกลางคัน** (US-CF-47) ใน `src/app/lessons/[id]/video/page.tsx`:
  - **YouTube:** `onStateChange` เพิ่ม `setCountdownActive(false)` เมื่อสถานะเป็น `PLAYING (1)` หรือ `BUFFERING (3)` — ครอบคลุมการกดเล่นซ้ำจาก UI ของ YouTube เอง (ปุ่ม replay / play / ลากแถบเวลาย้อนกลับ) ซึ่งไม่ผ่าน `handleReplay`
  - **MP4 (`<video>`):** เพิ่ม `setCountdownActive(false)` ใน `onPlay` — บั๊กชนิดเดียวกันเมื่อกดเล่นซ้ำจาก native controls
  - คง log `play_video` ให้ยิงเฉพาะสถานะ `PLAYING` เหมือนเดิม (ไม่ยิงซ้ำตอน `BUFFERING`)
- อัปเดตคอมเมนต์กำกับ `countdownActive` ให้ตรงความจริง (ของเดิมเขียน "15 วิ" ทั้งที่ปัจจุบันคือ 5 วิ และระบุแค่ปุ่ม "เล่นซ้ำ" ในแอป)

### Notes
- **สาเหตุ:** `showControls` กับ `countdownActive` เป็น state แยกกัน — `showControls` เพียงเลื่อนแถบปุ่มออกจากจอด้วย `translate-y-full` แต่ `AutoAdvanceButton` **ยังอยู่ใน DOM** และ `setTimeout` ที่ตั้งตอน mount จึงเดินต่อ (component clear timer ตอน unmount เท่านั้น) ปุ่ม "เล่นซ้ำ" ของแอปไม่เจอบั๊กเพราะ `handleReplay` ตั้ง `countdownActive = false` → unmount
- เมื่อคลิปจบรอบใหม่ ปุ่มจะ mount ใหม่เป็น instance ใหม่ จึงนับ 5 วินาทีสดจากศูนย์ ไม่ค้างค่าเดิม

### Validated
- `tsc --noEmit` ผ่าน; `eslint` ไม่มี error เพิ่มจากเดิม; `npm run build` ผ่าน (chunk วิดีโอเปลี่ยน ยืนยันโค้ดใหม่เข้า build)
- ✅ **ทดสอบจริงบนอุปกรณ์แล้ว** — กดเล่นซ้ำจาก UI ของ YouTube ไม่ถูกพาไปเกมกลางคันอีก
- เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกันที่ `0.8.5`

**Bump rationale:** แก้บั๊กพฤติกรรม auto-advance ของหน้าคลิป ไม่มี breaking change จึงอัปเดต PATCH `0.0.1` จาก `0.8.4` เป็น `0.8.5`

## [0.8.4] - 2026-08-07

### Removed
- **ถอดปุ่ม "แตะเพื่อเปิดเสียง" ออกจากหน้าคลิป** (US-CF-46): ลบ overlay ปุ่มกลางบนจอ พร้อม state `isMuted`, ฟังก์ชัน `handleUnmute`, event `unmute_video` และ import `VolumeX` ออกจาก `src/app/lessons/[id]/video/page.tsx` — ปุ่มนี้บังหน้าจอคลิปและเกะกะผู้เรียน

### Changed
- **คลิปเล่นมีเสียงทันทีทั้ง 2 แหล่งวิดีโอ** (US-CF-46):
  - **YouTube:** `playerVars.mute` จาก `1` → `0` และเอา `setIsMuted(true)` ใน `onReady` ออก
  - **MP4 (`<video>`):** ลดรูป `attemptMp4Autoplay` ให้เล่นแบบมีเสียงอย่างเดียว ไม่มี fallback ปิดเสียงเงียบ ๆ อีกต่อไป
- แก้แถว [US-VIDEO-01](./agile/sprint-backlog/sprint-03b-refinement.md) ใน Sprint 03B ที่ยังเขียนว่ามีปุ่มเปิดเสียง ให้ตรงกับพฤติกรรมจริง

### Notes
- **ที่มา:** งานแก้ autoplay ใน `0.7.2` ตีความ feedback คลาดเคลื่อน จึงเลือกทาง "เริ่มแบบปิดเสียง + ปุ่มแตะเปิดเสียง" — รอบนี้แก้กลับตามที่ผู้ใช้ต้องการจริง
- **ข้อจำกัดเบราว์เซอร์ที่รับทราบ:** เบราว์เซอร์มือถืออาจบล็อก autoplay แบบมีเสียงหากไม่มี user gesture แต่ในโฟลว์นี้ผู้ใช้กด "ดูคลิป"/นำทางมาเอง (เป็น user gesture) และหากถูกบล็อกจริงยังมี native `controls` ของ YouTube/`<video>` ให้กดเล่นเองได้ — ไม่ต้องมีปุ่มพิเศษ ดู [US-CF-46](./agile/user-stories/archives/US-CF-46.md)

### Validated
- `tsc --noEmit` ผ่าน; ไม่มี reference ค้าง (`isMuted`/`handleUnmute`/`VolumeX`/`unmute`); `eslint` ไม่มี error เพิ่มจากเดิม (8 error เดิมเป็นของเก่าที่ไม่เกี่ยวกับการแก้นี้); เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกันที่ `0.8.4`
- ⚠️ **ยังไม่ได้ทดสอบเสียงบนอุปกรณ์จริง** — AC ข้อ QA ใน [US-CF-46](./agile/user-stories/archives/US-CF-46.md) ยังค้าง

**Bump rationale:** แก้พฤติกรรม UX ของหน้าคลิป (ถอดปุ่มที่เกะกะ + เล่นมีเสียงเลย) ไม่มี breaking change จึงอัปเดต PATCH `0.0.1` จาก `0.8.3` เป็น `0.8.4`

## [0.8.3] - 2026-08-07

### Fixed
- **Accessibility / Layout — ตรึงขนาดฟอนต์กันการขยายระดับ OS** (US-CF-45): เปลี่ยน `src/app/globals.css` จาก `text-size-adjust: none` เป็น `text-size-adjust: 100%` และครอบ selector เป็น `html, body` — เมื่อผู้สูงอายุตั้งขนาดฟอนต์ของเครื่องให้ใหญ่ layout แบบ zero-scroll จะไม่ถูกคูณขนาดซ้ำจนเพี้ยน (ทดสอบบนเครื่องจริง Android + Chrome ✅)

### Notes
- **ข้อจำกัดที่รับทราบ:** Chrome in-browser "Text scaling" (Settings → Accessibility) ยังขยายฟอนต์อยู่ ไม่ว่าจะตั้ง `text-size-adjust` เป็นค่าใด เพราะ Chrome จงใจไม่ให้เว็บ override accessibility preference ของผู้ใช้ — ผู้ใช้ควรปรับผ่านปุ่มขนาดฟอนต์ในแอป (`data-size`) แทน ดู [FB-2026-08-07](./agile/feedback/FB-2026-08-07-font-scaling.md) / [US-CF-45](./agile/user-stories/archives/US-CF-45.md)

### Validated
- `tsc --noEmit` ผ่าน; `npm run build` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกันที่ `0.8.3`

**Bump rationale:** แก้บั๊กด้าน accessibility/layout (การขยายฟอนต์ระดับ OS) จึงอัปเดต PATCH `0.0.1` จาก `0.8.2` เป็น `0.8.3`

## [0.8.2] - 2026-08-13

### Added
- คลังคลิปบทเรียนแบบ local DB ที่ `src/data/videos.json` รองรับทั้งลิงก์ YouTube และไฟล์จาก S3/MinIO ให้ทีมเนื้อหาแก้ไฟล์เดียวโดยไม่ต้องแตะโค้ดหน้าจอ

### Changed
- คลิป `topic-1` ใช้ YouTube Shorts ใหม่ (`y5ii-ANYibk`) และเปิดเล่นใน Flow แล้ว (`skip: false`)

### Validated
- `tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกันที่ `0.8.2`
- unit tests ของตัวอ่านคลังคลิปผ่าน

**Bump rationale:** ผู้ใช้สั่งเพิ่ม PATCH `0.0.1` จาก `0.8.1` เป็น `0.8.2` หลังอัปเดตลิงก์ YouTube ของบทที่ 1

## [0.8.1] - 2026-08-07

### Fixed
- **Hotfix Event Logging / Connection Issue**: แก้ไขปัญหาการยิงและบันทึก Event Logs (`action_logs`) บนสภาพแวดล้อม CAMT Deployment (`https://ageconnect.camt.cmu.ac.th/`) โดยการเปลี่ยนค่า `DATABASE_URL` ให้ต่อผ่าน **Supabase IPv4 Connection Pooler** (`aws-0-ap-northeast-1.pooler.supabase.com:6543`) แก้ไขปัญหา `ENETUNREACH` บนเครือข่ายที่ไม่รองรับ IPv6 Outbound

### Improved
- **Offline Log Storage Cap**: ขยายโควตาการเก็บบันทึก Log ออฟไลน์สำรอง (`MAX_OFFLINE_LOGS`) ใน `localStorage` บนเครื่องของผู้ใช้จาก 100 รายการ เป็น **500 รายการต่อเครื่อง** เพื่อป้องกันข้อมูล Log สูญหายและรองรับการ Auto-sync อัตโนมัติเมื่อผู้ใช้เปิดหน้าเว็บ

### Validated
- `tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกันที่ `0.8.1`
- ทดสอบ Query ฐานข้อมูล Supabase ยืนยันข้อมูล Event Logs จากผู้เล่นเข้าสู่ระบบแบบ Real-time รวม 1,700+ รายการ

**Bump rationale:** การแก้ไข Hotfix ระบบเก็บบันทึก Log ฐานข้อมูลและการปรับปรุงระบบออฟไลน์สำรอง จึงทำการอัปเดตเวอร์ชันโปรเจกต์เป็น `0.8.1`

## [0.7.3+50ac6] - 2026-08-07

### Changed
- ข้ามคลิปแรกของ `topic-1` และนำผู้เล่นเข้าเกม G1 โดยตรง พร้อมบันทึกสถานะ video progress และ event logging ตาม flow เดิม
- เพิ่ม build metadata แบบสุ่ม `50ac6` เพื่อระบุ build นี้โดยไม่เปลี่ยนลำดับรุ่นจาก `0.7.3`

### Validated
- `tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกัน และผ่านรูปแบบ Semantic Versioning 2.0.0

**Version rationale:** ใช้ build metadata เป็น `0.7.3+50ac6` เพราะเป็นรหัสระบุ build ของฐานรุ่น `0.7.3` ไม่ใช่การออก PATCH release ใหม่

## [0.7.3] - 2026-08-07

### Changed
- ลดเวลานับถอยหลังปุ่ม "ถัดไป" หลังคลิปจบ (auto ไปเล่นเกม) จาก 15 วินาที เหลือ 5 วินาที
- Start Menu ใช้ข้อความ "รับชมคลิป" ให้ตรงกับหน้า intro วิดีโอ

### Removed
- ลบบรรทัดล่าง "กันเลย!" ออกจากการ์ดชื่อคลิป (`ClipTitleCard`) — มีผลทั้งหน้า intro วิดีโอและ Start Menu
- ลบแถบข้อความคำแนะนำ/ฟีดแบ็กด้านล่างในเกม G13 ("ลากซ้าย–ขวา รับไอติม...") พร้อมกลไก feedback/announce ทั้งหมด เพื่อคืนพื้นที่เล่นเกม

### Validated
- `npx tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกัน (บรรทัด 3 และ 9)

**Bump rationale:** รวมงานแก้ไข UI/พฤติกรรมเล็กน้อยแบบ backward-compatible จึงเพิ่ม **PATCH** จาก `0.7.2` เป็น `0.7.3` (คง MAJOR/MINOR) ตามนโยบาย pre-1.0

## [0.7.2] - 2026-08-07

### Fixed
- คลิปสั้นในบทเรียนไม่เล่นเองบางเครื่อง (มือถือบล็อก autoplay แบบมีเสียง) — เริ่มเล่นแบบปิดเสียงอัตโนมัติทั้ง MP4 และ YouTube (`mute:1`) เพื่อให้เล่นเองได้ทุกเครื่อง + เพิ่มปุ่ม "แตะเพื่อเปิดเสียง" ขนาดใหญ่กลางบนจอ; MP4 ลองเล่นแบบมีเสียงก่อน ถ้าถูกบล็อกจึง fallback เป็นปิดเสียง

### Validated
- `npx tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกัน (บรรทัด 3 และ 9)

**Bump rationale:** แก้บั๊ก autoplay แบบ backward-compatible จึงเพิ่ม **PATCH** จาก `0.7.1` เป็น `0.7.2` (คง MAJOR/MINOR) ตามนโยบาย pre-1.0

## [0.7.1] - 2026-08-06

### Fixed
- เกม G6 ไม่เริ่ม timer เปิดข้อความอยู่เบื้องหลังหน้า "วิธีเล่น" อีกต่อไป และรีเซ็ต timeline เมื่อกด "เริ่มเล่น" ทำให้ข้อความทยอยแสดงทีละฟองตามช่วงเวลา 2 วินาทีเสมอ

### Validated
- Browser regression: รอหน้า Intro 7 วินาทีแล้วกดเริ่มยังเห็นเพียงฟองแรก ปุ่มตอบยัง disabled และฟองที่สองแสดงหลังผ่านประมาณ 2 วินาที
- ตรวจ zero-scroll viewport ที่ 375×667, 390×844, 360×740 และ 667×375

**Bump rationale:** แก้พฤติกรรม timer ของ G6 โดยไม่เพิ่มฟังก์ชันใหม่ จึงเพิ่ม **PATCH** จาก `0.7.0` เป็น `0.7.1`

## [0.7.0] - 2026-08-06

### Added
- หน้า Completion ใหม่ที่ `/lessons/complete` สำหรับแสดงความยินดีหลังจบ G13 พร้อมข้อความ "เก่งมากท่านได้เรียนรู้ครบถ้วน" และปุ่ม "กลับไปหน้าหลัก" เพียงปุ่มเดียว (US-CF-42)

### Changed
- เปลี่ยนเส้นทางหลังจบ G13 จากการกลับ `/lessons` ทันที เป็นหน้า Completion ก่อนกลับหน้าหลัก
- แยกหน้า Completion ออกจาก learner chrome เพื่อไม่แสดง header, progress bar และ navigation drawer

### Validated
- ผ่าน TypeScript, production build, unit tests 19/19 และ lint ของหน้าใหม่
- ผ่าน browser QA แบบ zero-scroll ที่ 375×667, 390×844, 360×740 และ 667×375 พร้อมยืนยันการนำทางกลับ `/lessons`

**Bump rationale:** เพิ่มหน้าและ flow ใหม่ที่ผู้ใช้มองเห็นแบบ backward-compatible จึงเพิ่ม **MINOR** จาก `0.6.0` เป็น `0.7.0` และคง MAJOR `0` ตามนโยบาย pre-1.0

## 2026-08-06 (DOC — ปรับขอบเขต US-CF-42)
- **[DOC] `US-CF-42` และเอกสารที่เกี่ยวข้อง** — กำหนดให้หน้าจอยินดีหลังจบ G13 มี action เพียง 1 ปุ่ม คือ **"กลับไปหน้าหลัก"** และตัดตัวเลือก "เล่นทบทวน"/เริ่มเรียนใหม่ออกจาก Acceptance Criteria, Client Feedback และ Product Backlog
- **[DONE] `US-CF-42`** — เพิ่ม route `/lessons/complete` พร้อมหน้าชื่นชมแบบ zero-scroll, ซ่อน learner chrome เพื่อให้เหลือปุ่มเดียวใน accessibility tree, เชื่อมจบ G13 มายังหน้าใหม่ และตรวจ viewport มือถือ/แนวนอนพร้อมการนำทางกลับ `/lessons`

## 2026-08-06 (DOC — บันทึก Client Feedback รอบ 2026-08-06)
- **[NEW] `docs/agile/user-stories/US-CF-34.md` ถึง `US-CF-43.md`** — จัดทํา User Story รายการแก้ไขและพัฒนาระบบจากผลตอบรับของลูกค้าจำนวน 10 ข้อ (งานเว้นวรรค/คำผิด หน้า 1–3, ปรับข้อความและโจทย์ G1/G3/G6/G13, เพิ่มหน้าจอยินดีจบหลักสูตร, และตั้งค่า Link Preview)
- **[DOC] `docs/agile/01-product-backlog.md`** — บรรจุรายการ User Story หมวด Client Feedback รอบ 2026-08-06 (US-CF-34 ถึง 43) และอัปเดตเวอร์ชันเอกสารเป็น 1.7
- **[NEW] `docs/agile/feedback/FB-2026-08-06-client-feedback.md`** — บันทึกผลตอบรับและข้อเสนอแนะจากลูกค้า/ทีมงานประจำวันที่ 2026-08-06 จำนวน 10 ข้อ พร้อมตารางสรุปเชื่อมโยง User Story และรายการสิ่งที่ต้องทำถัดไป
- **[DOC] `docs/index.md`** — อัปเดตวันที่ล่าสุดและเชื่อมโยงเอกสาร Feedback ใหม่ในหมวด Agile Management
- **[NEW] `docs/agile/user-stories/US-CF-44.md`** — สร้าง User Story รองรับระบบเล่นวิดีโอสำรอง (MP4 Fallback & Direct Player) สำหรับบทเรียนในกรณีที่ลิงก์ YouTube ไม่สามารถใช้งานได้ พร้อมบรรจุใน `docs/agile/01-product-backlog.md`

## [0.6.0] - 2026-08-05

### Added
- เกม G3 (AI หรือ คน?): **ระบบสุ่มโจทย์** — สุ่ม 6 ข้อ/รอบจากคลัง 17 ข้อ คุมสัดส่วนภาพปลอม 3 / ภาพจริง 3 และสลับลำดับ (Fisher–Yates) สุ่มใหม่ทุกครั้งที่เริ่มเกม (US-GAME-03-R2)
- คลังโจทย์ G3 ใหม่ `src/data/g3-questions.json` (17 ข้อ: ภาพ AI 6 + ภาพตัดต่อ 1 + ภาพถ่ายจริง 10) เขียน claim/explanation/speakerText ใหม่ทั้งหมด โทนกลาง
- หน้าเฉลย G3 **บอกประเภทภาพปลอม**: ภาพ AI → "ทำไมภาพนี้ถึงเป็นภาพที่ AI สร้าง?", ภาพตัดต่อ → "ทำไมภาพนี้ถึงเป็นภาพตัดต่อ?" (อิง field `category`)
- คลังภาพต้นทาง `public/assets/g3-images/` (แยก `ai-generated/` `real-photo/` `edited-composite/` + README แม็ปไฟล์)

### Changed
- เกณฑ์ดาว G3 คิดเป็นสัดส่วน (`correct/total` → ≥0.9=3⭐, ≥0.6=2⭐) แทนการ hardcode เลข 6; progress bar อิง `questions.length`
- ย้ายคลังโจทย์ G3 จาก inline `const QUESTIONS` ใน `.jsx` → ไฟล์ JSON แยก; `game_complete` log เพิ่ม field `total`
- อัปเดตเวอร์ชันแอปและ lockfile จาก `0.5.0` เป็น `0.6.0`

### Validated
- `npx tsc --noEmit` ผ่าน; JSON valid; ไฟล์ภาพครบทุก path; จำลองสุ่ม 2000 รอบ = ไม่มีข้อซ้ำ, สมดุลปลอม 3/จริง 3 เสมอ, ข้อแรกกระจายครบ 17 ข้อ
- เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกัน (บรรทัด 3 และ 9) และผ่าน SemVer regex

**Bump rationale:** เพิ่มฟีเจอร์ใหม่ที่ผู้ใช้เห็น (ระบบสุ่มโจทย์ + คลังเนื้อหา G3 ใหม่) แบบ backward-compatible จึงเพิ่ม **MINOR** จาก `0.5.0` เป็น `0.6.0` และ reset PATCH เป็น `0` ตามนโยบาย pre-1.0 (คง MAJOR `0`)

## [0.5.0] - 2026-08-05

### Added
- เกม G6 (จำลองแชทไลน์): หน้าเฉลยหยุดตัวนับ auto-advance 30 วินาที เมื่อผู้ใช้แตะ/เลื่อนอ่านเนื้อหา แล้วนับต่อจากเวลาที่เหลือเมื่อปล่อย (US-UX-07 — เดิมมีเฉพาะ G1/G3)

### Changed
- แถบผลเฉลย G6 (คำชม/ยังไม่ปลอดภัย) เพิ่ม margin 15px ด้านบน/ซ้าย/ขวา (`mt-[15px] mx-[15px]`) ให้สอดคล้องกับ G3
- อัปเดตเวอร์ชันแอปและ lockfile จาก `0.4.0` เป็น `0.5.0`; เลขใน Menu Drawer เปลี่ยนตาม `package.json` โดยอัตโนมัติ

### Validated
- `npx tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกัน (บรรทัด 3 และ 9) และผ่าน SemVer regex

**Bump rationale:** เพิ่มพฤติกรรมใหม่ที่ผู้ใช้เห็น (ระบบหยุดเวลาหน้าเฉลย G6) แบบ backward-compatible จึงเพิ่ม **MINOR** จาก `0.4.0` เป็น `0.5.0` และ reset PATCH เป็น `0` ตามนโยบาย pre-1.0 (คง MAJOR `0`)

## [0.4.0] - 2026-08-05

### Added
- เพิ่ม `public/favicon.ico` เป็นไอคอนบนแท็บเบราว์เซอร์ (browser tab icon) ของแอป
- เพิ่ม `icons` ใน `metadata` (`src/app/layout.tsx`) ให้ Next.js สร้าง `<link rel="icon">` ชี้ไปยัง `/favicon.ico` ครอบคลุม icon / shortcut / apple-touch

### Changed
- นำ `public/favicon.svg` เดิมออก (ถูกแค่ precache ใน service worker แต่ไม่เคยถูกอ้างอิงเป็น favicon จริง)
- อัปเดตเวอร์ชันแอปและ lockfile จาก `0.3.1` เป็น `0.4.0`; เลขใน Menu Drawer เปลี่ยนตาม `package.json` โดยอัตโนมัติ

### Validated
- `npx tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกัน (บรรทัด 3 และ 9) และผ่าน SemVer regex

**Bump rationale:** เพิ่มองค์ประกอบ/ไฟล์ใหม่ (favicon) แบบ backward-compatible จึงเพิ่ม **MINOR** จาก `0.3.1` เป็น `0.4.0` และ reset PATCH เป็น `0` ตามนโยบาย pre-1.0 (คง MAJOR `0`)

## [0.3.1] - 2026-08-04

### Fixed
- แก้ Docker production build ที่หา `../../docs/wiki/design/_logo.jpg` ไม่พบ โดยคัดลอกโลโก้ไปยัง `public/assets/app-logo.jpg` และให้หน้า Landing โหลดผ่าน public URL `/assets/app-logo.jpg`

### Changed
- อัปเดตเวอร์ชันแอปและ lockfile จาก `0.3.0` เป็น `0.3.1`; เลขใน Menu Drawer เปลี่ยนตาม `package.json` โดยอัตโนมัติ
- สร้าง service worker ใหม่จาก production build เพื่อ precache `/assets/app-logo.jpg`

### Validated
- `DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build` ผ่านครบ รวม Webpack compile, TypeScript, page-data collection และ static-page generation; ยืนยันว่าโลโก้อยู่ใน `public/assets/` ซึ่ง Dockerfile คัดลอกไปยัง production runner

**Bump rationale:** แก้ production build แบบ backward-compatible โดยไม่เพิ่มพฤติกรรมใหม่ จึงเพิ่ม **PATCH** จาก `0.3.0` เป็น `0.3.1`

## [0.3.0] - 2026-08-04

### Added
- แสดงโลโก้โครงการขนาดใหญ่บนหน้า Landing หลังโหลดเสร็จ โดยใช้ไฟล์ `docs/wiki/design/_logo.jpg` และกำหนดข้อความทดแทนสำหรับ accessibility

### Changed
- นำ badge และข้อความ `สำหรับวัยเก๋า & ผู้สูงอายุ` ออกจากหน้า Landing แล้วแทนด้วยโลโก้โครงการในกรอบสีหลัก พื้นโทนอ่อน มุมมน และเงาเบา โดยไม่เปลี่ยนหน้า loading หรือ flow การนำทาง
- อัปเดตเวอร์ชันแอปและ lockfile จาก `0.2.0` เป็น `0.3.0`; เลขใน Menu Drawer เปลี่ยนตาม `package.json` โดยอัตโนมัติ

### Validated
- `npx tsc --noEmit` ผ่าน; เวอร์ชันใน `package.json` และ `package-lock.json` ตรงกันและผ่าน SemVer regex

**Bump rationale:** เพิ่มองค์ประกอบ UI/branding ใหม่แบบ backward-compatible หลัง release `0.2.0` จึงเพิ่ม **MINOR** เป็น `0.3.0` ตามนโยบาย pre-1.0 ของโครงการ

## [0.2.0] - 2026-08-04

### Added
- แสดงเลขเวอร์ชันแอปจาก `package.json` ที่ด้านล่างสุดของ Menu Drawer เพื่อให้ผู้ใช้และทีม QA ตรวจสอบ build ที่กำลังใช้งานได้
- รวมฟังก์ชันใหม่ที่สะสมหลัง `0.1.0` ได้แก่ Flow การเรียนแบบวิดีโอ→เกม, ระบบ resume/progress, เกมและหน้า intro, client-feedback UI และเครื่องมือสนับสนุนการทดสอบ/ติดตั้ง

### Changed
- อัปเดตเวอร์ชันแอปใน `package.json` และ `package-lock.json` จาก `0.1.0` เป็น `0.2.0`

### Validated
- ตรวจพบ commit ประเภท `feat` 95 รายการ และรหัส User Story ใน Product Backlog 86 รหัส ณ วันที่ออกเวอร์ชัน; ใช้เป็นหลักฐานว่าชุดเปลี่ยนแปลงมี functionality ใหม่จำนวนมาก ไม่ใช่ bug fix อย่างเดียว

**Bump rationale:** เพิ่ม functionality ใหม่แบบ backward-compatible หลัง `0.1.0` จึงเพิ่ม **MINOR** เป็น `0.2.0` และ reset PATCH เป็น `0` ตาม SemVer; โครงการยังเป็น prototype จึงคง MAJOR `0`

## 2026-08-04 (CODE — US-CF-33 resume flow + ปุ่มจบ "บทเรียนถัดไป")
- **[CODE] `src/app/page.tsx`** ([US-CF-33](./agile/user-stories/archives/US-CF-33.md)) — Landing "กดที่นี่เพื่อเริ่ม" ถ้าเล่น flow ค้างกลางคัน (บางบทแต่ไม่ครบ) → resume เข้าบทที่ค้างเลย (ข้าม Start Menu) แก้ปัญหาเห็นหน้าชื่อคลิปซ้ำ (topic-1 vs topic-3); fresh/ครบแล้ว → Start Menu เหมือนเดิม
- **[CODE] ปุ่มจบเกม G1/G3/G6** — `ไปบทถัดไป` → **`บทเรียนถัดไป`** (ปรับถ้อยคำ US-CF-32); G13 คง "เสร็จสิ้นบทเรียน"
- **[VERIFY]** `tsc`/lint ผ่าน

## 2026-08-04 (CODE — restore โลโก้ไลน์ G6 + ปุ่มจบตามตำแหน่ง flow + G6 เฉลย 30 วิ)
- **[FIX] `G6LineSimulation.jsx`** — merge ทับทำให้ `imageSrc` โลโก้ไลน์ (US-CF-31) หาย → เพิ่มกลับ `imageSrc="/assets/icon-game/line-icon.png"`
- **[CODE] ปุ่มจบเกมตามตำแหน่ง flow** ([US-CF-32](./agile/user-stories/archives/US-CF-32.md) รอบ 2) — G1/G3/G6 = **"ไปบทถัดไป"** (ไม่ใช่เกมท้าย), G13 = **"เสร็จสิ้นบทเรียน"** (ปุ่ม "ไปต่อ"→); "เล่นอีกรอบ" คงไว้
- **[CODE] `G6LineSimulation.jsx`** — หน้าเฉลย auto-advance `delayMs={30000}` (30 วิ, เดิม default 5 วิ)
- **[VERIFY]** `tsc` ผ่าน

## 2026-08-04 (CODE — US-CF-27: ปรับ G13 ตาม feedback)
- **[CODE] `src/components/G13ScoopStacker.tsx`** ตาม [US-CF-27](./agile/user-stories/archives/US-CF-27.md) — แก้ข้อความ `objective` ให้ระบุว่าเป็น "เกมฝึกสมอง", และเปลี่ยนลูกไอติมให้วาดจากภาพ sprite `public/assets/ice-cream/*.png`
- **[DOC]** อัปเดต `US-CF-27.md`, `01-product-backlog.md` และ `changelog.md` (ตรวจสอบแล้วว่าปุ่ม "เล่นอีกรอบ" ถูกตั้งค่าไว้ถูกต้องอยู่ก่อนแล้ว)
- **[VERIFY]** รอ browser QA

## 2026-08-04 (CODE — US-CF-26: ปรับ G6 จำลองแชทไลน์)
- **[CODE] `src/components/G6LineSimulation.jsx`** ตาม [US-CF-26](./agile/user-stories/archives/US-CF-26.md) — ปรับชื่อเกมเป็น "จำลองแชทไลน์", เปลี่ยนคำว่า "LINE" ในเนื้อหาเป็น "ไลน์", ปิดหน้าสถานการณ์ intro ชั่วคราวด้วย flag `SHOW_SCENARIO_INTRO = false`, และปรับปุ่มจบเกมเป็น "ไปบทถัดไป"
- **[DOC]** อัปเดต `design-g6.md`, `US-CF-26.md`, `US-CF-09B.md`, `US-CF-16.md`, `02-sprint-planning.md` และ `index.md`
- **[VERIFY]** `npx tsc --noEmit` และ `npm run lint` ผ่านสะอาด

## 2026-08-04 (CODE — US-CF-32: ตัดหน้าสรุปคะแนนออกจาก flow + ปุ่ม "เสร็จสิ้นบทเรียน")
- **[CODE] `src/app/lessons/[id]/game/page.tsx`** ตาม [US-CF-32](./agile/user-stories/archives/US-CF-32.md) — flow จบเกม **ข้ามหน้า summary** → ไปหน้าชื่อคลิปบทถัดไป (video intro) หรือ G13 เลย (re-import `nextFlowLessonAfterGame`); manual ยังมี summary เหมือนเดิม; ดาวยังบันทึกทุกกรณี — ปรับจาก [US-CF-24](./agile/user-stories/archives/US-CF-24.md)
- **[CODE] ปุ่มจบบทเรียน** → `เสร็จสิ้นบทเรียน` ให้ตรงกัน: G1 (`ดูคะแนนสรุป`→) + G6 (`จบเกมและรับดาว`→); G3 ถูกอยู่แล้ว
- **[VERIFY]** `tsc` ผ่าน; ไม่มี lint error ใหม่; รอ browser QA

## 2026-08-04 (CODE — US-CF-25 item 1: G3 header โจทย์เป็นกรอบสั้น)
- **[CODE] `src/components/G3AIOrNot.jsx`** (หน้าโจทย์ `!isAnswered`) ตาม [US-CF-25](./agile/user-stories/archives/US-CF-25.md) — ตัด "หัวข้อวิเคราะห์: [claim ยาว]" ออก เหลือ **"ภาพนี้เป็นภาพจริงหรือ เอไอ"** ในกรอบสีหลัก (banner: `bg-[var(--primary)]` ตัวขาว `rounded-[15px]` `py-2.5` — เตี้ยกว่าตัวอย่าง) ไม่กินที่
- **[NOTE] item 2 (เพิ่มภาพถ่ายจริง 1–2 รูป) รอ asset** — q2/q4/q6 ปัจจุบันเป็น `isAi:false` แต่ดูเป็น AI-gen
- **[VERIFY]** `tsc` ผ่าน; รอ browser QA

## 2026-08-04 (CODE — US-CF-31: ไอคอนจริงในกล่อง intro เกม)
- **[CODE] `src/components/GameIntro.tsx`** — เพิ่ม prop `imageSrc`/`imageAlt` แสดงรูปไอคอนในกล่องหัวเรื่องเดิม (override lucide icon)
- **[CODE] ใส่ไอคอนต่อเกม** ตาม [US-CF-31](./agile/user-stories/archives/US-CF-31.md): G1 `g1-icon.png`, G3 `g3-icon.png` (AI-gen), **G6 `line-icon.png` (โลโก้ไลน์จริง)** จาก `public/assets/icon-game/`; G13 มี cone (mediaSlot) อยู่แล้ว
- **[VERIFY]** `tsc` ผ่าน; ไม่มี lint error ใหม่; รอ browser QA
- **[NOTE]** ไฟล์ icon (g1/g3 ~1.5–2MB) ใหญ่สำหรับกล่อง 96px — ควร optimize/ย่อภายหลัง (แยก task ได้)

## 2026-08-04 (CODE — US-CF-29: G1 render bold จริง + ลบ ":" หมวดข่าว)
- **[NEW] `src/components/RichText.jsx`** — แปลง markdown `**เน้น**`→`<strong>` เป็น React node (ปลอดภัย ไม่ใช้ dangerouslySetInnerHTML)
- **[CODE] `G1FactCheck.jsx`** — ใช้ `RichText` กับ `explanation` (หน้าเฉลย) → เห็นตัวหนาจริง ไม่มี `**` โผล่; ลบ ":" จากหมวดข่าว q3/q4 (`ข่าวสารสุขภาพ`/`ข่าวสารการเตือนภัย`)
- **[CODE] `NewsMessageView.jsx`** — ใช้ `RichText` กับ claim ทั้งสกิน LINE/SMS (รองรับ bold ในหน้าจำลองแชท)
- **[VERIFY]** `tsc`/lint ผ่าน; ไม่มี ":" หมวดข่าวเหลือ; รอ browser QA

## 2026-08-04 (CODE — US-CF-30: จัดหน้าชื่อคลิป (video intro) กึ่งกลางแบบ Start Menu)
- **[CODE] `src/app/lessons/[id]/video/page.tsx`** (phase `intro`) ตาม [US-CF-30](./agile/user-stories/archives/US-CF-30.md) — เปลี่ยนจาก `content-area my-auto` + ปุ่ม `mt-auto` (ชิดล่าง มีช่องว่างใหญ่) เป็น `screen-container justify-center` + ClipTitleCard + ปุ่ม "ดูคลิป" อยู่ใต้ข้อความทันที (จัดกลุ่มกึ่งกลางแบบ Start Menu)
- **[VERIFY]** `tsc` ผ่าน; ไม่มี lint error ใหม่; รอ browser QA

## 2026-08-04 (DOCS — feedback ต่อเนื่อง: US-CF-29/30/31)
- **[NEW] 3 task docs** (ML-2026-08-04 #14–17):
  - [US-CF-29](./agile/user-stories/archives/US-CF-29.md) — G1 render `**bold**`→ตัวหนาจริง + ลบ ":" จากหมวดข่าว
  - [US-CF-30](./agile/user-stories/archives/US-CF-30.md) — จัด layout หน้าชื่อคลิป (video intro) กึ่งกลางแบบ Start Menu
  - [US-CF-31](./agile/user-stories/archives/US-CF-31.md) — หน้า intro เกม ใส่ไอคอนจริง (AI-gen ต่อเกม / โลโก้ไลน์ G6) แทน "?"
- ลงทะเบียนใน backlog + เพิ่มแถว #14–17 ใน [ML-2026-08-04](./agile/meeting-log/ML-2026-08-04-client-feedback.md); docs อย่างเดียว ยังไม่แตะโค้ด

## 2026-08-04 (CODE — US-CF-24: G1 วิธีเล่น/หมวดข่าว + flow หน้าคะแนน→หน้าชื่อคลิป)
- **[CODE] `src/components/G1FactCheck.jsx`** — objective วิธีเล่น → "ลองอ่านข้อความต่อไปนี้ แล้วพิจารณาว่าจริงหรือไม่"; claim ข้อน้ำมะนาวโซดา prefix `ข่าวสารการเตือนภัย:`→`ข่าวสารสุขภาพ:` (q4 พายุฝนคงไว้—เป็นการเตือนภัยจริง)
- **[CODE] flow หลังจบเกม (item 3)** ตาม [US-CF-24](./agile/user-stories/archives/US-CF-24.md):
  - `src/app/lessons/[id]/game/page.tsx` — flow จบเกม → ไปหน้า **summary (ดาว)** เสมอ (เดิมไปคลิปตรง)
  - `src/app/lessons/[id]/summary/page.tsx` — แก้ flow-next ให้ใช้ `flow.ts` (G1→topic-3, G3→topic-6, G6→G13); ปุ่ม "ดูคลิปบทถัดไป"/"ไปเล่นเกมฝึกสมอง"
  - `src/app/lessons/[id]/video/page.tsx` — เพิ่ม phase **"intro"** หน้าชื่อคลิป (flow + topic-3/topic-6): "รับชมคลิป / [ชื่อ] / กันเลย!" + ปุ่ม "ดูคลิป" (auto 15 วิ); ชื่อคลิป topic-3="ทำไมคนถึงเชื่อข่าวปลอม", topic-6="เชื่อได้หรือไม่"
  - **[NEW] `src/components/ClipTitleCard.tsx`** — component ชื่อคลิป 3 บรรทัด ใช้ร่วม Start Menu (US-CF-22) + video intro
- **[VERIFY]** `tsc` ผ่าน; unit 19/19 ผ่าน; ไม่มี lint error ใหม่; รอ browser QA

## 2026-08-04 (CODE — US-CF-23: จังหวัด "อื่นๆ" + ช่วงอายุ "อื่นๆ" ในหน้ากรอกข้อมูล)
- **[CODE] `src/app/consent/page.tsx`** ตาม [US-CF-23](./agile/user-stories/archives/US-CF-23.md) — เพิ่ม option `อื่นๆ` ท้าย dropdown จังหวัด; เมื่อเลือก "อื่นๆ" auto-set อำเภอ/ตำบล=`อื่นๆ` (ผ่าน `.min(1)` ใน schema) + **ซ่อน dropdown อำเภอ/ตำบล** (ไม่มี detail เพิ่ม); สรุปพื้นที่แสดง "พื้นที่: อื่นๆ"
- **[CODE] ช่วงอายุ "อื่นๆ"** — เพิ่ม option `{ label: "อื่นๆ", value: "other" }` + เพิ่ม `"other"` ใน `z.enum` ของ `ageGroup` (`src/lib/validations.ts`) เพื่อรองรับผู้เล่นอายุอื่น
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; unit tests 7/7 ผ่าน; ไม่มี lint error ใหม่; รอ browser QA

## 2026-08-04 (DOCS — แยกตาราง Client Feedback รอบ 2026-08-04)
- **[REORG] `01-product-backlog.md`** — ย้าย US-CF-21..28 ออกจากตาราง "Sprint 08" ไปเป็น section/ตารางใหม่ **"Client Feedback — รอบ 2026-08-04"** (คนละวันกับรอบ 2026-07-31 = US-CF-01..20) คง US-UX-08 ไว้ใน Sprint 08
- **[NEW] `02-sprint-planning.md`** — เพิ่ม section/ตาราง **"Client Feedback รอบ 2026-08-04 (task list)"** (US-CF-23..28 งานเร่งก่อนงานแพร่ 17–18 ส.ค.)

## 2026-08-04 (DOCS — US-CF-28: คำกลางทั้งแอป (ลบ "วัยเก๋า" + ตัด ครับ/ค่ะ/คะ))
- **[NEW] [US-CF-28](./agile/user-stories/archives/US-CF-28.md)** — task copy sweep: ลบ "วัยเก๋า" ทุกที่ (19 จุด; live 5 ไฟล์: `app/layout.tsx`, `AppLayout.tsx`, `app/page.tsx`, `app/consent/page.tsx`, `app/certificate/page.tsx`; อีก 4 component เป็น dead) + ตัดคำลงท้าย ครับ/ค่ะ/คะ (ครับ ~66, ค่ะ ~166 บรรทัด) โดยเลี่ยง false positive `คะแนน`
- **[SCOPE ยืนยัน 2026-08-04]** ตัดคำลงท้าย **ทุกที่ = UI + TTS (speaker text) + JSON เกม**; docs อย่างเดียว ยังไม่แตะโค้ด รอสั่ง implement
- ลงทะเบียนใน [product-backlog](./agile/01-product-backlog.md)

## 2026-08-04 (DOCS — Client Feedback รอบ 2026-08-04: US-CF-23..27)
- **[NEW] `docs/agile/meeting-log/ML-2026-08-04-client-feedback.md`** — บันทึกผลตอบรับ 13 ข้อ (หน้ากรอกข้อมูล + G1/G3/G6/G13) พร้อมตารางสรุป
- **[NEW] แตกเป็น 5 task docs:**
  - [US-CF-23](./agile/user-stories/archives/US-CF-23.md) — consent: เพิ่มจังหวัด "อื่นๆ"
  - [US-CF-24](./agile/user-stories/archives/US-CF-24.md) — G1: วิธีเล่น + หมวดข่าว + ปุ่มข้อสุดท้าย
  - [US-CF-25](./agile/user-stories/archives/US-CF-25.md) — G3: ลด header โจทย์ + เพิ่มภาพจริง
  - [US-CF-26](./agile/user-stories/archives/US-CF-26.md) — G6: ชื่อ "จำลองแชทไลน์" + "ไลน์" + ตัดหน้าสถานการณ์ + ปุ่มจบ
  - [US-CF-27](./agile/user-stories/archives/US-CF-27.md) — G13: ป้าย "เกมฝึกสมอง" + ปุ่ม "เล่นอีกรอบ" + sprite ไอติม (`public/assets/ice-cream/`)
- **[NOTE]** ยังเป็น docs อย่างเดียว (🔴 To Do) รอสั่ง implement ทีละอัน; บางข้อรอยืนยันทิศทาง (G1 ปุ่มคะแนน, G6 ปุ่มจบ) และ asset (G3 ภาพจริง)
- ลงทะเบียนใน [product-backlog](./agile/01-product-backlog.md)

## 2026-08-04 (CODE — US-CF-22: จัดข้อความหน้าเริ่ม Flow ชวนดูคลิปแรก 3 บรรทัด)
- **[CODE] `src/app/lessons/page.tsx`** (บล็อก `activeSubPage === "modes"`) ตาม [US-CF-22](./agile/user-stories/archives/US-CF-22.md) — ลบ badge `รู้ทันสื่อวัยเก๋า` + หัวข้อ `พร้อมเริ่มเรียนรู้หรือยัง?` + คำอธิบายเดิม แล้วจัดข้อความชวนดูคลิป 3 บรรทัดตาม design ทีม: `พร้อมแล้วไปดูคลิป` (24px) / `"ใครๆก็ทำสื่อได้"` (34px extrabold) / `กันเลย!` (24px) จัดกึ่งกลาง + ปุ่ม `เริ่มเล่น` เดิม (ไม่แตะ logic)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; รอ browser QA

## 2026-08-04 (CODE — US-UX-08: แสดงคำขวัญ "หยุด คิด ถาม ทำ" บนหน้าแรก)
- **[CODE] `src/app/page.tsx`** ตาม [US-UX-08](./agile/user-stories/archives/US-UX-08.md) — เพิ่ม tagline `หยุด · คิด · ถาม · ทำ` (ตัวหนา 26px สี `--primary-dark`) + ไอคอน `ShieldCheck` ใต้หัวข้อรอง; นำคำขวัญหลักจาก [gdd/02-narrative.md](./gdd/02-narrative.md) มาแสดง; ไม่แตะ badge (สงวนให้โลโก้)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; รอ browser QA

## 2026-08-04 (CODE — US-CF-21: ปรับข้อความ/ปุ่มหน้าแรก Landing)
- **[CODE] `src/app/page.tsx`** ตาม [US-CF-21](./agile/user-stories/archives/US-CF-21.md) — H1 `รู้ทันสื่อ Interactive`→`รู้ทันสื่อ`; H2 →`เรียนรู้ความปลอดภัยออนไลน์ด้วยตัวคุณเอง`; ย่อหน้าแนะนำกระชับขึ้น (ตัด "ครับ!", "คุณพ่อคุณแม่และวัยเก๋า"→"ทุกท่าน", "สแกมเมอร์"→"พวกมิจฉาชีพ"); ปุ่ม `เริ่มต้นเรียนรู้`→`กดที่นี่เพื่อเริ่ม`
- **[SKIP] badge "สำหรับวัยเก๋า & ผู้สูงอายุ" → โลโก้** — ยังไม่ทำ รอ asset โลโก้จริง (เปิด follow-up เมื่อได้ไฟล์)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; รอ browser QA

## 2026-08-04 (CODE — US-UX-07: หน้าเฉลย auto-advance 30 วิ + หยุดนับตอนแตะ/เลื่อน)
- **[CODE] `src/components/AutoAdvanceButton.jsx`** — เพิ่ม prop `paused`; เปลี่ยนตัวนับให้เก็บ "เวลาที่เหลือ" (`remainingRef`) ข้ามช่วง pause/resume แทน `setTimeout` ก้อนเดียว; แถบ progress ใช้ `animationPlayState` หยุดค้างเมื่อ paused
- **[CODE] `src/components/CustomScrollArea.jsx`** — เพิ่ม prop `onActiveChange(active)`; ตรวจ pointer/touch/scroll/wheel → active ตอนโต้ตอบ, กลับ false เมื่อปล่อยนิ้ว+นิ่งเกิน 700ms
- **[CODE] `G1FactCheck.jsx` / `G3AIOrNot.jsx`** — state `autoPaused` (reset ทุกโจทย์), ส่ง `onActiveChange` ให้ `CustomScrollArea` หน้าเฉลย + `delayMs={30000} paused` ให้ `AutoAdvanceButton` ตาม [US-UX-07](./agile/user-stories/archives/US-UX-07.md)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; รอ browser QA

## 2026-08-03 (CODE — US-CF-09B: แยกหัวข้อสถานการณ์ G6 เป็น 2 บรรทัด)
- **[CODE] `src/components/G6LineSimulation.jsx`** ตาม [US-CF-09B](./agile/user-stories/archives/US-CF-09B.md) — ในหน้าแสดงโจทย์ (เฟส `!introDone`) split `scenario.title` ที่ ": " เป็น `scenarioLabel` ("สถานการณ์ที่ N") + `scenarioTitleText` (ชื่อเรื่อง) แล้ว render 2 บรรทัด; มี fallback บรรทัดเดียวถ้าไม่มี ": "
- **[NOTE] แก้ความเข้าใจ**: US-CF-09B คือ **หน้าแสดงโจทย์/สถานการณ์** ไม่ใช่ how-to-play intro (ปรับชื่อ/บริบทใน doc ให้ตรง)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; ไม่เพิ่ม lint issue จากบรรทัดที่แก้ (lint errors เดิมใน G6 มาจาก commit ทีม `1c843ca` US-CF-12 — unescaped `"`, impure render)

## 2026-08-03 (CODE — US-UX-06: padding หัวข้อ+คำอธิบายโจทย์ G3)
- **[CODE] เพิ่ม `pt-[15px] px-[15px]`** ให้ `<div text-left shrink-0>` (หัวข้อ "หัวข้อวิเคราะห์:" + claim) ในหน้าโจทย์ G3 (`G3AIOrNot.jsx`, branch `!isAnswered`) ตาม [US-UX-06](./agile/user-stories/archives/US-UX-06.md) — เนื้อหาไม่ชิดขอบ, ไม่ใส่ padding ล่าง
- **[VERIFY]** `tsc` ผ่าน; รอ browser QA

## 2026-08-03 (CODE — US-FLOW-02: progress bar flow-aware + ต่อโจทย์)
- **[CODE] `AppLayout.tsx`: รื้อ `getProgressPercentage` เป็น flow-aware** — เพิ่ม `FLOW_STEP_ORDER` (video/game×topic-1/3/6 + g13) + `flowStepIndex()`; base ตามตำแหน่งจริงในลำดับ → **monotonic ไม่ถอยหลัง** (แก้บั๊ก game→คลิปบทถัดไปที่เคยลด 66%→55%); onboarding/certificate เป็นค่าคงที่
- **[CODE] event bridge ต่อโจทย์** — เกมยิง `window` CustomEvent `flowStepProgress` (0..1) เมื่อไปโจทย์ถัดไป, AppLayout ฟัง → `setStepFraction` interpolate ในสไลซ์ของสเตป, รีเซ็ตเมื่อเปลี่ยน pathname; G1/G3/G6 ยิง `currentIdx/total`, G13 ยิงตาม timer (สเตปปิดท้ายไต่ ~100%)
- **[VERIFY]** `tsc` ผ่าน; unit tests 13 ผ่าน; ค่า monotonic 22→33→44→55→66→78→89→100; set-state-in-effect เป็นหนี้เดิม (effect นี้มี setSession/setTheme อยู่แล้ว, US-DEBT-01)

## 2026-08-03 (TASK — US-FLOW-02: รื้อระบบนับ progress)
- **[TASK] เพิ่ม [US-FLOW-02](./agile/user-stories/archives/US-FLOW-02.md)** — progress bar ปัจจุบัน (`AppLayout.getProgressPercentage`) คิดจาก route ล้วน ๆ จึง (1) **ค้าง** ตอนอยู่ใน `/game`, และ (2) **ถอยหลัง** ในสาย video-first (`game` idx5 → `video` บทถัดไป idx4 = 66.6%→55.6%)
- **[GOAL] progress เดินหน้าตาม flow position** (คลิป→เกม→…→G13) แบบ monotonic (ไม่ถอยหลัง), ขยับเมื่อไปสเตปถัดไป, ถึง ~100% ตอนจบ; แนวทาง: map `FLOW_SEQUENCE`+`currentLessonId`+`currentStep` เป็น step index + กันถอยด้วย `Math.max(prev, computed)`
- **[SYNC]** ลงทะเบียนใน Product Backlog (Sprint 08) + Project Index; ยังไม่แตะโค้ด (task ใหม่ รอเริ่ม)

## 2026-08-03 (CODE — US-CF-03B: polish Intro (font + scroll) + กฏ AGENT.md)
- **[CODE] `src/components/GameIntro.tsx`** ตาม [US-CF-03B](./agile/user-stories/archives/US-CF-03B.md) — ขยายฟอนต์ "วิธีเล่น" จาก `clamp(14,·,17)` เป็น `clamp(18,·,22)` (max ≥20px ตามเกณฑ์ผู้สูงอายุ); ยก min ของ objective/instructions เป็น 18px
- **[FIX] intro scroll ได้** — restructure เป็น `overflow-y-auto` + inner `min-h-full` → จอสูงพอจัดกึ่งกลาง, จอเตี้ยเลื่อนได้ ไม่โดนบีบจน UI พัง (กระทบทุกเกมที่ใช้ GameIntro: G1/G3/G6/G13)
- **[UI] ปุ่มเริ่มเล่น dock ชิดล่าง** — ย้ายปุ่มออกจากพื้นที่ scroll มาเป็นปุ่มเต็มความกว้างชิดล่าง (`btn w-full min-h-[100px] rounded-t-[25px] rounded-b-none text-[26px]`) สไตล์เดียวกับปุ่มหน้าอื่น
- **[RULE] เพิ่ม 2 กฏใน [AGENT.md](./AGENT.md)** (Design Tokens & Accessibility): (ก) ห้ามตัวหนังสือเล็ก — ≥20px ใช้กับทุก label/eyebrow/caption ไม่ใช่แค่ body, clamp max ต้อง ≥20px; (ข) ทุกหน้า/content ใหม่ต้อง scroll ได้ (`overflow-y-auto`+`min-h-full`) ห้าม layout บีบตายตัว
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint GameIntro สะอาด; รอ browser QA จอเตี้ย

## 2026-08-03 (DOC — เพิ่ม User Stories CF-16 ถึง CF-20 จาก Client Feedback เพิ่มเติม)
- **[DOC] เพิ่ม 5 User Stories ใหม่ใน [Product Backlog](./agile/01-product-backlog.md) → Client Feedback** จากข้อเสนอแนะเพิ่มเติม 2026-08-03:
    - [US-CF-16](./agile/user-stories/archives/US-CF-16.md) — G6: แยก "สถานการณ์" ออกจากชื่อเหตุการณ์
    - [US-CF-17](./agile/user-stories/archives/US-CF-17.md) — G13: จำกัดแสดงไอศกรีมซ้อนสูงสุด 4 ลูก
    - [US-CF-18](./agile/user-stories/archives/US-CF-18.md) — G13: เพิ่มไอศกรีมลูกที่ 2 เมื่อคะแนนถึง ~10
    - [US-CF-19](./agile/user-stories/archives/US-CF-19.md) — G13: ไอติมคู่พิเศษ (double scoop) ให้ ×2 คะแนน
    - [US-CF-20](./agile/user-stories/archives/US-CF-20.md) — G13: เปลี่ยนจาก touch-to-move เป็น drag-to-move
- **[DOC] Version bump** 1.5 → 1.6

## 2026-08-03 (CODE — US-CF-01B: Navigation drawer)
- **[CODE] เพิ่ม navigation drawer ใน `src/components/AppLayout.tsx`** ตาม [US-CF-01B](./agile/user-stories/archives/US-CF-01B.md) — ปุ่ม ☰ (Menu) มุมซ้ายของ header เปิดเมนูสไลด์จากซ้าย + overlay dim (สไตล์ Google Drive ตามภาพทีม)
- **[CODE] ย้ายปุ่มรีเซ็ตเข้า drawer + เพิ่ม "ไปหน้าแรก"** — drawer มี 2 รายการ: "ไปหน้าแรก" (`router.push("/")` + log `nav_home_from_drawer`) และ "รีเซ็ตข้อมูล" (`handleResetAll` เดิม); **ไม่มีปุ่มปรับ font** (ตาม US-CF-01)
- **[UX] เปิด/ปิด**: overlay แตะปิด + ปุ่ม X; `transition-transform` สไลด์; ปุ่มเมนู `min-h-14`; z-50 เหนือ header; drawer อยู่ใน main return จึงไม่โผล่ใน `/dev`, `/facilitator`
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint ไม่มี issue ใหม่ (คงหนี้เดิม theme/session unused, any, set-state-in-effect); รอ browser QA

## 2026-08-03 (CODE — US-CF-08: G1 โจทย์เป็นข้อความแชท LINE/SMS)
- **[CODE] สร้าง `src/components/NewsMessageView.jsx`** ตาม [US-CF-08](./agile/user-stories/archives/US-CF-08.md) (client feedback #8) — แสดงโจทย์ข่าวเป็นข้อความเข้าในแอปแชทจริง 2 skin: **LINE** (พื้นครีมลายจุด/ฟองขาว แบบ G6) และ **SMS** (Google Messages ของ Android — header back+avatar+ไอคอน, ฟองเทาชิดซ้าย); แต่ละ skin มี avatar, ชื่อ/เบอร์ผู้ส่ง, timestamp + footer แจ้ง "หน้าจอจำลอง"
- **[DECISION] สุ่มสกิน LINE/SMS ต่อโจทย์** (ทีมเลือก 2026-08-03) — deterministic จาก question id (`channelForId`) ให้ได้ mix ทั้งสองแบบ, ไม่ flicker, และเป็น pure function (เลี่ยง Math.random ใน render ที่ผิดกฎ react)
- **[CODE] G1 render `<NewsMessageView>` แทน news card เดิม** ในสถานะโจทย์ — ไม่แตะ logic ตอบ/เฉลย/analytics
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint สะอาด (0 issue) ทั้ง NewsMessageView + G1; รอ browser QA พอดีจอ mobile portrait

## 2026-08-03 (DOC — sync สถานะ client feedback ใน meeting-log)
- **[DOC] อัปเดตตาราง "รายการสิ่งที่ต้องดำเนินการ" ใน [ML-2026-07-31](./agile/meeting-log/ML-2026-07-31-client-feedback.md)** — #1 (`f567555`), #2 (`ed33259`), #3 (`ecccb48`), #6 (`bb3d694`), #7 (`aecd57e`) เป็น 🟢 Done code (รอ browser QA); #4 Done อยู่แล้ว (`8ba7c77`)
- **[DOC] ปรับ status line ด้านบน** เป็น 🟡 กำลังดำเนินการ (เสร็จโค้ด 6/15) + ลิงก์ task ต่อยอด US-CF-01B / US-CF-09B

## 2026-08-03 (CODE — US-CF-07: รื้อ Flow กลับเป็น video-first)
- **[CODE] รื้อสาย Flow กลับเป็น "คลิป→เกม"** ตาม [US-CF-07](./agile/user-stories/archives/US-CF-07.md) (client feedback #7) กลับทิศจาก game-first (`863895c`):
  - `src/lib/flow.ts`: rename `nextFlowGameAfterVideo` → `nextFlowLessonAfterGame` (advance ลำดับหลัง "เกม" จบ) + แก้ doc comment เป็น video-first
  - `lessons/page.tsx`: entry Flow → `currentStep:"video"` + `/lessons/{first}/video`
  - `game/page.tsx`: หลังเกมจบ (flow) → คลิปบทถัดไป (`nextFlowLessonAfterGame`) หรือ `/lessons/flow-g13/game` ถ้าเป็นบทสุดท้าย
  - `video/page.tsx`: หลังคลิปจบ → เกมบทเดียวกัน (ทั้ง flow/manual); ลบ import flow ที่ไม่ใช้; ปรับ label ปุ่ม ("ไปเล่นเกม")
- **[SYNC] US-FLOW-01 → 🔨 โค้ด video-first เสร็จ** (รวม G13→Start Menu จาก US-CF-06); ลำดับสุดท้าย: คลิป(topic-1)→G1→คลิป(topic-3)→G3→คลิป(topic-6)→G6→G13→Start Menu
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; unit tests 13 ผ่าน (vitest); ไม่มี lint issue ใหม่ (คงหนี้เดิมของ page files — US-DEBT-01); รอ browser QA เดินสายเต็ม + resume + ยืนยัน Manual

## 2026-08-03 (TASK — US-CF-09B: แยกหัวข้อสถานการณ์ G6 เป็น 2 บรรทัด)
- **[TASK] เพิ่ม [US-CF-09B](./agile/user-stories/archives/US-CF-09B.md)** (จอเดียวกับ [US-CF-09](./agile/user-stories/archives/US-CF-09.md)) — หน้า intro สถานการณ์ของ G6 แยกหัวข้อจากบรรทัดเดียว `"สถานการณ์ที่ N: <ชื่อเรื่อง>"` เป็น 2 บรรทัด (ป้ายลำดับ + ชื่อเรื่อง) ตามภาพ before/after จากทีม
- **[SYNC]** ลงทะเบียนใน Product Backlog (บล็อก Client Feedback) และ Project Index; ยังไม่แตะโค้ด (task ใหม่ รอเริ่ม)

## 2026-08-03 (CODE — US-CF-06: จบ G13 → กลับ Start Menu)
- **[CODE] เปลี่ยนปลายทางหลังจบ G13** ใน `src/app/lessons/[id]/game/page.tsx` (branch `FLOW_G13_ID`) ตาม [US-CF-06](./agile/user-stories/archives/US-CF-06.md) (client feedback #6) — จาก `router.push("/posttest")` → `router.push("/lessons")` (Start Menu ที่มีปุ่ม Play) พร้อม `saveProgress({ currentStep:"lessons", currentLessonId:undefined })`
- **[NOTE] posttest ถูกถอดออกจากปลาย Flow** → `/posttest` unreachable ผ่าน Flow; ทีมต้องตัดสินว่าจะย้าย/เก็บ posttest ไว้จุดใด (บันทึกใน US-CF-06 + US-FLOW-01)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint ไม่มี issue ใหม่ (คงหนี้เดิม set-state-in-effect); รอ browser QA end-to-end

## 2026-08-03 (CODE — US-CF-03: หน้าแนะนำก่อนเริ่มเกม (Intro Panel))
- **[CODE] สร้าง shared component `src/components/GameIntro.tsx`** ตาม [US-CF-03](./agile/user-stories/archives/US-CF-03.md) (client feedback #3) — หน้าแนะนำ: ชื่อเกม + วัตถุประสงค์ 1 บรรทัด + กริดวิธีเล่น (ไอคอน+ข้อความ) + ปุ่ม "เริ่มเล่น"; props ยืดหยุ่น (icon/mediaSlot, container/startButton className) ออกแบบพอดีจอเดียวตามเกณฑ์ผู้สูงอายุ
- **[CODE] ใส่หน้าแนะนำใน G1/G3/G6** — G1/G3 เพิ่ม phase `showIntro` นำหน้าโจทย์แรก; G6 เพิ่ม phase `showHowTo` (how-to-play ระดับเกม) นำหน้า scenario intro เดิม; ทุกเกม log `game_intro_start`
- **[REFACTOR] G13 ใช้ GameIntro แทน tutorial เดิม + แก้เนื้อหา** — เปลี่ยนชื่อเป็น "ต่อไอติมรู้ทันสื่อ" + objective เชิงชวนเล่น; คงธีมแอมเบอร์ผ่าน `containerClassName`/`startButtonClassName` และรูปกรวยผ่าน `mediaSlot` (การขัดเกลา copy สร้างแรงจูงใจเพิ่มยังอยู่ใน US-CF-13)
- **[DECISION] แสดงหน้าแนะนำทุกครั้งที่เปิดเกม** (per-game, ไม่ใช้ localStorage flag) — ตอบ open question ของ US-CF-03
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint 5 warnings เป็นหนี้เดิมทั้งหมด (`<img>` G3, `RESPONSE_*` unused G6) ไม่มี issue ใหม่; รอ browser QA พอดีจอ (AC #5)

## 2026-08-03 (CODE — US-CF-02: Start Menu เหลือปุ่ม Play เดียว)
- **[CODE] ซ่อนโหมด Manual + เปลี่ยนปุ่ม Auto Flow เป็นปุ่ม Play** ใน `src/app/lessons/page.tsx` ตาม [US-CF-02](./agile/user-stories/archives/US-CF-02.md) (client feedback #2) — เพิ่ม flag `SHOW_MANUAL_MODE = false` (soft-hide, ไม่ลบโค้ด), ปุ่ม Flow กลายเป็นปุ่ม "เริ่มเล่น" + ไอคอน `Play` ปุ่มเดียวกลางจอ, ปรับ heading เป็น "พร้อมเริ่มเรียนรู้หรือยัง?"
- **[GUARD] mount logic ก็ gate ด้วย `SHOW_MANUAL_MODE`** — ผู้ใช้ที่มี cookie `learningMode=manual` เดิมจะไม่หลุดไปหน้า lessons list อีก แต่เข้า Start Menu (Play) เสมอ
- **[KEEP] ไม่แตะ `handleStartFlowMode`** (ข้อกำหนด: ห้ามเปลี่ยน behavior ของ Auto Flow) — หมายเหตุ: ปัจจุบันยัง game-first ตาม `863895c`, การรื้อกลับเป็น video-first เป็นงานของ [US-FLOW-01](./agile/user-stories/archives/US-FLOW-01.md)
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; `eslint lessons/page.tsx` ไม่มี issue ใหม่ (คงหนี้เดิม: `useState<any>`, set-state-in-effect — US-DEBT-01); รอ browser QA (AC #4)

## 2026-08-03 (TASK — US-CF-01B: Menu Drawer + ปุ่มไปหน้าแรก)
- **[TASK] เพิ่ม [US-CF-01B](./agile/user-stories/archives/US-CF-01B.md)** (ต่อยอด [US-CF-01](./agile/user-stories/archives/US-CF-01.md)) — ย้าย action ใน header (ปุ่มรีเซ็ต) เข้า **menu drawer** + เพิ่มปุ่ม **"ไปหน้าแรก"** → Start Menu / Landing (`/`)
- **[CONSTRAINT] ไม่นำปุ่มปรับขนาด font (ก/ก+/ก++) กลับมา** — ทีมยืนยันไม่ต้องการให้ปรับขนาด font ได้อีก; "action เดิมบนแท็บปรับขนาด UI" ที่ย้ายเข้า drawer = ปุ่มรีเซ็ต ไม่รวม font
- **[SYNC]** ลงทะเบียนใน Product Backlog (บล็อก Client Feedback) และ Project Index; ยังไม่แตะโค้ด (task ใหม่ รอเริ่ม)

## 2026-08-03 (CODE — US-CF-01: ลบแท็บปรับขนาด UI)
- **[CODE] ลบ UI ปุ่มปรับขนาดตัวอักษร (ก/ก+/ก++) ออกจาก header** ใน `src/components/AppLayout.tsx` ตาม [US-CF-01](./agile/user-stories/archives/US-CF-01.md) (client feedback #1) — ลบ state `size`, handler `changeSize`, และ `initialSize` ออกจาก destructure เพื่อไม่ให้เกิด unused-var; ปุ่มรีเซ็ต + header คงเดิม
- **[KEEP] คงกลไก font-size เบื้องหลัง** (AC #3) — `layout.tsx` ยังอ่าน cookie `naplab_ml_size` → `data-size`, สเกลใน `globals.css` ไม่แตะ; หากต้องเปิด UI ใหม่คืนปุ่มที่ comment ไว้ใน header
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; `eslint AppLayout.tsx` ไม่มี issue ใหม่ (คงหนี้เดิม: theme/session unused, `any`, set-state-in-effect — อยู่ใน US-DEBT-01); รอ browser QA ยืนยัน layout (AC #2)

## 2026-08-03 (DECISION — Client feedback 2026-07-31: กลับ Flow เป็น video-first + G13→Start Menu)
- **[DECISION] รับ client feedback [ML-2026-07-31](./agile/meeting-log/ML-2026-07-31-client-feedback.md) ข้อ #6, #7** — Flow เรียนต่อเนื่องกลับเป็น **วิดีโอนำ→เกม** (คลิป→G1→คลิป→G3→คลิป→G6) และ **จบ G13 → กลับ Start Menu** (ไม่ไป posttest) → กลับทิศ [US-FLOW-01](./agile/user-stories/archives/US-FLOW-01.md) commit `863895c` ที่เป็น game-first + posttest
- **[DOC] เขียน [US-FLOW-01](./agile/user-stories/archives/US-FLOW-01.md) ใหม่เป็น v2.0** — flow diagram/AC/technical tasks เป็น video-first; ปิด Open Question ปลาย G13 (= Start Menu); ระบุชัดว่าโค้ด `863895c` ต้องรื้อกลับ; สถานะ 🔁 REVISED (ยัง mark done ไม่ได้ตาม AGENT ข้อ 1)
- **[DOC] เพิ่มหมายเหตุ Override ใน [US-CF-06](./agile/user-stories/archives/US-CF-06.md) (ถอด posttest ปลาย Flow) และ [US-CF-07](./agile/user-stories/archives/US-CF-07.md) (video-first แทน game-first)**
- **[SYNC] [Product Backlog](./agile/01-product-backlog.md)** — แก้แถว US-FLOW-01 (AC + สถานะ 🔁 REVISED); **sync สถานะ US-CF-04 ใน [ML-2026-07-31](./agile/meeting-log/ML-2026-07-31-client-feedback.md) เป็น 🟢 Done (`8ba7c77`)** ให้ตรงกับ backlog (ตรวจแล้ว: `GameChoiceButton.jsx` + globals.css + G1/G3/G6 แก้จริง)
- **[NOTE] ยังไม่แตะโค้ด** — รอบนี้อัปเดตเฉพาะเอกสารตามคำสั่ง "อัปเดตเอกสารก่อน"; การรื้อโค้ด video-first + G13→Start Menu เป็น task ถัดไป

## 2026-07-31 (FEEDBACK — เพิ่มผลตอบรับเรื่องเสียง Effect และ BG ของ G13)
- **[DOC] เพิ่มข้อ 11 ใน [FB-2026-07-31-playtest.md](./agile/feedback/FB-2026-07-31-playtest.md)** — บันทึกข้อเสนอแนะเพิ่มเติมจากผู้ทดสอบสำหรับเกมไอติม G13: เพิ่มเสียง Effect (SFX) เช่น เสียงวางสกู๊ป, รับออร์เดอร์, ตักสำเร็จ/ผิดพลาด และเสียงเพลงประกอบพื้นหลัง (BGM); อัปเดตตารางสรุป, รายละเอียด, ความเกี่ยวข้องกับ `US-GAME-13-R2` และรายการสิ่งที่จะต้องทำถัดไป

## 2026-07-31 (FIX — เริ่ม auto-advance หลังคลิปจบ)
- **[FIX] แก้จังหวะ countdown ของ `video/page.tsx`** — ก่อนคลิปจบ ปุ่ม "ต่อไป" เป็นปุ่มปกติและยังไม่จับเวลา; เมื่อ YouTube ส่งสถานะ `ENDED` จึง mount `AutoAdvanceButton` เพื่อแสดง progress เฉพาะในปุ่มถัดไปและ auto-advance หลัง 15 วินาที
- **[FIX] เล่นซ้ำ reset countdown** — กด "เล่นซ้ำ" จะ unmount progress/ยกเลิก timer ระหว่างดูใหม่ และเริ่มรอบ 15 วินาทีใหม่เมื่อคลิปจบอีกครั้ง
- **[UI] ทำ progress ให้มองเห็นบนปุ่มพื้นขาว** — เพิ่ม optional `progressClassName` ให้ shared `AutoAdvanceButton` (ค่า default เดิมยังเป็น `bg-white/30` จึงไม่กระทบ G1/G3/G6) และกำหนดหน้าคลิปเป็น `--primary-light`; แถบถูก clip อยู่เฉพาะครึ่งปุ่ม "ต่อไป" ส่วน "เล่นซ้ำ" ไม่มี progress
- **[DOC] Sync [US-VIDEO-01](./agile/user-stories/archives/US-VIDEO-01.md) และ [Sprint 08](./agile/sprint-backlog/sprint-08.md) ให้ตรงพฤติกรรมที่แก้**

## 2026-07-31 (CODE — รื้อหน้าคลิปวิดีโอสั้น US-VIDEO-01)
- **[CODE] รื้อ `video/page.tsx` ตาม US-VIDEO-01** — header กระชับ (badge "บทที่ X" + ชื่อคลิป, `flex items-center` ให้ badge center แนวตั้งแม้ชื่อ wrap หลายบรรทัด); กล่องคลิปเป็น `flex-1 min-h-0` พื้นดำกรอบ teal ให้ YT iframe letterbox (fit-in) เต็มพื้นที่ที่เหลือ
- **[MECHANIC] ปุ่มล่าง 2 ตัว (เล่นซ้ำ | ต่อไป)** สไตล์ G1/G3/G6 (ติดกัน เส้นคั่น radius 25px บน) — "ต่อไป" กดข้ามได้ทันทีและใช้ `AutoAdvanceButton` แสดง progress/ไปเกมถัดไปเองเมื่อครบ 15 วิ (`video_auto_advance`); เมื่อคลิปจบหรือผู้ใช้กด "เล่นซ้ำ" จะยกเลิก auto-advance โดย "เล่นซ้ำ" ใช้ `seekTo(0,true)` + `playVideo()` และ log `replay_video`
- **[CLEANUP] ลบองค์ประกอบไม่จำเป็น** — subtitle "*กรุณารับชม...*", ปุ่ม external YouTube (`open_external_youtube`), ลิงก์ "ข้ามวิดีโอ (ทดสอบ)" (`skip_video`/`handleSkip`) และตัวแปรที่ค้าง (`videoFinished`, `videoUrl`)
- **[DOC] Sync [US-VIDEO-01](./agile/user-stories/archives/US-VIDEO-01.md) และ [Sprint 08](./agile/sprint-backlog/sprint-08.md)** ให้ตรง implementation ใหม่; คงสถานะรอ QA เพราะยังไม่ได้ playtest บนอุปกรณ์จริง
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint ไม่เพิ่ม issue ใหม่ (คงหนี้เดิมของไฟล์: YT `any`, `sdkLoaded` let, empty catch, setState-in-effect — อยู่ใน US-DEBT-01)

## 2026-07-31 (TASK — รื้อหน้าคลิปวิดีโอสั้น)
- **[TASK] เพิ่ม [US-VIDEO-01](./agile/user-stories/archives/US-VIDEO-01.md)** — รื้อ UI หน้าคลิป (`video/page.tsx`) จาก design draft ผู้ใช้: header กระชับ (badge "บทที่ X" + ชื่อคลิปด้านบน, badge center แนวตั้งเมื่อชื่อยาว), คลิป fit-in ในกล่องใหญ่ขึ้น (letterbox ไม่ crop), ลบ subtitle/ปุ่ม external YouTube/ลิงก์ skip ทดสอบ
- **[MECHANIC] ปุ่มล่าง 2 ตัวสไตล์ G1/G3/G6** — เล่นซ้ำ | ต่อไป (ติดกัน มีเส้นคั่น); task draft เดิมเสนอปลดล็อกเมื่อคลิปจบหรือครบ 15 วินาที แต่ implementation ล่าสุดเปลี่ยนเป็นเริ่ม progress/auto-advance 15 วินาทีหลังคลิปจบเท่านั้น; "เล่นซ้ำ" ใช้ YouTube IFrame API (`seekTo(0)` + `playVideo()`) และ reset countdown
- **[SYNC]** register ใต้ [US-UX-05](./agile/user-stories/archives/US-UX-05.md) ใน Sprint 08 (v1.2); ยังไม่แตะโค้ด implementation

## 2026-07-31 (CODE — G13 Canvas Remake v2)
- **[CODE] Remake `G13ScoopStacker.tsx` บน HTML Canvas** — React ดูแล tutorial/HUD/summary เท่านั้น; scoop, bomb, cone/tower, debris, collision และ wobble อยู่ใน `requestAnimationFrame` simulation
- **[MECHANIC] เกมรับไอติมจริง 120 วินาที** — เพิ่มเวลาจาก prototype 75 วินาทีเป็น 2 นาทีเพื่อเล่นได้จุใจและเห็น camera/sky progression; ตัด content pool/emoji/ข้อความ good-bad ออกจาก gameplay; scoop ต่อทันทีเมื่อชนยอดหอ (ลูกแรกชนกรวย); ระเบิดชนแล้วไอติมบนสุดร่วงไม่เกิน 2 ลูก; ไม่มี Game Over
- **[FIX] ไอติมลูกแรกแนบปากกรวย** — ชดเชยพื้นที่โปร่งด้านบนของ SVG ด้วย `CONE_SCOOP_OVERLAP` และใช้ offset เดียวกันทั้งตำแหน่งวาดกับ collision target จึงไม่เห็นช่องว่างระหว่างฐานกองกับขอบกรวย
- **[FEATURE] กล้องติดตามหอแบบเกมต่อตึก** — เมื่อยอดหอผ่านเส้น 48% ของ playfield ระบบเพิ่ม Canvas world offset ให้ยอดอยู่ในจอและเลื่อนกรวยลงแทนการย่อหอ; camera easing ถอยกลับอัตโนมัติเมื่อระเบิดทำชั้นลดลง พร้อม parallax เมฆเล็กน้อย
- **[FIX] พื้นที่ลากไม่หายตามกรวย** — เพิ่ม fixed input hit area ที่ช่วงล่าง 34% ของ playfield พร้อม pointer capture; ผู้เล่นเริ่มลากใหม่จากพื้นที่เดิมได้แม้ camera follow เลื่อนกรวยพ้นขอบจอ
- **[FEATURE] ท้องฟ้าเปลี่ยนตามความสูง** — map camera offset เป็น altitude 0–1 เพื่อค่อย ๆ blend ฟ้ากลางวันเป็นอวกาศ; เมฆจางลงและดาว deterministic 42 ดวงค่อย ๆ ปรากฏ/กระพริบ โดยย้อนสว่างกลับเมื่อหอเตี้ยลง
- **[FIX] World bounds + high-DPR** — canvas clip วัตถุพ้นจอ, cleanup debris, จำกัดกรวยในขอบ playfield, resize logical coordinates และ scale backing store ตาม `devicePixelRatio` โดยไม่เปลี่ยน physics
- **[ART] เพิ่ม `public/assets/g13-waffle-cone.svg`** — กรวย vector ทรงจริงพร้อมขอบและลายวาฟเฟิล; ไอติม/ระเบิดวาดด้วย Canvas path/gradient
- **[DOC] อัป `design-g13.md` เป็น v2** และ `US-GAME-13-R2` เป็น 🔍 In QA; ยังไม่ติ๊ก Acceptance Criteria จนกว่า runtime playtest ผ่าน
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; ESLint G13 ไม่มี error (warning `<img>` tutorial 1 รายการ); `git diff --check` ผ่าน

## 2026-07-30 (TASK — G13 Canvas Remake)
- **[TASK] เพิ่ม [US-GAME-13-R2](./agile/user-stories/archives/US-GAME-13-R2.md)** — remake เกมวางไอติมใหม่บน HTML Canvas; ตัด emoji/ข้อความความรู้จากวัตถุเกม เปลี่ยนเป็นไอติมจริงและอุปสรรคระเบิดที่ทำไอติมบนสุดร่วงไม่เกิน 2 ลูก
- **[MECHANIC] ระบุ stack/collision ใหม่** — ลูกแรกลงกรวย ส่วนลูกถัดไปต่อทันทีเมื่อชนไอติมบนสุด; หอโยกมากขึ้นตามความสูง; วัตถุพ้น playfield ต้องถูก clip/cleanup ไม่ถูก CSS บีบ; คงเวลาเดิม 75 วินาทีและไม่มี Game Over
- **[ART] กำหนด asset กรวย SVG/vector** — ทรงกรวยจริงพร้อมลายวาฟเฟิล; runtime game object render ลง Canvas และรองรับ high-DPR โดย physics ไม่เปลี่ยน
- **[SYNC]** mark [US-GAME-13-R1](./agile/user-stories/archives/US-GAME-13-R1.md) เป็น superseded และอัปเดต Product Backlog, Sprint 08 และ Project Index ให้ชี้ R2; ยังไม่แตะโค้ด implementation

## 2026-07-30 (UI — responsive font + ปิด browser text autosizing, G1/G3 reveal)
- **[DOC] ปรับ requirement หน้าเฉลย G1/G3 ให้ตรงแบบ G6** (`US-GAME-01-R1.md`, `US-GAME-03-R1.md`) — หลังตอบไม่ย้ำข่าว/ภาพเดิม; เหลือ verdict, คำอธิบายที่ scroll ภายใน และปุ่มถัดไป docked ด้านล่าง โดย G3 ยังคงแสดง `ai_disclosure` ในหน้าเฉลย
- **[CODE] ฟอนต์ของ minigame ใช้ fluid `clamp(...)` ครบทุกเกมที่มีใน Dev Game Hub** (`G1`–`G11`, `G13` และ `GameShell`) — ลดตาม viewport แคบโดยไม่ `zoom`/`transform` หรือบีบ root layout และมีขอบบนไม่ให้ขยายเกินค่าที่ออกแบบ
- **[FIX] ปิด browser/WebView text autosizing** (`src/app/globals.css`) — กำหนด `text-size-adjust: none` และ `-webkit-text-size-adjust: none` ที่ `html` เพื่อไม่ให้ display/font scale สูงขยายข้อความซ้ำจากค่าที่ component กำหนด; responsive clamp และตัวเลือกขนาดฟอนต์ของแอปยังทำงานแยกตามเดิม
- **[FIX] G3 กันภาพทับปุ่ม** (`G3AIOrNot.jsx`) — media อยู่ใน `flex-1 min-h-0` + `object-contain`; แถบปุ่มเป็น `shrink-0 relative z-20` จึงอยู่เหนือ media และกดได้เสมอ
- **[VERIFY]** `npx tsc --noEmit` ผ่าน; eslint เฉพาะ G1/G3/GameShell ไม่มี error (เหลือ warning `<img>` เดิม 1 รายการ); production bundle compile + type-check ผ่าน แต่ build หยุดตอน collect page data ที่ `/api/quiz-answers`

## 2026-07-30 (UI — ปุ่มดำเนินการต่อของเส้นทางหลัก)
- **[UI] ปุ่ม CTA ของเส้นทางหลักแนบขอบล่างแบบเดียวกับมินิเกม** — หน้า Landing, Consent และสถานะต่างๆ ของ Pretest/Posttest ใช้ `BottomActionButton` ร่วมกัน โดยไม่มี progress หรือ auto-advance; เนื้อหายังคง padding เดิมและเลื่อนได้แยกจากปุ่ม
- **[CODE] เพิ่มรูปแบบที่ reuse และ override ได้** (`src/components/BottomActionButton.tsx`) — แยกช่องปรับ `appearanceClassName`, `heightClassName`, `shapeClassName` และ `className` เพื่อให้แต่ละหน้าปรับเฉพาะส่วนได้โดยไม่ชนกับค่าเริ่มต้น
- **[SCOPE] ไม่เปลี่ยนหน้าเลือก Flow/Manual** (`src/app/lessons/page.tsx`) — ปุ่มตัวเลือกยังอยู่กึ่งกลางตามเดิม

## 2026-07-30 (UI — หน้าเกมหลักเต็มพื้นที่)
- **[UI] ตัด padding/gap ของ game route** (`src/app/lessons/[id]/game/page.tsx`) — ตัวเกมใน Flow/Manual กินพื้นที่เต็มความกว้างและความสูงที่เหลือใต้แถบชื่อเกม; คง App header, progress bar, แถบชื่อเกม และ UI ภายในแต่ละเกมไว้เหมือนเดิม โดยให้ padding เฉพาะแถบชื่อเกม

## 2026-07-30 (CODE — G6 ย้าย progress 30 วิของ intro ไปไว้บนปุ่ม)
- **[CODE] G6 intro ใช้ `AutoAdvanceButton`** (`G6LineSimulation.jsx`): ย้ายหลอด progress 30 วิ (auto ไปหน้าแชท) จาก progress bar แยกในหน้า intro → **ไปไว้บนปุ่ม "อ่านข้อความเลย"** (แถบ progress บนปุ่มเหมือนปุ่ม "ถัดไป", `delayMs={30000}`); ลบ useEffect timer เดิม + keyframe `g6IntroProgress` ที่ไม่ใช้แล้ว
- **[FIX] แยก callback auto/manual ของ `AutoAdvanceButton`** — เพิ่ม `onAutoAdvance` (fallback เป็น `onClick` เพื่อเข้ากันกับ G1/G3/G6 เดิม) ทำให้ G6 บันทึก `intro_skip` เฉพาะเมื่อผู้ใช้กดเอง ไม่บันทึกผิดเมื่อครบ 30 วิ

## 2026-07-30 (CODE — ปุ่ม "ถัดไป" auto-advance 5 วิ + progress (G1/G3/G6))
- **[CODE] `AutoAdvanceButton.jsx` (ใหม่) — ปุ่มถัดไปกดเองใน 5 วิ + แถบ progress บนปุ่ม** ใช้ร่วม G1/G3/G6 (`G1FactCheck.jsx`, `G3AIOrNot.jsx`, `G6LineSimulation.jsx`, `globals.css`):
  - หลังตอบ/เฉลย ปุ่ม "ถัดไป" นับ 5 วิ แล้วไปข้อถัดไปเอง (ผู้เล่นกดเองก่อนก็ได้); แถบ `bg-white/30` ค่อยๆ เต็มบนปุ่ม (keyframe `autoAdvanceProgress`)
  - ใช้ ref เก็บ callback ล่าสุด (timer ตั้งครั้งเดียวตอน mount ไม่ reset ทุก render) — ข้อสุดท้าย auto ไป onFinish เอง
  - ✅ tsc + lint สะอาด



## 2026-07-30 (CODE — G6 หน้าเฉลย layout แบบ G1 + bullet สั้น)
- **[CODE] G6 หน้าเฉลยเป็น layout แบบ G1** (`G6LineSimulation.jsx`): **แถบผลด้านบน** (คำชม "เยี่ยมมากค่ะ ปลอดภัย!" / "ยังไม่ปลอดภัยนะคะ" + ท่านเลือก X, สีเขียว/แดง) + **กล่องคำอธิบายเต็มจอ scroll ได้** (CustomScrollArea) แทนกล่องลอยกลางจอ
  - เนื้อหา "ทำไมแชทนี้ถึงอันตราย" เป็น **bullet สั้น** — เพิ่ม field `flag` (สรุป 1 บรรทัด) ให้ red flag ทั้ง 15 จุด (คง `desc` ยาวไว้อ้างอิง); ⚠️ copy สั้นเป็น UX summary — flag ทีมวิชาการรับรอง
  - ลบ import `CheckCircle2` ที่ไม่ใช้แล้ว; ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 รวมกล่องเฉลยเป็นกล่องเดียว)
- **[CODE] G6 รวมกล่อง "ผลที่เลือก" + "ทำไมอันตราย" เป็นกล่องเดียว** (`G6LineSimulation.jsx`): บนบอกผลที่เลือก (ถูก/ผิด) + verdict สั้น 1 บรรทัด → เส้นคั่น → "ทำไมแชทนี้ถึงอันตราย" + รายการเหตุผลในกล่องเดียวกัน; **ตัดข้อความ `feedback` เดิมที่พูดซ้ำ "ทำไมถูก/ผิด" ออก** (ซ้ำกับรายการเหตุผล); คงกล่องสรุป (หยุด คิด ถาม ทำ) แยก; ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 หน้าเฉลยเป็นคำอธิบาย ไม่ใช่วงกลมแดง)
- **[CODE] G6 เปลี่ยนหน้าเฉลย** (`G6LineSimulation.jsx`): เอาจอจำลอง + วงกลม/กรอบแดง + tap-to-expand ออกจากหน้าเฉลย (ผู้สูงอายุไม่เข้าใจ) → **แทนด้วยการ์ด "ทำไมแชทนี้ถึงอันตราย"** (รวม `desc` ของทุก red flag เป็นรายการข้อความ) + ผลที่เลือก + สรุป, scroll ด้วย `CustomScrollArea` (scrollbar เสมอ) แนวเดียวกับ G3
  - ⚠️ diverge จาก GDD (ที่ให้ตีกรอบ red flag บนแชท) — flag ทีมวิชาการ; โค้ด red-flag เดิมใน `renderPhoneFrame` คงไว้แต่ไม่ทำงาน (frame โชว์เฉพาะเฟส reading)
  - ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 หน่วงฟองข้อความ 5 วิ)
- **[CODE] G6** (`G6LineSimulation.jsx`): `BUBBLE_REVEAL_DELAY_MS` 900ms → **5000ms** (ฟองข้อความค่อยๆ ขึ้นทีละ 5 วิ ให้ผู้สูงอายุอ่านทัน); ฟองแรกแสดงทันที (delay 0) ฟองถัดไปหน่วง 5 วิ

## 2026-07-30 (CODE — G6 ปุ่มชิดจอ + ตัดลูกศรกลับ)
- **[CODE] G6** (`G6LineSimulation.jsx`): เอาช่องว่างระหว่างจอจำลองกับปุ่ม 3 ตัวเลือกออก (ลบ outer `gap-3` + button `mt-3` → ปุ่มชิดจอ; ย้าย spacing เป็น `mb-3` ที่แถว progress); **ตัดลูกศรกลับ `ArrowLeft` ที่หัวช่องแชทออก** (กันผู้สูงอายุเข้าใจผิดว่ากดออกจากเกมได้) + ลบ import; ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 คำสั่งตอบเป็นข้อความระบบในแชท + ลบ hint ซ้ำ)
- **[CODE] G6 ย้ายคำสั่ง "ตอบกลับยังไง" เข้าไปในแชท** (`G6LineSimulation.jsx`): แสดงเป็น **ข้อความระบบกลางแชท** (กรอบขอบมน ตัวหนา 20px คล้ายข้อความตอน block คน) เมื่ออ่านฟองครบ — เอา `<p>` instruction ใต้กรอบออก; auto-scroll deps เพิ่ม `conversationDone` ให้เลื่อนเห็นข้อความระบบ
- **[CODE] ลบกล่อง hint "ลองอ่านข้อความอีกครั้ง..." + logic idle-hint ทั้งหมด** (hintVisible state, idle-hint useEffect, `IDLE_HINT_DELAY_MS`, `hint_shown` event, setHintVisible) — ความหมายซ้ำกับข้อความระบบในแชท; ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 จอจำลองโล่ง: ตัด bar + scroll ตามจอจริง)
- **[CODE] G6 ปรับจอ LINE จำลองให้โล่ง + scroll ถูกต้อง** (`G6LineSimulation.jsx`): แยก render เป็น 3 เฟส (intro/reading/reveal), extract `renderPhoneFrame(frameClass, chatBodyClass)`:
  - **scroll ตามพื้นที่จริง (flex):** reading = กรอบ `flex-1` + chat body `flex-1 overflow-y-auto` (เดิม `max-h-[40vh]` ไม่ตามจอจริงตอนถูกบีบ); reveal = `max-h-[38vh]` ใน scroll-region
  - **ตัด status bar + input bar ออก** (คนแก่งงคิดว่าส่งข้อความจริง) — เหลือ header + ฟองข้อความ
  - ย้ายคำกำกับ "ไม่ใช่แอป LINE จริง" เป็นแถบเล็กในกรอบจอ (แทน input bar); ย้าย instruction มาใต้กรอบจอ (เดิมอยู่เหนือ กินที่)
  - ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 flow ใหม่ Intro→Chat แก้ crowding)
- **[CODE] G6 แยกเป็น 2 เฟสต่อสถานการณ์** (`G6LineSimulation.jsx`, [US-GAME-06-R1](./agile/user-stories/archives/US-GAME-06-R1.md)): จอ 16:9 เดิม title+instruction+จอจำลอง+ปุ่ม บีบกันจนไม่เหลือที่ →
  - **Intro:** เต็มจอโชว์สถานการณ์ (หัวข้อ + คำนำ) + ปุ่ม "อ่านข้อความเลย →" (ข้าม) + **auto ไปแชทใน 30 วิ** (progress บางๆ, จังหวะนำทางไม่ทำโทษ)
  - **Chat:** จอจำลองได้พื้นที่เต็ม (ตัด title ใหญ่ออก เหลือ instruction เล็ก) → ฟองทยอยขึ้น (gate ด้วย `introDone`) → ปุ่ม 3 ตัวเลือกแสดงแทนปุ่มข้าม
  - state `introDone` (reset ทุกสถานการณ์), auto-advance useEffect 30s, keyframe `g6IntroProgress`
  - ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G6 ปุ่ม + จอ LINE responsive/auto-scroll)
- **[CODE] G6 ปรับปุ่มตอบ + จอจำลอง** (`G6LineSimulation.jsx`, [US-GAME-06-R1](./agile/user-stories/archives/US-GAME-06-R1.md)):
  - ปุ่มตอบ: สลับลำดับ **ปฏิเสธ→ยอมรับ→นิ่งเฉย**, ไอคอนนิ้วโป้ง (`ThumbsUp`/`ThumbsDown`/`EyeOff` แทน Send/Ban), **สีเต็มปุ่ม** (ปฏิเสธ=แดง, ยอมรับ=เขียว, นิ่งเฉย=เหลือง), เอา sub-label วงเล็บออก, ชิดขอบล่าง + radius `25px 25px 0 0`
  - ⚠️ **flag แล้ว/ผู้ใช้ยืนยัน:** เขียว+👍 บน "ยอมรับ" (=ทำตามมิจ, เสี่ยง) ขัดกับเป้าหมายสอน + สีคงที่ = บอกใบ้ — ให้ UX/วิชาการทบทวนก่อน production
  - **จอ LINE จำลอง responsive:** โซนแชท `max-h-[40vh]` + `overflow-y-auto` (หด/ขยายตามความสูง viewport — ใช้ `vh` รองรับ WebView เก่า A10s; ค่า 40vh tunable) + **auto-scroll** ฟองล่าสุด (ref + useEffect on revealedCount)
  - ย้ายคำกำกับ "ไม่ใช่แอป LINE จริง" มาไว้ใต้จอจำลอง (ปุ่มชิดล่างสุด)
  - ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — G3 เอาวงกลมจุดสังเกตออก + หน้าเฉลยแบบ G1)
- **[CODE] G3 ลบระบบวงกลมแดง (hotspot) + หน้าเฉลยแบบ G1** (`G3AIOrNot.jsx`, [US-GAME-03-R1](./agile/user-stories/archives/US-GAME-03-R1.md)):
  - **ลบ hotspot circles + tooltip + `@keyframes pulse`** ออกจากภาพ (ผู้สูงอายุไม่เข้าใจวงกลม + รกจอ) — เหลือเฉลยแค่ผล (จริง/ปลอม) + คำอธิบายข้อความ
  - หน้าเฉลยใช้โครงแบบ G1: การ์ดภาพ + **แถบผลเป็นหัวการ์ด** (สีตามผล) + **แผงคำอธิบาย `CustomScrollArea` (scroll bar เสมอ) ยืดชิดล่าง + ปุ่ม "ต่อไป" ลอยทับ** (radius 25px top); ซ่อนหัวข้อ claim ในหน้าเฉลยเพื่อลดความรก; คงป้าย `ai_disclosure` + ปุ่มซูม
  - ⚠️ **diverge จาก GDD §G3** (ที่กำหนด bounding-box จุดสังเกต) — flag ทีมวิชาการ; data `hotspots` ใน QUESTIONS ปล่อยไว้ไม่ใช้ (ตัดทีหลังได้)
  - ✅ tsc + lint สะอาด (เหลือ `<img>` warning เดิม)
- **[CODE] G3 ขยายฟอนต์หัวข้อคำถามให้เท่า G1** (`G3AIOrNot.jsx`): "หัวข้อวิเคราะห์:" 16→**29px หนา** (เท่าหัวข้อข่าว G1), ตัวโจทย์ 20→**26px** (เท่าเนื้อข่าว G1)

## 2026-07-30 (CODE — G3 ทำ layout/ปุ่มเหมือน G1)
- **[CODE] G3 รื้อ layout ให้เหมือน G1** (`G3AIOrNot.jsx`, [US-GAME-03-R1](./agile/user-stories/archives/US-GAME-03-R1.md)): เปลี่ยนเป็น 3 โซน (toolbar บน / หัวข้อ+ภาพ+เฉลย scroll กลาง / ปุ่มตอบ 1 แถว**ชิดขอบล่าง**), ปุ่มตอบแล้วสลับเป็นปุ่ม "ต่อไป" (สูง 100px, radius `25px 25px 0 0`)
  - **เปลี่ยน label + ไอคอนให้เหมือน G1** (ตามคำสั่งผู้ใช้): จริง=👍`ThumbsUp`(เขียว)=`real`, ปลอม=👎`ThumbsDown`(แดง)=`ai`, ไม่แน่ใจ=❓`CircleHelp`(teal)=`unsure` (เลิกใช้ Bot/Camera)
  - ⚠️ **divergence จาก GDD** (คำ "สร้างโดย AI"/"ภาพถ่ายจริง" → "จริง/ปลอม") — logic (real/ai/unsure) + ai_disclosure ไม่เปลี่ยน; **flag ให้ทีมวิชาการยืนยันคำ "ปลอม"**
  - ✅ tsc + lint สะอาด (เหลือ pre-existing `<img>` warning เดิม)

## 2026-07-30 (US-DEVHUB-01 — เพิ่มฟอนต์ result modal ใน Dev Game Hub)
- **[DOC] สร้าง [US-DEVHUB-01](./agile/user-stories/archives/US-DEVHUB-01.md)** — task เพิ่มขนาดฟอนต์หน้าสรุปผล (result modal) ใน Dev Game Hub; ระบุชัดว่าเป็น modal **dev-only** (`/dev/games`) ไม่ใช่หน้าสรุปจริงของผู้เล่น (`RewardScreen.jsx` — นอกขอบเขต)
- **[CODE] เพิ่มฟอนต์ result modal** (`src/app/dev/games/DevGameHubClient.tsx`): caption 14→24px, "ได้ N ดาว" 24→**34px**, ดาว 28→**44**, หมายเหตุ 12→22px, ปุ่ม default→**26px** + สูงขึ้น (py-3.5); คง logic/layout เดิม; ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — ปรับฟอนต์ปุ่มต่อไป / คำอธิบาย)
- **[CODE] G1 ปรับฟอนต์** (`G1FactCheck.jsx`): ปุ่ม "ต่อไป" 24→**26px** (+10%); เนื้อความคำอธิบาย 26→**23px** (−10%) (หัวข้อคำอธิบายคง 29px)

## 2026-07-30 (CODE — border radius ปุ่มชิดล่าง)
- **[CODE] ปุ่ม G1 ชิดล่าง → radius `25px 25px 0 0`** (`G1FactCheck.jsx`): กลุ่มปุ่มตอบ (จริง/ปลอม/ไม่แน่ใจ) + ปุ่ม "ต่อไป" ใช้ `rounded-t-[25px] rounded-b-none` (มนบน ล่างตรง เพราะชิดขอบล่างจอ) — utility ชนะ `.btn` ที่อยู่ใน `@layer components`

## 2026-07-30 (CODE — custom scroll bar แสดงตลอดเวลา)
- **[CODE] `CustomScrollArea.jsx` (ใหม่) + ใช้ในแผงคำอธิบาย G1** (`src/components/CustomScrollArea.jsx`, `G1FactCheck.jsx`, `globals.css`): มือถือ (iOS Safari/LINE in-app) ซ่อน native scrollbar แบบ auto-hide + CSS `::-webkit-scrollbar` บังคับให้แสดงตลอดไม่ได้ → ทำ scroll bar เอง: ซ่อน native ด้วย `.no-native-scrollbar` แล้ววาด track+thumb ที่อัปเดตตาม `scrollTop`/`scrollHeight` (onScroll) + `ResizeObserver` (รองรับผู้ใช้ปรับขนาดฟอนต์); thumb ใช้สี `--primary`; **reuse กับ G3/G6 ได้**; ✅ tsc + lint สะอาด

## 2026-07-30 (CODE — implement ปุ่มตอบ 1 แถว G1/G3/G6)
- **[CODE] แก้ปุ่มตอบเป็น 1 แถวตามสเปกที่เคาะ** (`G1FactCheck.jsx`, `G3AIOrNot.jsx`, `G6LineSimulation.jsx`) — โค้ดเสร็จ รอ QA playtest คลิกจริง:
  - เดิม 3 ปุ่มเรียงลง (`flex-col`, ~224px) → **1 แถว 3 ปุ่มเท่ากัน** (`flex` + `divide-x-2`), ปุ่มสูง `min-h-[100px]`, ไอคอนบน + คำล่าง (`flex-col items-center`), ติดกันมีเส้น border คั่น, ครอบด้วย `rounded-[var(--radius-lg)] border-2`
  - ไอคอน lucide (SVG): G1 = `ThumbsUp`/`ThumbsDown`/`CircleHelp`; G3 = `Bot`/`Camera`/`CircleHelp`; G6 = `Send`/`Ban`/`EyeOff` (แทน `ThumbsUp`/`ThumbsDown` เดิมที่สื่อผิดว่า "ยอมรับ" เป็นตัวเลือกดี)
  - label สั้นลง: G1 "จริง"/"ปลอม/มั่ว"/"ไม่แน่ใจ"; G3 คงคำเดิม 2 ปุ่ม + "ไม่แน่ใจ"; G6 ใช้คำกริยาหลัก (`RESPONSE_MAIN`) + ส่วนวงเล็บเป็น sub-label เล็ก
  - **G6 ทุกปุ่มสีเดียวกัน (teal) ไม่ใส่สีถูก/ผิด** — กันบอกใบ้คำตอบ; คงกติกาปุ่ม disabled จนอ่านฟองครบ
  - คง logic เกม/scoring/event เดิมทั้งหมด (แก้เฉพาะ presentation ของปุ่ม); ลบ `Eye` import ที่ไม่ได้ใช้ใน G3
- **[CODE] G1 จัด layout ใหม่ตาม feedback** (`G1FactCheck.jsx`): ข่าวสาร center กลางจอ (middle flex-1 `justify-center`), ปุ่มตอบชิดล่าง (bottom zone), **ปุ่ม "ข้อถัดไป" โผล่เฉพาะหลังตอบ** (เดิม disabled ตลอด → render เมื่อ `isAnswered`), ฟอนต์ข่าว +20% (intro 18→22px, claim 22→26px); แก้ escaped quote → **G1 lint สะอาด**
- **[CODE] G1 หน้าเฉลย (Answer Reveal) ตามภาพร่างผู้ใช้** (`G1FactCheck.jsx`): แถบผล ("ถูกต้อง เก่งมาก"/"รอบคอบมาก"/"ยังไม่ถูก มาดูเฉลยกัน") ย้ายไปเป็น**หัวติดกล่องข่าว** (สีตามผล success/primary/error, ใช้ token ธีม ไม่ใช้สี draft); แผงคำอธิบาย+จุดสังเกต **ยืดเต็มพื้นที่ที่เหลือ + scroll ในตัว** (`flex-1 overflow-y-auto`); ปุ่ม "ต่อไป" **ใหญ่เท่าปุ่มตอบ** (`min-h-[100px]`, teal primary); ปรับฟอนต์: เนื้อความคำอธิบาย 20→**26px** (เท่าข่าว), หัวข้อทั้งสองกล่อง 22/20→**29px** (หนา + ใหญ่กว่าเนื้อความ 10%); แผงคำอธิบาย**ยืดชิดขอบล่างจอ** (relative + `absolute inset-0`) โดยปุ่ม "ต่อไป" **ลอยซ้อนทับขอบล่างแผง** (`absolute bottom-0`) + text เว้น `pb-[120px]` ให้อยู่เหนือปุ่ม; ✅ tsc + lint สะอาด
  - ✅ `tsc --noEmit` ผ่าน + vitest unit 7/7 ผ่าน | pre-existing lint (G1 unescaped `"` บรรทัด 152, G3 `<img>`) ไม่เกี่ยวกับงานนี้ (อยู่ใน backlog 79 errors) | ⏳ ยังไม่ได้ playtest คลิกจริง + audit zero-scroll บน A10s

## 2026-07-30 (เคาะสเปกปุ่มตอบ G1/G3/G6 — เอกสารก่อนแก้โค้ด)
- **[DECISION] ปุ่มตอบเปลี่ยนจาก 3 แถวเรียงลง → 1 แถวแนวนอน** (จากภาพจริงที่ปุ่มกินเกือบครึ่งจอ) บันทึกใน [US-GAME-01-R1](./agile/user-stories/archives/US-GAME-01-R1.md) / [US-GAME-03-R1](./agile/user-stories/archives/US-GAME-03-R1.md) / [US-GAME-06-R1](./agile/user-stories/archives/US-GAME-06-R1.md) — **ยังไม่แตะโค้ดตามที่ผู้ใช้สั่ง**:
  - 1 แถว 3 ปุ่มเท่ากัน, **ปุ่มสูงขึ้น**, **ติดกันไม่เว้นช่องไฟแต่มีเส้น border คั่นชัด**, ไอคอนบน+คำสั้นล่าง
  - ใช้ไอคอน SVG จาก `lucide-react` (ติดตั้งแล้ว `^0.475.0` — ไม่ต้องเพิ่ม dep; Google Material Symbols เป็นทางเลือก)
  - **ไอคอนต่างกันตามความหมายของแต่ละเกม** (ไม่ก๊อป 👍/👎 ข้ามเกม): G1 จริง/ปลอม/ไม่แน่ใจ = 👍`ThumbsUp`/👎`ThumbsDown`/❓`CircleHelp`; G3 AI/ภาพจริง/ไม่แน่ใจ = 🤖`Bot`/📸`Camera`/❓`CircleHelp`; G6 ยอมรับ/ปฏิเสธ/นิ่งเฉย = `Send`/`Ban`/`EyeOff` (เสนอ รอยืนยัน)
  - **G6 พิเศษ:** label มาจาก data รายสถานการณ์ + "ยอมรับ" เป็น action เสี่ยง → **ห้ามใส่สีถูก/ผิดที่ปุ่ม** (จะบอกใบ้คำตอบ) ใช้สีกลางทุกปุ่ม, ห้ามใช้ 👍 กับ "ยอมรับ"
  - ⚠️ ต้องยืนยันกับทีมวิชาการ: การตัดคำ "น่าจะ" (G1) และไอคอน G6
  - G13-R1 ระบุว่าสเปกนี้ **ไม่เกี่ยว** (ไม่มีปุ่มตัวเลือก — input ลากโคน)

## 2026-07-30 (Doc sync + task รื้อ UI 4 มินิเกม Flow)
- **[NEW] เพิ่ม task รื้อ UI/layout 4 มินิเกม (แยกรายเกม) ตาม GDD** — เป็น breakdown ของ [US-UX-05](./agile/user-stories/archives/US-UX-05.md) ใน Sprint 08, ผูกกับ Flow ใหม่ ([US-FLOW-01](./agile/user-stories/archives/US-FLOW-01.md)):
  - [US-GAME-01-R1](./agile/user-stories/archives/US-GAME-01-R1.md) G1 (GDD: mechanics §G1), [US-GAME-03-R1](./agile/user-stories/archives/US-GAME-03-R1.md) G3 (+ ai_disclosure), [US-GAME-06-R1](./agile/user-stories/archives/US-GAME-06-R1.md) G6 (LINE fidelity v2.0), [US-GAME-13-R1](./agile/user-stories/archives/US-GAME-13-R1.md) G13 (เกมปิดท้าย Flow)
  - ขอบเขต: UI ใหม่ + layout single-screen (zero-scroll) + logic บางจุดตาม GDD — **ยืนยันจากโค้ดว่ากลไกหลักตาม GDD แล้ว** (G6 มี reply-choice v2.0, G1 มี "ไม่แน่ใจ", G3 มี swipe/กรอบ/ai_disclosure) จึงเน้น UI/layout ไม่ใช่รื้อกลไก; รายการ logic fix เจาะจงให้ groom กับทีมตอนเริ่มงาน
  - G1/G3/G6 ยังเป็น legacy `.jsx` → แนะนำย้าย `.tsx` ระหว่างรื้อ; ลงทะเบียนใน Sprint 08 committed table (กลุ่มย่อยใต้ US-UX-05)

## 2026-07-30 (Doc sync — สถานะเอกสารตรงกับโค้ดที่ commit จริงบน `development`)
- **[SYNC] แก้ status drift ของ Sprint 08** (`01-product-backlog.md`, `sprint-08.md`) — ไฟล์ US แต่ละตัวอัปแล้วแต่ตารางรวมยังค้าง "🏗 Planned/[ ]":
  - US-DOC-01 → 🟢 Done (`9900ddd`), US-DEBT-01 → 🟢 Done ส่วนใหญ่ (`f401d0b`), US-FLOW-01 → 🔨 รอ QA (`863895c`), US-SEC-01 → 🔥 In Progress (`d5c2e9b`, รอ rotate จริง)
  - `sprint-08.md`: แก้ header timeline (วางไว้ พ.ย. แต่ทีมเริ่มลงมือจริง 27 ก.ค.) + ลบ risk "G13 ยังเป็นเอกสารอย่างเดียว" ที่ล้าสมัย (โค้ด G13 มีแล้ว)
- **[FIX] `docs/index.md`** — Current Sprint `Sprint 03 polishing` → `Sprint 08` (active), Last Updated → 2026-07-30, แก้ count Backlog (Should 5→7, Nice 3→4), G8/G11/G13 ในรายการ GDD จาก 🟡 ข้อเสนอ → 🔨/🟢 Prototype
- **[NEW] เพิ่ม user story ที่ขาด** — G8/G11/G13 มี component + data + ลงทะเบียน Dev Game Hub แล้วแต่ไม่มีใน backlog:
  - เพิ่มแถว US-GAME-08 (Should, 🟢 playtest แล้ว), US-GAME-11 (Should, 🔨), US-GAME-13 (Nice, 🔨 — terminal ของ US-FLOW-01) ใน Product Backlog
  - สร้างไฟล์ [US-GAME-11.md](./agile/user-stories/archives/US-GAME-11.md) + [US-GAME-13.md](./agile/user-stories/archives/US-GAME-13.md) (US-GAME-08.md มีอยู่แล้ว)
- ⚠️ **ยังไม่ได้ทำ (นอกขอบเขต doc-sync):** prototype G12 (Chuzzle) + US-GAME-11/12 ที่ทำเซสชันก่อนยังค้างบน branch `game-design` (`364e270`, `06c3378`) ยังไม่ merge เข้า `development` — `design-g12.md` โผล่ใน index แต่ไม่มีโค้ดบน branch นี้ (รอทีมตัดสินใจ merge); การ์ด G11 ใน Dev Game Hub ยังไม่ผูก `designDoc`; design-g11/g13 ยังเป็น 🏗️ Draft

## 2026-07-30 (CODE — G3 เอาวงกลมจุดสังเกตออก + หน้าเฉลยแบบ G1)
- **[CODE] G3 ลบระบบวงกลมแดง (hotspot) + หน้าเฉลยแบบ G1** (`G3AIOrNot.jsx`, [US-GAME-03-R1](./agile/user-stories/archives/US-GAME-03-R1.md)):
  - **ลบ hotspot circles + tooltip + `@keyframes pulse`** ออกจากภาพ (ผู้สูงอายุไม่เข้าใจวงกลม + รกจอ) — เหลือเฉลยแค่ผล (จริง/ปลอม) + คำอธิบายข้อความ
  - หน้าเฉลยใช้โครงแบบ G1: การ์ดภาพ + **แถบผลเป็นหัวการ์ด** (สีตามผล) + **แผงคำอธิบาย `CustomScrollArea` (scroll bar เสมอ) ยืดชิดล่าง + ปุ่ม "ต่อไป" ลอยทับ** (radius 25px top); ซ่อนหัวข้อ claim ในหน้าเฉลยเพื่อลดความรก; คงป้าย `ai_disclosure` + ปุ่มซูม
  - ⚠️ **diverge จาก GDD §G3** (ที่กำหนด bounding-box จุดสังเกต) — flag ทีมวิชาการ; data `hotspots` ใน QUESTIONS ปล่อยไว้ไม่ใช้ (ตัดทีหลังได้)
  - ✅ tsc + lint สะอาด (เหลือ `<img>` warning เดิม)
- **[CODE] G3 ขยายฟอนต์หัวข้อคำถามให้เท่า G1** (`G3AIOrNot.jsx`): "หัวข้อวิเคราะห์:" 16→**29px หนา** (เท่าหัวข้อข่าว G1), ตัวโจทย์ 20→**26px** (เท่าเนื้อข่าว G1)

## 2026-07-27 (US-FLOW-01 — รื้อ Flow เรียนต่อเนื่อง)
- **[CODE] US-FLOW-01 — Flow ใหม่ "เกมนำ → คลิป" ปิดท้าย G13** (โค้ดเสร็จ รอ QA playtest):
  - `src/lib/flow.ts` (ใหม่): `FLOW_SEQUENCE=[topic-1,topic-3,topic-6]` + helpers; ข้าม G2/G5 ใน Flow (ยังเล่นได้ใน Manual)
  - `lessons/page.tsx`: Flow entry เข้า `/game` ก่อน + resume ตามลำดับ flow
  - `lessons/[id]/game/page.tsx`: จบเกม+flow → คลิป; เพิ่ม G13 (`flow-g13`) เป็น terminal → posttest
  - `lessons/[id]/video/page.tsx`: คลิปจบ+flow → เกมถัดไป/G13 + ป้ายปุ่มตามโหมด
  - ✅ tsc ผ่าน + ไม่มี rules-of-hooks violation | Manual mode ไม่แตะ
  - ⚠️ คลิป topic-6 ยัง placeholder; summary flow-branch กลายเป็น dead path (เก็บไว้)

## 2026-07-27 (เริ่มลงมือ Sprint 08 — งาน unblocked)
- **[DONE] US-DOC-01 — แก้เอกสารให้ตรงโค้ดจริง** (`AGENT.md`, `docs/software/02-architecture.md`):
  - `AGENT.md`: Tech Stack เป็น Next.js 16 App Router + TS + `pg` Pool + eslint + Vitest/Playwright (ไม่ใช่ Vite/Express/oxlint/"ไม่มี TS-test"); ลบอ้างอิง `src/App.jsx`/`src/App.css`/`src/index.css` → ชี้ App Router + `AppLayout.tsx` + `src/app/globals.css`; ระบุว่าใช้ `pg` ตรง ไม่มี Supabase Auth/RLS/Realtime และ `src/lib/supabase.ts` เป็น dead code
  - `02-architecture.md`: เพิ่ม callout สถานะจริง + แก้ §2.3 (Auth/Storage/Realtime = ยังไม่ implement)
  - `CLAUDE.md` ไม่ต้องแก้ (defer ไป AGENT.md อยู่แล้ว)
- **[SECURITY] US-SEC-01 (hotfix บางส่วน)** (`.env.example`, `.gitignore`):
  - ล้าง secret จริงออกจาก `.env.example` → เป็น placeholder ทั้งหมด; แก้ `.gitignore` ให้ `!.env.example` มีผล (เดิมโดน `.env*` ท้ายไฟล์ override)
  - ⚠️ **ยังต้อง rotate รหัส Supabase จริงใน dashboard** — รหัสเดิมอยู่ใน git history แล้ว การล้างไฟล์ไม่พอ
- **[DONE] US-DEBT-01 — เก็บกวาด dead code / repo hygiene**:
  - ลบ service `.js` ซ้ำ 3 ไฟล์ (dead — TS เลือก `.ts`), ไฟล์ขยะ `extracted_g9.{json,md,tsx}` + `docs/index_fixed{,2}.md`, `src/assets/{react,vite}.svg`, `.oxlintrc.json`; เลิก track `tsconfig.tsbuildinfo`
  - `next.config.ts`: เลิก hardcode IP → อ่าน `NEXT_ALLOWED_DEV_ORIGINS`; `src/lib/db.ts`: fail fast (`throw`) เมื่อไม่มี `DATABASE_URL`
  - **แก้ AC:** `vite` + `@vitejs/plugin-react` ไม่ลบ เพราะ `vitest.config.ts` ใช้จริง
  - ✅ tsc ผ่าน + vitest unit 7/7 ผ่าน | 🆕 finding: `npm run lint` มี 79 errors เดิม (out of scope, ตั้ง task แยก)
- **[NEW] เปิด Sprint 08 — รื้อ Flow เรียนต่อเนื่อง + Responsive/UX + Hardening & Cleanup** (`docs/agile/sprint-backlog/sprint-08.md`, `02-sprint-planning.md`, `01-product-backlog.md`, `docs/index.md`):
  - **จากคำสั่งทีม (2 งาน):**
    - **US-FLOW-01** — รื้อโหมด Flow เรียนต่อเนื่องอัตโนมัติให้เป็น "เกมนำ → คลิปสั้น": `G1 → คลิป → G3 → คลิป → G6 → คลิป → [คลิปจบ] → G13` (มินิเกมสนุกปิดท้าย ไม่เน้นเรียนรู้) — **แทน Flow เดิม (video→game รายบท)** ทั้งหมด
    - **US-UX-05** — ทำเกมทุกตัว (G1–G13) ให้ responsive single-screen + นำ design token/guideline จากทีม UX/UI มาใช้จริง
  - **จากรีวิวโค้ด+เอกสาร (ปัญหาที่พบ):**
    - **US-SEC-01** 🔥 — secret จริงหลุดใน `.env.example` (DATABASE_URL + Supabase key), API ทุก route ไม่มี auth (รวม `GET /api/action-logs` ที่เปิด analytics สาธารณะ), quiz เชื่อ `is_correct`/`score` จาก client + `quiz-questions` ส่งเฉลยให้ client, Zod schema มีแต่ไม่ถูกใช้, error leak `error.message` — **ส่วน rotate secret + ปิด analytics เป็น Hotfix ทำก่อนเชียงใหม่ 6 ส.ค.**
    - **US-DOC-01** — `AGENT.md`/`CLAUDE.md` ยังระบุ Vite+Express+Postgres+ไม่มี TS/test+oxlint+`src/App.jsx` ทั้งที่โค้ดจริงเป็น Next.js 16 App Router+TS+Vitest/Playwright+eslint+`pg` (commit `24a5862` migrate แต่ลืมอัปเดต) + architecture doc อ้าง Supabase Auth/RLS/Realtime ที่ไม่มีจริง
    - **US-DEBT-01** — service `.js` ซ้ำกับ `.ts` (dead code), ไฟล์ขยะ `extracted_g9.*` / `docs/index_fixed*.md`, vite deps ค้างใน `package.json`, `.gitignore` `!.env.example` ถูก override, hardcoded dev IP ใน `next.config.ts`
  - เพิ่ม 5 user stories: `US-FLOW-01`, `US-UX-05`, `US-SEC-01`, `US-DOC-01`, `US-DEBT-01`
  - Sprint 08 วาง timeline 2026-11-17 → 2026-12-12 (หลัง Sprint 07) — ไม่กระทบ roadmap เดิม; Current Sprint ยังเป็น Sprint 03

## 2026-07-26
- **[REPORT] จัดทำและตรวจสอบ Weekly Progress Report สัปดาห์ที่ 30 (20-26 กรกฎาคม 2026)** (`docs/agile/reports/weekly/weekly-2026-W30.md`, `docs/agile/user-stories/US-GAME-13.md`, `docs/agile/01-product-backlog.md`, `docs/index.md`):
  - ตรวจสอบประวัติ Git Log และซอร์สโค้ดในรอบสัปดาห์ (Next.js Monorepo, Portainer Env Deployment, G12 Chuzzle Refinements, G13 Scoop Stacker Prototype, Epic E-WORLD / Sprint 07 Planning)
  - สร้าง User Story [US-GAME-13](./agile/user-stories/archives/US-GAME-13.md) (G13 Scoop Stacker) เพื่อลงทะเบียนใน Product Backlog
  - รวบรวมสรุปความคืบหน้า รายงานระบบที่ยังขาด (Missing Systems) และแผนงานสัปดาห์ถัดไปลงใน `docs/agile/reports/weekly/weekly-2026-W30.md`

## 2026-07-24
- **[FIX] Dev Game Hub เปิด/ปิดจาก Portainer env ได้โดยไม่ต้อง rebuild image** (`src/app/dev/games/page.tsx`, `src/lib/devHub.ts`, compose, `.env.example`):
  - สาเหตุเดิม: Client Component อ่าน `NEXT_PUBLIC_ENABLE_DEV_HUB` ซึ่ง Next.js ฝังค่าตอน `npm run build` — ใส่ใน Docker/Portainer ตอนรันจึงไม่มีผล
  - ย้าย gate ไป Server Component (`force-dynamic`) อ่าน `ENABLE_DEV_HUB` หรือ `NEXT_PUBLIC_ENABLE_DEV_HUB` ตอน request
  - UI ย้ายไป `DevGameHubClient.tsx`; อัปเดต README / application-flow / Portainer guide / US-03-R4

## 2026-07-22
- **[FIX] G12 — เรียงครบ 3 แล้วบางรอบไม่ติด/ไม่ขึ้นขอบขาว (จริงๆ รอบนั้นต้องการ 4)** (`src/data/g12-chuzzle-items.json`, `src/components/G12ChuzzleStop.tsx`, `docs/gdd/design-g12.md`):
  - **อาการ:** ผู้เล่นเรียงก้อนสีเดียวกัน 3 ก้อนแล้ว แต่ "บางครั้ง" ไม่ขึ้น highlight/ไม่เคลียร์
  - **ต้นเหตุ:** 2 ใน 8 รอบตั้ง `min_group_size = 4` (g12-c-005, g12-c-007) — รอบนั้นต้องเรียง **4** ก้อน 3 จึงไม่ติด · ซ้ำร้าย `seedBoard(size, minSize)` เลี่ยงเฉพาะกลุ่ม ≥ minSize จึง**ปล่อยให้มีกลุ่ม 3 ก้อนติดกันค้างบนกระดานตั้งแต่แรกในรอบที่ต้องการ 4** → ดูเหมือน "เรียงครบแล้ว" แต่ไม่นับ (ตรงกับสกรีนช็อตที่มี 3-in-a-row หลายแถวแต่ไม่ไฮไลต์) — logic (`findColorClusters`/`previewShiftSimple`) ถูกต้องอยู่แล้ว
  - **แก้:** ตั้ง `min_group_size = 3` **ทุกรอบ** (เดิม 2 รอบเป็น 4) เพื่อความสม่ำเสมอ/ชัดเจนกับผู้สูงอายุ และทำให้ seed ไม่ทิ้งกลุ่ม 3 ค้าง (seed เลี่ยงกลุ่ม ≥3 หมด) — engine ยังรองรับ N ถ้าจะเพิ่มความยากภายหลัง
  - เพิ่มความชัดของ hint กติการอบ: "ลากให้ก้อน**สีเดียวกันเรียงติดกัน 3 ก้อน**" ตัวหนา 18px (เดิม 16px จางๆ)
  - ✅ `tsc`/`eslint` ผ่าน, unit test match-ring 5/5 ผ่าน
- **[FIX] G12 — นิ้วมือไม่เลื่อนเองถ้าไม่แตะจอ (finger frozen จน pointer event มา re-render)** (`src/components/G12ChuzzleStop.tsx`):
  - **อาการ:** 👆 ขยับเฉพาะตอนผู้เล่นลาก/คลิก ไม่ไหลตาม delta-time เอง — soft timer จริงจึงไม่เดิน
  - **ต้นเหตุ:** การขับเคลื่อนนิ้วผูกกับ `startFinger`/`stopFinger` ที่จัดการ `requestAnimationFrame` เองด้วยมือ แล้วสตาร์ตผ่านห่วงโซ่เปราะ (mount effect → rAF wrapper → `startFinger`; ต่อรอบผ่าน `beginRound`) — ภายใต้ **React StrictMode** (`reactStrictMode: true`) รอบ mount→cleanup→mount ทำให้ cleanup เรียก `stopFinger()` ยกเลิก rAF ทิ้ง ลูปนิ้วเลยตายค้าง จนกว่าจะมี re-render จาก pointer event
  - **แก้:** เขียนใหม่ให้ขับเคลื่อนนิ้วด้วย **rAF `useEffect` ตัวเดียวที่ self-contained keyed ด้วย `[phase, roundIndex]`** — เริ่มลูปใหม่ต่อรอบ, cleanup `cancelAnimationFrame` เมื่อออกจาก "play" (ตามแพทเทิร์นมาตรฐานที่ทน StrictMode) — ตัด `startFinger`/`stopFinger`/`fingerRafRef`/`fingerStartRef` ทิ้ง, ใช้ `finishRoundRef` กัน stale closure
  - ✅ **verify ด้วย Playwright headless:** เปิด G12 แล้ว**ไม่แตะอะไรเลย** ตำแหน่งนิ้ว left = 16→30→47→62px ใน ~3s (เลื่อนเอง 46px) ไม่มี console error · `tsc`/`eslint` ผ่าน
- **[UPDATE] G12 — ตัด flow แบบบทเรียน: auto-advance ไม่มีปุ่ม "ถัดไป" + เพิ่มรอบ 8 → 10** (`src/components/G12ChuzzleStop.tsx`, `docs/gdd/design-g12.md`, `docs/agile/user-stories/US-GAME-12.md`):
  - **เอาปุ่ม "ลิงก์ถัดไป →" ออก** — จบรอบแล้วเกมเดินต่อเองอัตโนมัติ ไม่ต้องกดอะไร (destroy ~0.95s / miss ~1.6s ผ่าน `setTimeout` + auto-advance effect)
  - **แทนแผงเฉลย lesson-style (red_flags/explain/hotline + ปุ่ม) ด้วยแฟลชสั้นกลางจอ** (`pointer-events-none` overlay): ทัน = "ทำลายลิงก์จี้ทันแล้ว!", ไม่ทัน = **"คุณกดลิงก์อันตรายไปแล้ว"** (+ บรรทัดโดเมนหลัก · รัฐไทย = .go.th) — ไม่หักคะแนน ไม่มีจอแพ้
  - ทันแล้ว**สุ่มลิงก์ใหม่ต่อทันที** จนครบ **10 รอบ** (`SESSION_ROUNDS` 8 → 10); คลังลิงก์มี 8 ชิ้น จึงวนสับไพ่ซ้ำ (`while (out.length < SESSION_ROUNDS) out.push(...shuffle(POOL))`) ให้ครบ 10
  - อัปเดต design-g12.md (§2 loop mermaid + สรุปลูป, §3.1 ตารางผลรอบ, §4 layout ASCII, §4.3 แฟลชแทนแผง, §4.5 animation) และ US-GAME-12 (scope/AC/tasks) ให้ตรงพฤติกรรมใหม่
  - field `red_flags`/`explain`/`hotline` ใน `g12-chuzzle-items.json` ยังเก็บไว้ (ไม่ลบ) เผื่อใช้ในหน้าสรุปหรืออนาคต
  - ✅ `tsc`/`eslint` ผ่าน, `/dev/games` 200 · ⚠️ ยังรอ playtest คลิกจริงยืนยันจังหวะแฟลช/auto-advance บนเบราว์เซอร์

## 2026-07-21
- **[SYNC] ปิด gap เอกสารที่ค้างหลังทำ prototype G7–G12 (docs ≠ โค้ด/ backlog)** (`AGENT.md`, `docs/agile/01-product-backlog.md`, `docs/agile/user-stories/US-GAME-11.md`, `US-GAME-12.md`, `docs/index.md`, ลบ `docs/index_fixed.md`/`index_fixed2.md`):
  - **AGENT.md ตรงสแตกจริง:** แก้ Tech Stack `Vite + Express + oxlint + ไม่มี TS/test` → **Next.js 16 (App Router) + React 19 + TypeScript + Supabase/pg + Tailwind + Vitest/Playwright** (`npm test` มีจริง) · ระบุชัดว่าเป็น **hybrid mid-migration** (มีทั้ง `.js` เก่าและ `.ts` ที่ใช้จริง) · แก้ Sequence Engine `src/App.jsx` → Next.js App Router (`src/app/`) · แก้ theme token `src/index.css` → `src/app/globals.css` · เพิ่มรายชื่อเกม prototype G4/G7–G12 + Dev Hub
  - **สร้าง User Story ที่ขาด:** [US-GAME-11](./agile/user-stories/archives/US-GAME-11.md) (หยุดนิ้ว! คิดก่อนกด) + [US-GAME-12](./agile/user-stories/archives/US-GAME-12.md) (match-ring/อย่ากดลิงก์จี้) — ก่อนหน้านี้มี prototype โค้ดแต่ไม่มี backlog entry เลย · ลงทะเบียน G8/G11/G12 ใน [Product Backlog](./agile/01-product-backlog.md) (Should Have) พร้อมสถานะจริง
  - **index.md:** เพิ่มลิงก์ G4/G7 ที่หายไปในรายการ Detailed Game Design · แก้สถานะ G8 จาก "🟡 รอทีมจัด Sprint" → "🟢 Prototype (playtest ครบ 5 ด่าน)"
  - **ลบไฟล์ขยะ** `docs/index_fixed.md`, `docs/index_fixed2.md` (สำเนา index ที่ encoding พัง)
  - ⚠️ **ยังค้าง (นอกขอบรอบนี้):** Sprint 05/06 ยังวาง G5/G7/G4 เป็นงาน dev ทั้งที่เป็น QA/prototype แล้ว · deploy-camt wiki (Docker/Portainer) ยังไม่ทบทวนเทียบ Vercel · design-g11.md ยัง 🏗️ Draft ควรอัปเป็น prototype
- **[NEW] พัฒนา Prototype เกม G12 — อย่ากดลิงก์จี้ ถ้าไม่รีบหยุดกด** (`src/components/G12ChuzzleStop.tsx`, `src/lib/match-ring/`, `src/data/g12-chuzzle-items.json`, `src/app/dev/games/page.tsx`):
  - ชั้น logic clean-room ตาม §13: `RingGrid`, `shiftRow`/`shiftColumn`, `findColorClusters`, `seedBoard`, `resolveAfterCommit` — ห้าม copy จาก classic-chuzzle
  - UI: คอมเมนต์ย่อ + นิ้วเลื่อนซ้าย→ขวา + ปุ่มลิงก์ไฮไลต์ตาม progress + แผงเฉลย inline + กระดาน 5×5 ลากแถว/คอลัมน์ · เซสชัน 8 รอบ · ไม่หักคะแนนเมื่อไม่ทัน
  - unit test `src/tests/unit/match-ring.test.ts` ผ่าน · eslint/tsc (ไฟล์ G12) ผ่าน · สถานะเอกสาร → 🔨 Prototype · **ยังไม่ผูก** `/lessons/...`
- **[UPDATE] G12 v2.3 — เพิ่ม §13 Match-Ring Logic Spec (clean-room) สำหรับ implement** (`docs/gdd/design-g12.md`):
  - บันทึกระบบ logic ทั้งกระดาน: `RingGrid`, `shiftRow`/`shiftColumn`, `findColorClusters`, axis-drag state machine, seed board, cascade, race กับนิ้ว, โครงไฟล์ `src/lib/match-ring/`
  - กติกาห้าม copy โค้ด/ชื่อจาก repo อ้างอิง (ไม่มี LICENSE) — agent รอบถัดไปให้อ่าน §13 เป็นสัญญา implement
  - ย่อ §3 เป็นสรุปผู้เล่น แล้วชี้ไป §13; อัปเดต §11 ชื่อโมดูลให้สอดคล้อง
- **[UPDATE] G12 v2.2 — นิ้วเลื่อนซ้าย→ขวา + ปุ่มลิงก์ค่อยๆ ไฮไลต์/stroke จนกด** (`docs/gdd/design-g12.md`, `docs/gdd/01-mechanics.md`):
  - ต่างจาก G11 (นิ้วล่าง→บนจากขอบจอ) — G12 นิ้วอยู่ในแถวคอมเมนต์ย่อ เลื่อนแนวนอนเข้าหาปุ่ม "กดเปิดลิงก์"
  - progress ของนิ้วผูกกับความหนา stroke / ความสว่างขอบปุ่ม (0%→100%) จนถึงจังหวะกด · เปลี่ยนชื่อฟิลด์เป็น `finger_slide_ms`
- **[UPDATE] G12 v2.1 — เอานิ้วกลับมาเป็นตัวดึงสายตา + soft timer** (`docs/gdd/design-g12.md`, `docs/gdd/01-mechanics.md`, `docs/index.md`):
  - เหตุผล: ถ้าไม่มีสิ่งเคลื่อนไหว ผู้เล่นมักโฟกัสแต่ Chuzzle แล้วมองข้าม URL — นิ้วที่เลื่อนไปกดปุ่มสร้างความสนใจและผูกกับ "หยุดก่อนกด"
  - คงคอมเมนต์ย่อ + เรียงครบ = ทำลายลิงก์จี้ + แผงเฉลย inline · นิ้ว**ไม่ใช่ touch target** (ต่างจาก G11 — หยุดได้ด้วย Chuzzle เท่านั้น) · ไม่ทัน = ไม่หักคะแนน
- **[UPDATE] G12 v2.0 — เลิกใช้นิ้ว · เรียง Chuzzle = ทำลายลิงก์จี้ · คอมเมนต์ย่อแนว G9** (`docs/gdd/design-g12.md`, `docs/gdd/01-mechanics.md`, `docs/index.md`):
  - ตัดกลไกนิ้วมือทั้งหมด (โฟกัสเดียว: เรียงครบ → ทำลายการ์ดโดเมนลิงก์จี้ → แผงจุดสังเกต inline ใต้คอมเมนต์)
  - UI คอมเมนต์เป็นเวอร์ชันย่อของ G9 (ตัดโพสต์ต้นเรื่อง / engagement / ปุ่มตัดสิน) งบความสูง ≤ ~28% จอ ให้กระดานเป็นพื้นที่หลัก
  - ไม่แข่งเวลาต่อรอบ ไม่หักคะแนน จบด้วยจำนวนรอบหรือนาฬิกาเซสชันนุ่ม
- **[NEW] เพิ่มเอกสารออกแบบ G13 — ต่อไอติมรู้ทันสื่อ (Stack Smart Scoops)** (`docs/gdd/design-g13.md`, `docs/index.md`):
  - เกมแอคชั่น Catch & Stack อิงจาก [Scoops (NimbleBit)](https://www.onsecondscoop.com/2009/07/free-iphone-ipod-touch-game-for.html) + [Ice Cream Disaster](https://play.google.com/store/apps/details?id=com.capy.icecream) + ตัวอย่างวิดีโอ [m2-res_1080p.mp4](./gdd/image/m2-res_1080p.mp4)
  - กลไก: ลากโคนไอติมซ้าย-ขวารับสกู๊ป "ดี" (ข้อมูลถูกต้อง/พฤติกรรมดี เช่น "เช็กก่อนแชร์", ".go.th") หลบสกู๊ป "ร้าย" (ข้อมูลหลอก เช่น "กดรับเงินด่วน!", "bit.ly/xxx") — ซ้อนหอไอติมให้สูง + ระบบ wobble ตามความสูง
  - ไม่มี Game Over, ไม่หักดาวเมื่อเผลอรับสกู๊ปร้าย, จบเสมอ = ผ่านเสมอ — ตาม policy โครงการ
  - Component เสนอ: `G13ScoopStacker.tsx`, ข้อมูลสกู๊ป: `src/data/g13-scoop-items.json` (16 สกู๊ป + 2 พิเศษ)
  - จัดเป็น Format 3 (Motivation & Empowerment Action Game) ความสำคัญ Nice to Have, ยังไม่ผูก Topic/Sprint
  - ⚠️ **เอกสารอย่างเดียว ยังไม่แตะโค้ด** — รอทีมตอบ Open Questions 7 ข้อ + กำหนด Sprint
- **[UPDATE] G12 — แผงเฉลย / จุดสังเกต URL เป็น UI แบบ inline ใต้คอมเมนต์ ไม่ใช้ popup** (`docs/gdd/design-g12.md`):
  - ห้าม modal / overlay / slide-up ทับจอ — เฉลย, ส่องลิงก์, และสโลแกนแสดงในแผงติดใต้กล่องคอมเมนต์ คอมเมนต์กับกระดานยังมองเห็นได้
  - เพิ่ม §4.2 Inline Feedback Panel + ปรับ layout ASCII / scoring / art direction ให้สอดคล้อง
- **[NEW] เพิ่ม G12 — อย่ากดลิงก์จี้ ถ้าไม่รีบหยุดกด (Don't Click the Phish)** (`docs/gdd/design-g12.md`, `docs/gdd/01-mechanics.md`, `docs/index.md`):
  - เกม**ใหม่แยกจาก G11** — เรียนกลไกจาก [classic-chuzzle](https://github.com/TradeIdeasPhilip/classic-chuzzle): ลากหมุนแถว/คอลัมน์ จนกลุ่มสีเดียวกันที่ต่อกัน ≥ 3 (หรือ ≥ 4) แล้วเคลียร์ — ตัดบอมบ์/animation หนักเพื่อผู้สูงอายุ
  - ผสาน [G9](./gdd/design-g9.md) (กล่องคอมเมนต์ + ลิงก์อันตราย) กับแนว [G11](./gdd/design-g11.md) (นิ้วเลื่อนเข้าหาปุ่มกด) — เล่น Chuzzle ให้ทันก่อนนิ้วกด
  - กติกา: ทัน = ได้คะแนน + นิ้วหยุด + เฉลยลิงก์; ไม่ทัน = **ไม่หักคะแนน** + คำแนะนำ + สุ่มโจทย์ใหม่จนหมดเวลาเซสชัน (ไม่มี Game Over)
  - คืน `design-g11.md` เป็นไฟล์เดิม (หยุดนิ้ว! คิดก่อนกด — แตะมือ) และลงทะเบียนทั้ง G11 + G12 ใน Core Mechanics / Project Index
  - ⚠️ **เอกสารอย่างเดียว ยังไม่แตะโค้ด** — รอทีมจัด Sprint + ตอบ Open Questions
- **[NEW] วาง Sprint 07 + Epic E-WORLD — Top-Down Mini Prototype "รู้ทันกลางสายหมอก" (US-WORLD-01…09)** (`docs/agile/sprint-backlog/sprint-07.md`, `docs/agile/user-stories/US-WORLD-01.md`…`US-WORLD-09.md`, `docs/agile/01-product-backlog.md`, `docs/agile/02-sprint-planning.md`, `docs/index.md`):
  - รีวิว [04 Requirements Spec](./wiki/design/04-requirements-specification.md) + [05 Mini Prototype GDD](./wiki/design/05-mini-prototype-gdd.docx.md) → สรุปว่า **สร้างได้** เพราะมินิเกม 10 เกมที่ GDD ระบุ map 1:1 กับ component G1–G10 ที่มีอยู่แล้ว งานที่เหลือคือโลก top-down มาห่อให้เป็นเรื่องราว (ลดความรู้สึกเหมือนทำแบบทดสอบ)
  - **Key Decision: ใช้ Canvas 2D ไม่ใช่ Phaser** — จาก field feedback [MCI US-E9-07](/mnt/Storage-NVME1/PhaserProject/mci-attention-game-sorting-line/docs/agile/user-stories/US-E9-07.md) เครื่องสเปคต่ำ (Galaxy A10s, PowerVR GE8320, RAM 2–3GB) เข้า Phaser ไม่ได้; โลกนี้เป็นทางเดินเชื่อมมินิเกม ไม่ต้องการ engine เต็มตัว → Canvas 2D เบากว่า รองรับรูปภาพ+เอฟเฟคเบา cap FPS ง่าย (fallback DOM node-map ถ้ายังฝืด)
  - แตก 9 user stories ตาม 5 phase ของ GDD §26: US-WORLD-01 (Canvas world+เดิน), 02 (NPC+interaction), 03 (Event Bus + `MinigameResult` contract + migrate `onFinish` แบบ backward-compat), 04 (Dialogue), 05 (Quest/Incident/Day+สรุปวัน), 06 (เชื่อม G1–G10+Phone overlay), 07 (3 ค่าสถานะ+3 ตอนจบ), 08 (Save/Resume + จุดพัก "เล่นต่อ/พักก่อน"), 09 (Optimize A10s + a11y + emoji/SVG art)
  - ลงทะเบียน Epic E-WORLD ใน Product Backlog, เพิ่ม Sprint 07 (2026-10-12 → 2026-11-14, Planned/R&D) + gantt + risk เครื่องสเปคต่ำ ใน [Sprint Planning](./agile/02-sprint-planning.md), เพิ่มลิงก์ใน [index](./index.md)
  - ⚠️ **เอกสาร/แผนเท่านั้น ยังไม่แตะโค้ด** — Current Sprint ยังเป็น Sprint 03; ต้องแก้จุดที่ 04/05 ระบุ Phaser ให้สอดคล้องเมื่อเริ่มลงมือ (งานใน US-WORLD-01)
- **[NEW] เพิ่มเอกสารออกแบบ + พัฒนา Prototype เกม G7 วิ่งสู้ภัยไซเบอร์ (Cyber Runner) — US-GAME-07** (`docs/gdd/design-g7.md`, `src/components/G7CyberRunner.tsx`, `src/data/g7-hazards.json`, `src/app/dev/games/page.tsx`):
  - เขียน Detailed Design ก่อน (G7 เดิมมีแค่นิยามใน mechanics ตามกติกา AGENT "ห้ามเดาสเปกเอง"): auto-runner แบบ "วิ่งช้า ให้อภัยสูง ชนได้ไม่แพ้", การจัดการ Motion Sensitivity ของผู้สูงอายุ, คลังภัย และ event logging
  - พัฒนาเกมตามสเปก: ตัวละครอยู่ซ้าย ภัยเลื่อนเข้าจากขวาทีละ 1 อัน ความเร็วช้าคงที่ (ไม่เร่ง), **แตะที่ใดก็ได้ = กระโดด**, ข้ามสำเร็จ = +แต้มความมั่นใจ, ชน = หยุดฉาก + การ์ดสอนวิธีรับมือแล้ววิ่งต่อ — **ไม่มีจอแพ้/ไม่มีจับเวลา**
  - movement ใช้ `requestAnimationFrame` (ตามบทเรียน G5 เลี่ยง `setInterval`), รองรับ `prefers-reduced-motion` (ลดระยะกระโดด ไม่มี screen shake)
  - คลังภัย `src/data/g7-hazards.json` **8 อัน** (เบอร์แปลกโทรเข้า, SMS แนบลิงก์, โฆษณารวยเร็ว, ของรางวัลฟรี, ชวนลงทุน, ยาวิเศษ, ลิงก์ย่อ, อ้างเป็นตำรวจ) มี field `advice` + `ai_disclosure`
  - จบเกมส่งดาวผ่าน `onFinish(stars)` จาก first-try accuracy (≥80% = 3, ≥50% = 2, ต่ำกว่า = 1)
  - เชื่อมลิงก์ Detailed Design เข้า [01-mechanics.md](./gdd/01-mechanics.md), เปลี่ยนสถานะ G7 เป็น 🔨 Prototype, ลงทะเบียนใน [Dev Game Hub](./agile/user-stories/archives/US-03-R4.md), อัปเดต User Story [`US-GAME-07`](./agile/user-stories/archives/US-GAME-07.md) เป็น prototype
  - ✅ ตรวจแล้ว: `npx tsc --noEmit` + `eslint` ผ่าน, route `/dev/games` ตอบ HTTP 200 มีการ์ด G7, JSON 8 อันครบ field
  - ⚠️ **ยังไม่ได้ playtest คลิกเล่นจริงในเบราว์เซอร์** — ยังไม่ mark Acceptance Criteria เป็น done ตามกติกา AGENT ข้อ 1, คลังภัยรอทีมวิชาการตรวจ, ความเร็ว/หน้าต่างกระโดดรอจูนกับผู้สูงอายุจริง, ยังไม่ผูกเข้า flow ผู้เรียน
- **[NEW] เพิ่มเอกสารออกแบบรายละเอียดเกม G10 — นี้แอปฉัน นั้นแอปใคร? (Whose App Is That? / Spot the Fake App)** (`docs/gdd/design-g10.md`):
  - ร่างสเปกเกมจำลองหน้าจอรวมแอปในมือถือเป็น **ตารางไอคอน** ฝึกหา/ลบ **แอปปลอม** (แอปกู้เงิน/รีโมตดูดเงิน/ขอสิทธิ์เกิน) ออกจากเครื่อง โดยเก็บแอปจริงไว้
  - โครงสร้าง 3 เลเวล / 5 ด่าน ตามไอเดียทีม: เลเวล 1 ตาราง 2×2 (2 ด่าน), เลเวล 2 ตาราง 3×2 (2 ด่าน), เลเวล 3 ตาราง 3×3 แอปปลอมเหลือ 1 ตัวซ่อนในหมู่แอปจริง 8 ตัว (1 ด่าน) — ไอคอนใช้ชุดหน้าตาซ้ำเดิมให้ผู้สูงอายุจำง่าย
  - กำหนดจุดสังเกตแอปปลอม (ที่มาจากลิงก์ไม่ใช่ Store, ชื่อเลียนแบบ/สะกดเพี้ยน, ขอสิทธิ์เกิน เช่น อ่าน SMS/ควบคุมหน้าจอ), กลไกแตะตรวจ→ลบ, โครงสร้าง JSON `g10-app-items.json` และ event logging
  - **ตัดตัวจับเวลา (Timer) ออกจากภาพอ้างอิง** เพราะกติกาโครงการห้ามจับเวลากดดัน — ใช้ตัวนับ "เหลือแอปปลอมต้องหา" แทน
  - เชื่อมลิงก์ Detailed Design เข้า [01-mechanics.md](./gdd/01-mechanics.md) (เพิ่มหัวข้อ G10 ใต้รูปแบบที่ 2)
  - ⚠️ **เอกสารอย่างเดียว ยังไม่แตะโค้ด** — Draft/Proposal รอทีมยืนยันลำดับ Sprint + ทีมวิชาการตรวจคลังแอป ก่อนสร้าง prototype และ User Story `US-GAME-10`
- **[NEW] เพิ่มเอกสารออกแบบรายละเอียดเกม G9 — ลิงก์จี้หรือลิงก์จริง (Real or Fake Link)** (`docs/gdd/design-g9.md`):
  - ร่างสเปกเกมจำลองสถานการณ์ (รูปแบบที่ 2 เหมือน G6) จำลองหน้าฟีดโพสต์/ช่องคอมเมนต์แบบโซเชียลมีเดีย ฝึกแยก **ลิงก์ทางการจริง vs ลิงก์ปลอม** ด้วยกฎหลัก "หน่วยงานรัฐไทย = `.go.th` เท่านั้น"
  - โครงสร้าง 2 โหมด UI: ด่าน 1 = ฟีดโพสต์ (โฆษณาแปะลิงก์แอปกู้เงิน/จ่ายบิลปลอม/รีโมตดูดเงิน), ด่าน 2–3 = ช่องคอมเมนต์ (ลิงก์พนัน, ลิงก์ล่อ "อยู่ในคลิปนี้รึเปล่า?"/"ใครมาส่องโปรไฟล์คุณ")
  - กำหนดตารางกฎจุดสังเกต URL (ขีดกลางหลอกตา, โดเมนภาษาไทย, subdomain ลวง, TLD แปลก, แอปนอก Store), กลไก "🔍 ส่องลิงก์" ก่อนตัดสิน, โครงสร้าง JSON `g9-link-items.json` และ event logging
  - เชื่อมลิงก์ Detailed Design เข้า [01-mechanics.md](./gdd/01-mechanics.md) (เพิ่มหัวข้อ G9 ใต้รูปแบบที่ 2)
- **[UPDATE] G10: ปรับปุ่มปิดการ์ดตรวจสอบให้อยู่นอกกรอบ popup + เพิ่มปุ่ม "ครบแล้ว ✓" (จาก feedback)** (`src/components/G10WhoseApp.tsx`, `docs/gdd/design-g10.md`):
  - ปุ่มปิดการ์ดตรวจสอบเปลี่ยนจากลิงก์ตัวหนังสือ → **ปุ่มวงกลม X + ข้อความ "ปิด" อยู่นอกกรอบ popup บนพื้นมืด** (เด่นและกดง่ายขึ้น)
  - เพิ่มปุ่ม **"ครบแล้ว ✓"** ท้ายจอตาราง (คล้ายส่งคำตอบ): ลบปลอมครบ → ไปด่านต่อทันที, ยังเหลือ → popup เฉลยแอปที่มองข้าม (นับเป็นพลาดในการคิดดาว) แล้วไปต่อ — ไม่มีทางตัน/ไม่มีจอแพ้
  - อัปเดต flow ใน [design-g10.md](./gdd/design-g10.md): mermaid core loop, §5/§6 (ปุ่มปิด + ปุ่มครบแล้ว), §9 (การนับดาวเมื่อมองข้าม), §10 (event `stage_submit`)
  - ✅ ตรวจแล้ว: `tsc` + `eslint` ผ่าน, route 200
- **[NEW] พัฒนา Prototype เกม G10 นี้แอปฉัน นั้นแอปใคร? — US-GAME-10** (`src/components/G10WhoseApp.tsx`, `src/data/g10-app-items.json`, `src/app/dev/games/page.tsx`):
  - พัฒนาเกมตามสเปกใน [design-g10.md](./gdd/design-g10.md): 5 ด่าน (ตาราง 2×2 ×2 → 3×2 ×2 → 3×3 ×1), แตะแอปเปิดการ์ดตรวจสอบ (ชื่อ/ที่มา Store-ลิงก์/สิทธิ์ที่ขอ พร้อมไฮไลต์สิทธิ์อันตราย) → ลบปลอม/เก็บจริง, การ์ดเฉลย + red flags, ด่านผ่านเมื่อลบแอปปลอมครบ, ตัวนับ "เหลือแอปปลอมต้องหา", ปุ่มเสียงอ่าน
  - คลังแอป `src/data/g10-app-items.json` **22 รายการ** (จริง 12 + ปลอม 10) — **ไอคอน emoji ชุดเดียวกันทั้งจริงและปลอม** (ต่างที่ชื่อ/ที่มา/สิทธิ์) ตามหลักการ "หน้าตาเหมือนกันให้ผู้สูงอายุจำง่าย"
  - ไม่มีจับเวลา/จอแพ้ — ลบผิด/เก็บผิดได้การ์ดนุ่มนวล แอปยังอยู่ให้แก้ใหม่ (ไม่มี dead-end)
  - ลงทะเบียนใน [Dev Game Hub](./agile/user-stories/archives/US-03-R4.md) — badge "🏗️ Prototype", เพิ่ม User Story [`US-GAME-10`](./agile/user-stories/archives/US-GAME-10.md)
  - ✅ ตรวจแล้ว: `npx tsc --noEmit` + `eslint` ผ่าน, route `/dev/games` ตอบ HTTP 200 มีการ์ด G10, JSON 22 รายการ (real 12/fake 10) ครบ field
  - ⚠️ **ยังไม่ได้ playtest คลิกเล่นจริงในเบราว์เซอร์** — ยังไม่ mark Acceptance Criteria เป็น done ตามกติกา AGENT ข้อ 1, คลังแอปรอทีมวิชาการตรวจ, ยังไม่ผูกเข้า flow ผู้เรียน
- **[UPDATE] ปรับ layout เกม G9 ให้ตรงโครง Facebook จริง + เพิ่มเคส URL ยาว (จาก feedback playtest)** (`src/components/G9LinkInspector.tsx`, `src/data/g9-link-items.json`, `docs/gdd/design-g9.md`):
  - โพสต์: หัวโพสต์มี avatar + ชื่อเพจ + **verified badge** + บรรทัด "ได้รับการสนับสนุน"/เวลา + ไอคอนโลก, URL สีน้ำเงินในเนื้อ, และ **การ์ดพรีวิวลิงก์แบบ FB** (แถบ hostname ตัวใหญ่ + หัวข้อลิงก์)
  - คอมเมนต์: แสดง **โพสต์ต้นเรื่อง + แถบ engagement (ถูกใจ/คอมเมนต์/แชร์) + "ความคิดเห็นทั้งหมด"** แล้วตามด้วย comment card (avatar + ชื่อ + badge + เวลา + การ์ดลิงก์) ตามภาพอ้างอิงที่ทีมส่งมา
  - **เพิ่มเคสเลเวล 3 "URL ยาวมี path แต่เป็นของจริง"** `sabuyservice.pea.co.th/sub-menu/4fc04d8e-...` (โดเมนหลัก pea.co.th) คู่กับ "URL ยาวแต่ปลอม" `gov-support.rd-go-th.com/verify/...` — สอนว่า **ความยาว/รหัสท้ายไม่ใช่จุดตัดสิน ให้ดูโดเมนหลัก**
  - ปรับกฎที่สอนจาก "ส่วนติดก่อน / แรก" เป็น **"โดเมนหลัก (registrable)"** ครอบคลุมทั้ง `.go.th` (รัฐ) และ `.co.th` (บริษัท/รัฐวิสาหกิจไทย) — คลังโจทย์ L3 เพิ่มเป็น 8 ข้อ (safe 3/fake 5)
  - ✅ ตรวจแล้ว: `tsc` + `eslint` ผ่าน, route 200, JSON ครบ field (verified/link_headline/parent_author) และ owner_domain อยู่ใน link_full ทุกข้อ
- **[NEW] พัฒนา Prototype เกม G9 ลิงก์จี้หรือลิงก์จริง — US-GAME-09** (`src/components/G9LinkInspector.tsx`, `src/data/g9-link-items.json`, `src/app/dev/games/page.tsx`):
  - พัฒนาเกมตามสเปกใน [design-g9.md](./gdd/design-g9.md): 3 ด่าน (ฟีดโพสต์ → คอมเมนต์ → คอมเมนต์เนียนสุด) ด่านละ 5 ข้อ, ปุ่ม "🔍 ส่องลิงก์" เปิด URL เต็มพร้อมไฮไลต์โดเมนเจ้าของจริง (ส่วนติดก่อน `/` แรก), ตัดสิน ✓ ทางการ / ✗ ปลอม, การ์ดเฉลย + red flags + กฎ .go.th, การ์ดสรุปท้ายด่าน, ปุ่มเสียงอ่าน TTS
  - คลังโจทย์ `src/data/g9-link-items.json` **18 ข้อ** (6/ด่าน สุ่มเล่น 5) — ครอบคลุมขีดกลางหลอกตา, โดเมนภาษาไทย, subdomain ลวง, ลิงก์ล่อจิตวิทยา, แอปกู้เงิน/พนัน + เคสลิงก์ `.go.th` จริง
  - **จำลองโซเชียลกลางๆ ไม่ใช้โลโก้แบรนด์จริง** และ **ลิงก์ทุกอันเป็น string กดไม่ออกเว็บจริง** (กันกดลิงก์อันตรายจริง)
  - ลงทะเบียนใน [Dev Game Hub](./agile/user-stories/archives/US-03-R4.md) — badge "🏗️ Prototype", เพิ่ม User Story [`US-GAME-09`](./agile/user-stories/archives/US-GAME-09.md)
  - ✅ ตรวจแล้ว: `npx tsc --noEmit` + `eslint` ผ่าน, route `/dev/games` ตอบ HTTP 200 มีการ์ด G9, JSON 18 ข้อสมดุล (safe 2/fake 4 ต่อด่าน, owner_domain อยู่ใน link_full ครบ)
  - ⚠️ **ยังไม่ได้ playtest คลิกเล่นจริงในเบราว์เซอร์** — ยังไม่ mark Acceptance Criteria เป็น done ตามกติกา AGENT ข้อ 1, คลังโจทย์รอทีมวิชาการตรวจ, ยังไม่ผูกเข้า flow ผู้เรียน
- **[NEW] เพิ่มเอกสารออกแบบรายละเอียดเกม G4 — แชร์ดีไหม? (Privacy & Online Safety Game)** (`docs/gdd/design-g4.md`):
  - ร่างสเปกเกมตอบคำถามฝึกปกป้องความเป็นส่วนตัวออนไลน์ (Online Privacy) — แสดงภาพจำลองสิ่งที่ผู้สูงอายุมักแชร์ (บัตรประชาชน, ทะเบียนรถ, เช็คอินพิกัดบ้าน ฯลฯ) ให้ตัดสินใจ **แชร์ได้ปลอดภัย / ไม่ควรแชร์ / ไม่แน่ใจ ต้องเช็กก่อน**
  - ออกแบบตัวเลือกที่ 3 "ไม่แน่ใจ / ต้องเช็กก่อน" ให้เป็น **คำตอบที่ได้รับคำชม** (ไม่ใช่คำตอบผิด) ตาม Acceptance Criteria ข้อ 6 ของ [US-GAME-04](./agile/user-stories/archives/US-GAME-04.md)
  - กำหนดคลังโจทย์แบบ data-driven (`src/data/g4-privacy-items.json`) พร้อม `category` จัดกลุ่มวิเคราะห์เชิงวิชาการ, ระบบเฉลยอธิบายผลกระทบ, ป้าย `ai_disclosure` และ event logging — component เป้าหมาย `G4ShareOrNot.tsx` คุยกับ `GameShell` ผ่าน `onFinish`/`logEvent`
  - เชื่อมลิงก์ Detailed Design เข้า [01-mechanics.md](./gdd/01-mechanics.md) (หัวข้อ G4) ให้ครบชุดเดียวกับ G5/G6/G8
- **[NEW] พัฒนา Prototype เกม G4 แชร์ดีไหม? — US-GAME-04** (`src/components/G4ShareOrNot.tsx`, `src/data/g4-privacy-items.json`, `src/app/dev/games/page.tsx`):
  - พัฒนาเกมตามสเปกใน [design-g4.md](./gdd/design-g4.md): เกมตอบคำถาม 3 ตัวเลือก (✓ แชร์ได้ / ✗ ไม่ควรแชร์ / ❓ ไม่แน่ใจ), หน้าเฉลยอธิบายผลกระทบ + แท็ก impact + เกณฑ์วิเคราะห์ 3 ข้อ, ปุ่มเสียงอ่าน TTS, progress dots และคำนวณดาวเบื้องหลัง
  - ตัวเลือก **"ไม่แน่ใจ / ต้องเช็กก่อน" = ได้รับคำชม** (นับเป็นพฤติกรรมปลอดภัยในโจทย์ no_share) ตาม Acceptance Criteria ข้อ 6
  - คลังโจทย์ `src/data/g4-privacy-items.json` **8 ข้อ** (ไม่ควรแชร์ 5 / แชร์ได้ 3) — **ใช้ emoji เป็นภาพชั่วคราว** (ยังไม่มี assets จริง), ป้าย `ai_disclosure` wire rendering ไว้แล้วแต่ข้อมูลตั้ง `false` ทุกข้อ
  - ลงทะเบียนใน [Dev Game Hub](./agile/user-stories/archives/US-03-R4.md) — G4 เปลี่ยนจาก "ยังไม่พัฒนา" เป็น badge "🏗️ Prototype" กดเข้าเล่นได้
  - ✅ ตรวจแล้ว: `npx tsc --noEmit` + `eslint` ผ่าน (ไม่มี error/warning), route `/dev/games` ตอบ HTTP 200 มีการ์ด G4, JSON 8 ข้อถูกต้อง
  - ⚠️ **ยังไม่ได้ playtest คลิกเล่นจริงในเบราว์เซอร์** (component โหลดแบบ dynamic ssr:false) — ยังไม่ mark Acceptance Criteria เป็น done ตามกติกา AGENT ข้อ 1, คลังโจทย์ยังรอทีมวิชาการ NAPLAB ตรวจ, ยังไม่ผูกเข้า flow ผู้เรียน
- **[UPDATE] ปรับหน้ารวมเกม (Dev Game Hub) ให้แสดงป้ายสถานะรายเกม** (`src/app/dev/games/page.tsx`):
  - เพิ่ม badge สถานะ 4 แบบ (✅ เสร็จแล้ว / 🔍 รอตรวจ QA / 🏗️ Prototype / ⬜ ยังไม่พัฒนา) ในทุกการ์ด แทนป้าย "ยังไม่พัฒนา" เดิมที่บอกแค่เล่นได้/ไม่ได้ — สะท้อนสถานะจริงหลัง merge origin/main: G1/G2 เสร็จ, G3/G5/G6 รอ QA, G8 prototype, G4/G7 ยังไม่พัฒนา
  - ✅ ตรวจแล้ว: `npx tsc --noEmit` และ `eslint` ผ่านไม่มี error/warning

## 2026-07-19
- **[NEW] พัฒนา Prototype เกม G8 กระโดดแพรู้ทันมิจ — US-GAME-08** (`src/components/G8RaftCrossing.tsx`, `src/data/g8-raft-items.json`, `src/app/globals.css`, `src/app/dev/games/page.tsx`):
  - พัฒนาเกมตามสเปกใน [design-g8.md](./gdd/design-g8.md) ครบทุกกลไก: เลือกแพแบบแตะ 2 จังหวะ (แตะอ่าน → แตะยืนยันกระโดด), ห่วงยาง 5 หน่วย, โบนัสห่วงยางเมื่อกระโดดถูกครบ 5 แพติดกัน, เรือกู้ภัยแทนหน้าจอแพ้, จบด่าน และหน้าสรุปดาว
  - **ใช้ emoji + CSS gradient เป็นกราฟิกชั่วคราว** (ทะเลสาบไล่สี, ตัวละคร 🧓, ห่วงยาง 🛟, ธง 🚩) ยังไม่ต้องรอ assets จริงจากทีมออกแบบ
  - สร้างคลังโจทย์ `src/data/g8-raft-items.json` รวม **30 ข้อ** (SMS 18 + สายโทรเข้า 12) แต่ละข้อมี `red_flags` และ `explain` — ระบบจั่วโจทย์แบบไม่ซ้ำภายในหน้าจอเดียว (deck without replacement) และตรวจแล้วว่าทุกด่านมีโจทย์พอ
  - เพิ่มสไตล์ `.g8-*` ใน `globals.css` — ผิวน้ำไหว, แพลอย, อนิเมชั่นกระโดด, การเลื่อนฉาก พร้อม `@media (prefers-reduced-motion: reduce)` ที่ปิดการเคลื่อนไหวทั้งหมดและเปลี่ยนการเลื่อนฉากเป็น fade
  - ลงทะเบียนเกมใน [Dev Game Hub](./agile/user-stories/archives/US-03-R4.md) — G8 เปลี่ยนจาก "ยังไม่พัฒนา" เป็นกดเข้าเล่นได้
  - เพิ่ม User Story [`US-GAME-08`](./agile/user-stories/archives/US-GAME-08.md) พร้อมระบุขอบเขต prototype ชัดเจน (สิ่งที่ทำ/ไม่ทำในรอบนี้) และบรรจุเข้า [Sprint 03 polishing](./agile/sprint-backlog/sprint-03-polishing.md) + อัปเดตสถานะ G8 ใน [01-mechanics.md](./gdd/01-mechanics.md)
  - ⚠️ **ยังไม่ผูกเข้า flow ผู้เรียน** (`/lessons/[id]/game`) และยังไม่บันทึกดาวลงระบบจริง — เข้าถึงได้ทาง `/dev/games` เท่านั้นจนกว่าทีมจะอนุมัติ เพราะ Sprint 03 มีงาน QA + migration ค้างอยู่ก่อนงานอบรมเชียงใหม่
  - ✅ ตรวจสอบจริงแล้ว: `npx tsc --noEmit` และ lint ผ่าน, เล่นจบครบ 5 ด่านทั้งแบบเล่นถูกทั้งหมด (ได้ 3 ดาว โบนัสห่วงยางทำงาน) และแบบเล่นผิด (เห็นการ์ดเฉลย + เรือกู้ภัย + ได้ 1 ดาว), ยิง event ครบ 91–149 รายการต่อรอบ, ไม่มี JS error, หน้าจอ 390×844 และ 360×640 แสดงแพครบ 5 แถวโดยไม่ต้องเลื่อนจอและไม่ล้นแนวนอน
  - 🔎 **ข้อสังเกตรอ User Testing:** ข้อความตัวอย่างบนแพใช้ฟอนต์ 17px (ต่ำกว่ากติกา ≥20px) เพราะต้องใส่แพ 5 แถวในหน้าจอเดียวโดยไม่ให้เลื่อน — ข้อความเต็มในการ์ดขยายอ่านใช้ 22px ตามกติกา ต้องให้ผู้สูงอายุจริงลองอ่านก่อนสรุปว่ารับได้ไหม
- **[NEW] เพิ่มหน้ารวมเกมสำหรับทดสอบ (Dev Game Hub) — US-03-R4** (`src/app/dev/games/page.tsx`, `src/proxy.ts`, `src/components/AppLayout.tsx`, `.env.example`, `docs/agile/`):
  - สร้าง route `/dev/games` แสดงเกมทั้งหมด 8 รายการเป็นการ์ด (G1, G2, G3, G5, G6 กดเข้าเล่นได้ทันที ส่วน G4, G7, G8 แสดงสถานะ "ยังไม่พัฒนา") เพื่อเร่งงาน QA เกม G3/G5/G6 ที่ยังค้างอยู่ใน Sprint 03 ก่อนงานอบรมเชียงใหม่
  - ใช้ **mock `onFinish` และ mock `logEvent`** แทนของจริง — จบเกมแล้วแสดงจำนวนดาวที่เกมส่งกลับมาเป็น overlay พร้อมปุ่ม "เล่นใหม่"/"กลับหน้ารวมเกม" โดยไม่บันทึก progress และไม่ยิง event เข้าตาราง `action_logs` เพื่อไม่ให้ข้อมูลรอบทดสอบปนกับข้อมูลที่ทีมวิชาการใช้วิเคราะห์
  - เพิ่ม **แผงแสดง event log แบบเรียลไทม์** ท้ายหน้าจอ แสดงชื่อ event + payload + เวลา เพื่อให้ QA ตรวจได้ว่าเกมยิง log ครบตามสเปก (ตรวจจริงแล้วพบว่า G1 ยิงครบ 11 event ตลอดการเล่นหนึ่งรอบ)
  - เพิ่ม `/dev` เข้า whitelist ของ Middleware Guard ใน `src/proxy.ts` (เดิมถูกดักและ redirect ไป `/consent` ด้วยสถานะ 307) และให้ `AppLayout` ข้าม chrome ของผู้เรียน (header/progress bar) รวมถึง**ไม่สร้าง session** เมื่ออยู่ใต้ path `/dev` เพื่อไม่ให้เหลือร่องรอยในคุกกี้/localStorage
  - **ปิดกั้นบน production โดยค่าเริ่มต้น** — ต้องตั้ง env `NEXT_PUBLIC_ENABLE_DEV_HUB=true` เท่านั้นจึงเข้าได้ (เพิ่มตัวแปรใน `.env.example` และตาราง Environment variables ใน [คู่มือ deploy Portainer](./wiki/deploy-camt/docker-portainer-guide.md)) ⚠️ ห้ามเปิดบนเครื่องที่ผู้สูงอายุใช้งานจริงหน้างานอบรม
  - เพิ่ม User Story [`US-03-R4`](./agile/user-stories/archives/US-03-R4.md) และบรรจุเข้าตารางงาน + Gantt ของ [Sprint 03 polishing](./agile/sprint-backlog/sprint-03-polishing.md)
  - ✅ ตรวจสอบจริงแล้ว (ไม่ได้ mark done จากการอ่านโค้ด): `npx tsc --noEmit` และ `npm run build` ผ่าน, รัน dev server แล้วเปิด `/dev/games` ได้สถานะ 200 พร้อมการ์ดครบ 8 ใบ, เล่นเกม G1 จนจบเห็น overlay "ได้ 1 ดาว", คุกกี้และ localStorage ว่างเปล่าหลังเล่นจบ, และทดสอบ production build โดยไม่ตั้ง env แล้วพบข้อความ "หน้ารวมเกมถูกปิดใช้งาน" ตามที่ออกแบบไว้
- **[NEW] เพิ่มเอกสารออกแบบรายละเอียดเกม G8 — กระโดดแพรู้ทันมิจ (Safe Raft Crossing)** (`docs/gdd/design-g8.md`):
  - ร่างสเปกเกมคัดแยกข้อความ SMS และสายโทรเข้าของมิจฉาชีพ นำเสนอในรูปแบบเกมกระโดดข้ามแพในทะเลสาบ (อ้างอิงรูปแบบเกมกบกระโดดใบบัว) โดยเปลี่ยนใบบัวเป็นแพข้อความและเปลี่ยนกบเป็นตัวละครคนตัวแทนผู้สูงวัย
  - กำหนดโครงสร้าง 5 ด่าน ไล่ระดับจาก SMS ล้วน → สายโทรเข้าล้วน (ชื่อผู้โทร + เบอร์แปลก) → ผสมทั้งสองชนิด พร้อมคลังโจทย์ตัวอย่างและโครงสร้างข้อมูล JSON แบบ data-driven (`red_flags`, `explain`, `ai_disclosure`)
  - กำหนด **กติกากล้องนิ่ง (Static Camera Rule)** — 1 หน้าจอแสดงแพคงที่ 5 แถว ฉากเลื่อนครั้งเดียวเมื่อกระโดดครบหน้าจอ เพื่อลดอาการเวียนศีรษะของผู้สูงอายุจากภาพเคลื่อนไหวต่อเนื่อง พร้อมรองรับ `prefers-reduced-motion`
  - ออกแบบ **ระบบห่วงยาง 5 หน่วย** (ตกน้ำเสียห่วงยาง 1, กระโดดถูกครบ 5 แพได้เพิ่ม 1) โดยปรับให้สอดคล้องกติกาโครงการ: เมื่อห่วงยางหมดจะ**ไม่มีหน้าจอแพ้ (Game Over)** แต่ใช้ระบบ "เรือกู้ภัยใจดี" พาไปทบทวนจุดสังเกตแล้วเล่นต่อจากแพเดิม ตาม [03-art-direction.md](./gdd/03-art-direction.md)
  - ระบุการควบคุมแบบแตะ 2 จังหวะ (แตะอ่าน → แตะยืนยันกระโดด) ไม่มีการจับเวลา, สเปกทางเทคนิคของ component `G8RaftCrossing` ที่คุยกับ `GameShell` ผ่าน `onFinish(stars)`/`logEvent` และรายการ event ที่ต้องบันทึกลง `action_logs`
  - เพิ่มหัวข้อ G8 ใน [01-mechanics.md](./gdd/01-mechanics.md) (กลุ่มรูปแบบที่ 3 Motivation & Empowerment) และเพิ่มหมวด "Detailed Game Design (ราย G-number)" ใน `docs/index.md` รวมลิงก์เอกสารออกแบบของ G5/G6/G8
  - ⚠️ ยังเป็นสถานะ **ข้อเสนอ (Proposal)** — ยังไม่ได้จัดลำดับความสำคัญและยังไม่มี User Story `US-GAME-08` ในระบบ Backlog (มี Open Questions รอทีมตัดสินใจ 4 ข้อในท้ายเอกสาร) และยังไม่แนะนำให้แทรกก่อนงานอบรมเชียงใหม่ 6–7 ส.ค.
- **[UPDATE] เปลี่ยนกลไกหลักของเกม G6 จำลองแชท LINE จาก "แตะจุด Red Flag" เป็น "เลือกตอบกลับ" (`docs/gdd/design-g6.md` v2.0, `src/components/G6LineSimulation.jsx`, `docs/agile/user-stories/US-GAME-06.md`, `docs/agile/sprint-backlog/sprint-03-polishing.md`):**
  - บทสนทนาในแต่ละสถานการณ์ทยอยขึ้นเองอัตโนมัติทีละฟอง (พร้อม Typing Indicator) แทนการให้ผู้เล่นแตะหาจุดผิดปกติเอง
  - เมื่ออ่านจบ ผู้เล่นเลือกตอบกลับ 1 ใน 3 ทาง: **ยอมรับ** (เสี่ยง), **ปฏิเสธ**, หรือ **นิ่งเฉย** (ทั้งสองแบบหลังถือว่าปลอดภัยเท่ากัน — ไม่มีการชี้ว่าทางใดดีกว่ากัน เนื่องจากเป็นประเด็นที่ควรให้ทีมวิชาการ NAPLAB ตัดสินใจ ไม่ใช่การกำหนดขึ้นเอง)
  - เพิ่มเนื้อหาข้อความเฉลยผลลัพธ์ต่อทางเลือก (9 ข้อความ ครบ 3 สถานการณ์ × 3 ทางเลือก) ปรับสูตรคำนวณดาวจากสัดส่วนทางเลือกที่ปลอดภัย
  - ปรับปุ่มตอบกลับให้เป็นปุ่มเต็มความกว้าง (min-height 64px) แทนแถวไอคอนเล็กในภาพอ้างอิงตั้งต้น เพื่อให้ผ่านเกณฑ์ Accessibility ขั้นต่ำ 48×48px ของโครงการ
  - ระหว่างตรวจสอบด้วยเบราว์เซอร์จริง (Playwright) พบและแก้บั๊ก layout: กรอบแชทจำลองยุบเหลือ 6px เมื่อเพิ่มการ์ดผลลัพธ์ใหม่ (ปัญหา flexbox `min-height:auto` รีเซ็ตเป็น 0 เมื่อ element มี `overflow: hidden`) — แก้ด้วย `shrink-0`
  - ทดสอบเล่นจริงครบ 3 สถานการณ์ผ่านเบราว์เซอร์จนจบเกมและได้รับดาวถูกต้อง ไม่มี console error
  - อัปเดต Acceptance Criteria ข้อ 3–5 และ Technical Tasks ใน US-GAME-06 ให้ตรงกับกลไกใหม่ ปรับบรรทัดสรุปงานใน sprint-03-polishing.md
- **[NEW] เพิ่ม Analytics API สำหรับสรุปข้อมูล Event Log (`src/lib/analytics.ts`, `src/app/api/action-logs/route.ts`):**
  - เพิ่มฟังก์ชัน `getActionLogAnalytics()` ดึงข้อมูลสรุป (aggregate) จากตาราง `action_logs` แยกตาม `event_name`, `page_url` และรายวัน พร้อมตัวกรอง `from`/`to`/`event_name`/`session_id`
  - เพิ่ม `GET /api/action-logs` เพื่อเรียกใช้ฟังก์ชันนี้ผ่าน HTTP, ตรวจสอบความถูกต้องของพารามิเตอร์วันที่ (คืน `400` ถ้า parse ไม่ได้)
  - ทดสอบยืนยันกับฐานข้อมูลจริง (229 แถวใน `action_logs`) และเรียกผ่าน dev server จริงแล้วได้ผลลัพธ์ถูกต้อง
  - เพิ่มเอกสารวิธีเรียกใช้ที่ [docs/software/03-data-schema.md § Analytics API](./software/03-data-schema.md#analytics-api-get-apiaction-logs) และอัปเดตบรรทัดอ้างอิงใน [docs/software/02-architecture.md](./software/02-architecture.md#22-backend--server-api-layer-nextjs-api-route-handlers)
- **[NEW] เพิ่มเอกสารรายละเอียดและข้อกำหนดเซสชัน (Session Specification)** (`docs/software/06-session-specification.md`):
  - สร้างเอกสารข้อกำหนดเชิงเทคนิคในการระบุตัวตนผู้ใช้และการทำ Session ID (UUID v4) พร้อมระบบสุ่มทดแทน (Fallback)
  - อธิบายกลไกสำรองคู่ออฟไลน์ฝั่งไคลเอนต์ (LocalStorage & Cookie Backup) เพื่อป้องกันข้อมูลสูญหายบน LINE WebView
  - รวบรวมแนวทางเลือกสำหรับการจัดการโอนย้ายเซสชันข้ามเบราว์เซอร์บนเครื่องเดียวกันโดยไม่ต้องเข้าสู่ระบบ เช่น URL Parameter Handoff, Short PIN Code, Browser Fingerprinting และ IP+GPS Clustering
  - อัปเดตไฟล์ดัชนีโครงการ `docs/index.md` ในหมวด Software Design
- **[UPDATE] ปรับปรุง App Flow สำหรับเข้าทำแบบทดสอบแบบคัดแยกกลุ่ม (Split-Path / Optional Testing)** (`src/proxy.ts`, `src/app/consent/page.tsx`, `src/app/pretest/page.tsx`, `src/app/posttest/page.tsx` และ `docs/`):
  - พัฒนาโครงสร้างการทำงานใหม่ให้ผู้ใช้ปกติข้าม Pre-test และ Post-test ทั้งหมดไปยังหน้า `/lessons` และ `/certificate` ได้ทันทีโดยไม่ถูกบังคับดัก
  - กำหนดช่องทางทำข้อสอบเฉพาะกลุ่มเป้าหมาย (Test Group) เมื่อเริ่มเข้าสู่ระบบผ่านลิงก์พาร์ทพิเศษ `/pretest` หรือ `/posttest` โดยระบบจะบันทึกตัวแปร `isTestingGroup: true` ลงในเซสชันคุกกี้โดยอัตโนมัติ
  - เพิ่มการตรวจสอบและส่งต่อพารามิเตอร์ `?redirect=/pretest` ไปยังหน้าลงทะเบียนยินยอมข้อมูล `/consent` เพื่อดึงผู้ใช้เฉพาะกลุ่มกลับมาเข้าทำข้อสอบ Pre-test หลังจากเสร็จสิ้นขั้นตอน Onboarding
  - ลบไฟล์ซ้ำซ้อน `src/middleware.ts` เพื่อป้องกันปัญหาชนกันกับไฟล์ระบบหลักที่โครงการตั้งชื่อไว้ว่า `src/proxy.ts`
  - อัปเดตผังและคู่มือการเชื่อมต่อข้อสอบใน [06-quiz-spec.md](./docs/gdd/06-quiz-spec.md) และเอกสารการไหลข้อมูล [04-application-flow.md](./docs/software/04-application-flow.md)
- **[NEW] เพิ่มเอกสารข้อมูลแบบทดสอบก่อนเรียน (Pre-test) และหลังเรียน (Post-test)** (`docs/gdd/06-quiz-spec.md`):
  - สร้างเอกสารข้อกำหนดและข้อมูลข้อสอบ Pre-test และ Post-test ระบุรายละเอียดคำถาม ข้อความภาษาไทย ตัวเลือก เฉลยข้อที่ถูกต้อง และคำอธิบายเฉลยที่ใช้ในระบบ
  - อธิบายโฟลว์ระบบ (Application Flow) และกลไกของระบบ Middleware Guard สำหรับควบคุมสิทธิ์การเข้าถึงและการเปลี่ยนเส้นทางของผู้เรียนสูงอายุ
  - ระบุโครงสร้างตารางระบบฐานข้อมูล Supabase ที่เกี่ยวข้อง ได้แก่ `quiz_questions`, `quiz_options`, `quiz_attempts` และ `quiz_answers` พร้อมทั้งรายละเอียด API endpoints
  - แก้ไขไวยากรณ์แผนภาพ Mermaid (Mermaid Graph Syntax Error) โดยใส่เครื่องหมายอัญประกาศครอบชื่อพาร์ทเพื่อแก้ไขข้อผิดพลาดในการเรนเดอร์กราฟ
  - อัปเดตไฟล์ดัชนีโครงการ `docs/index.md` ให้เข้ากับหมวดหมู่ Game Design
- **[UPDATE] ปรับเปลี่ยน Core Stack: Next.js + TypeScript, Tailwind CSS + shadcn/ui, React Hook Form + Zod, Supabase (Database, Auth, Storage, Real-time), ชุดการทดสอบ Vitest + Playwright, และกลยุทธ์ PWA/Offline-First** (`docs/software/`, `docs/gdd/` และ `docs/wiki/design/`):
  - ปรับเปลี่ยนสถาปัตยกรรมระบบและโครงสร้าง Stack เป็น Next.js App Router (TypeScript) ร่วมกับการใช้ Postgres Database ในโปรเจกต์เดียว (Single Project Monorepo) จัดการทั้ง Frontend และ Backend ในที่เดียวกัน
  - แนะนำและกำหนดสไตล์และคอมโพเนนต์ด้วย Tailwind CSS และ shadcn/ui เพื่อเพิ่มความยืดหยุ่นในการพัฒนาและปรับแต่งสไตล์ Accessibility สำหรับผู้สูงอายุ
  - แนะนำและเพิ่มเติมระบบจัดการแบบฟอร์ม (Form Management) ด้วย React Hook Form ร่วมกับ Zod ในการทำ Schema Validation เพื่อตรวจสอบความถูกต้องของข้อมูลทั้งฝั่ง Client และ Server API
  - กำหนดให้ใช้ Supabase (PostgreSQL, Auth, Storage และ Real-time) เป็นบริการหลังบ้านครบวงจรแทนระบบจัดการ VM Database ด้วยตนเอง
  - กำหนดโครงสร้างการทดสอบระบบ (Testing Framework) โดยใช้ Vitest สำหรับตรวจสอบตรรกะประมวลผล (Logic/Unit Tests) และใช้ Playwright สำหรับการทดสอบโฟลว์ผู้ใช้จริง (E2E User Journey Flow) บนจำลองเบราว์เซอร์มือถือ
  - กำหนดกลยุทธ์การทำ PWA และระบบทำงานแบบออฟไลน์ (Offline-First Strategy) โดยชี้แจงการทำงานของ Service Worker แคชทรัพยากรบน LINE WebView และกลไกบันทึกคิวข้อมูลออฟไลน์ (Offline Synchronization Queue) ฝั่ง Client
  - อัปเดต `docs/software/01-system-design.md` และ `docs/software/02-architecture.md` เพื่อปรับปรุงคำอธิบาย, ภาพรวม Mermaid Flowchart/Sequence Diagram ในการทำ Single Project Architecture, UI Styling Layer, Form Management Layer, Backend Layer (Supabase) และเพิ่มส่วนแนวทางการทดสอบ (Testing Strategy) รวมถึงกลยุทธ์ทำงานออฟไลน์ (PWA & Offline Strategy)
  - อัปเดต `docs/software/04-application-flow.md` เพื่อแปลงโครงสร้างเส้นทางหน้าจอจาก React SPA (React Router) มาเป็น Next.js directory-based routes (`app/page.tsx`, `app/consent/page.tsx` ฯลฯ) พร้อมอธิบายระบบป้องกันเส้นทาง (Router Guards) ด้วย Next.js Middleware (`middleware.ts`)
  - อัปเดต `docs/gdd/00-concept.md` และ `docs/index.md` ในส่วนตาราง Technical Stack และคำอธิบายความพร้อมของระบบ
  - อัปเดต `docs/software/03-data-schema.md` ในส่วนการระบุ Stack ของฐานข้อมูลหลัก เป็น Supabase (PostgreSQL, Auth, Storage, Real-time)
  - อัปเดต `docs/wiki/design/02-website-design-tokens.md` และ `03-application-guideline.md` เพื่อสาธิตการผูกค่าดีไซน์โทเค็นระดับจังหวัดและขนาดฟอนต์เข้ากับ `tailwind.config.ts` และการเขียน CSS variables ใน `app/globals.css` สำหรับการใช้ร่วมกับ shadcn/ui components รวมถึงตัวอย่างการเขียน Onboarding Schema Validation และ React Component ด้วย React Hook Form + Zod
  - เพิ่มเติมชุด User Stories การอพยพโครงสร้างเทคโนโลยี (`docs/agile/user-stories/US-MIGRATE-01.md` ถึง `US-MIGRATE-04.md`) และปรับปรุงแผนการทำงานใน `docs/agile/sprint-backlog/sprint-03-polishing.md`, `docs/agile/02-sprint-planning.md` และ `docs/agile/01-product-backlog.md` เพื่อบรรจุงานย้ายสแตกและชุดระบบทดสอบเข้าสู่แผน Sprint 3 อย่างเป็นทางการ
- **[NEW] สร้าง Supabase Project จริงสำหรับใช้งาน**:
  - สร้างโปรเจกต์ Supabase ชื่อ **ML Project** ด้วยบัญชี `admin.naplab@camt.info`
  - Project ID: `oiebsnikzjhzviixuvft`
  - ⚠️ รหัสผ่าน DB และ Secret Key **ไม่ได้บันทึกไว้ในเอกสารนี้** (ไฟล์ใน `docs/` ถูก commit เข้า git) — เก็บไว้ใน password manager หรือใส่ในไฟล์ `.env.local` (อยู่ใน `.gitignore` แล้ว) แทน
  - ยังไม่ได้เชื่อมต่อ credentials เข้ากับโค้ด/`.env.local` จริง — รอดำเนินการต่อ

## 2026-07-18
- **[UPDATE] ระบบบันทึก Log การใช้งาน และระบบแบบทดสอบ Pretest & Posttest** (`docs/software/` และ `docs/supabase-schema.sql`):
  - อัปเดต `docs/supabase-schema.sql` โดยการเพิ่มโครงสร้างตาราง `page_views` (Log การเข้าใช้งานพร้อมระบบเก็บเวลาและ Referrer), `quiz_questions`, `quiz_options`, `quiz_attempts` และ `quiz_answers` พร้อมทั้งเปิดสิทธิ์ Row Level Security (RLS) และสร้างนโยบายความปลอดภัยแบบไม่ระบุชื่อตัวตน (Anonymous Access Policies) เพื่อรองรับ PDPA
  - อัปเดต `docs/software/01-system-design.md` โดยเพิ่มเติมโมดูลแบบทดสอบ Pretest & Posttest, การไหลของข้อมูล Event Analytics ย่อยลง Subsystem, และอัปเดตแผนภาพ Mermaid Subsystem Breakdown
  - อัปเดต `docs/software/02-architecture.md` โดยอัปเดตบทบาทความรับผิดชอบของตาราง Database, เพิ่มโฟลว์ Pretest/Posttest Flow (Mermaid Sequence), และอธิบายกลไกการแทร็ก Page View Entry/Exit ในส่วนของ Log การใช้งาน
  - อัปเดต `docs/software/03-data-schema.md` โดยเพิ่มเติมตารางพจนานุกรมข้อมูล (Data Dictionary Table Specification) ทั้งหมด 5 ตารางใหม่ และอัปเดตโครงสร้าง Entity Relationship Diagram (Mermaid ER)
  - อัปเดต `docs/software/04-application-flow.md` โดยลงทะเบียนพาร์ท `/pretest` และ `/posttest` ใน Route Catalog และจัดวางสถานะ Guard Logic สำหรับการบังคับทำ Pre-test ก่อนเข้าศึกษาบทเรียน และบังคับทำ Post-test ก่อนเคลมใบประกาศนียบัตร (Certificate Screen)

## 2026-07-17
- **[NEW] ร่างเอกสารยื่นขอใช้เครื่องแม่ข่ายและโดเมนเนม CAMT** (`docs/wiki/deploy-camt/`):
  - เพิ่ม `README.md` — สรุปบริบทและเหตุผลที่ต้องมีเอกสารชุดนี้ (ทางเลือกใหม่ที่จะขอ subdomain `.camt.cmu.ac.th` + เครื่องแม่ข่ายแบบ Container จริง แทนวิธี URL Redirect เดิมที่เคยเลือกใน US-03-R2/US-03-04)
  - เพิ่ม `request-form-guide.md` — คู่มือกรอกฟอร์มทีละช่อง พร้อมร่างข้อความ "เหตุผล/ความจำเป็น", ตัวเลือกชื่อ subdomain 3 แบบ, และคำแนะนำระยะเวลาใช้งาน 2 ปี
  - เพิ่ม `attachment-checklist.md` — เช็คลิสต์เอกสารแนบที่ควรเตรียม พร้อมชี้ว่าฟอร์มต้นทางไม่ได้ระบุรายชื่อเอกสารบังคับไว้ ต้องยืนยันกับเจ้าหน้าที่ CAMT อีกครั้ง
  - เพิ่มลิงก์ในหน้า `index.md` ("Resources & Guidelines") ชี้มาที่เอกสารชุดนี้
  - ⚠️ ยังเป็นสถานะร่าง (ยังไม่ได้ยื่นคำขอจริง) — ถ้าอนุมัติแล้วต้องกลับมาอัปเดต `AGENT.md` (Deployment/Domain) และสถานะ US-03-R2/US-03-04 ให้ตรงกับความเป็นจริง
- **[NEW] เตรียมไฟล์ Docker + คู่มือ deploy ผ่าน Portainer** (รองรับข้อกำหนดส่งมอบ: package ขึ้น Docker Hub แบบ public ชั่วคราว → deploy ผ่าน Portainer ของเครื่องแม่ข่ายหลัก):
  - เพิ่มโฟลเดอร์ `docker/` ที่ root repo รวมไฟล์ config ทั้งหมด: `Dockerfile` (multi-stage: build ด้วย Node 24 → serve ด้วย `nginx:alpine`, ต้อง build ด้วย `-f docker/Dockerfile` แต่ context ยังเป็น root), `nginx.conf` (SPA rewrite), `Dockerfile.dockerignore` (ตั้งชื่อตามธรรมเนียม BuildKit เพราะ Dockerfile ไม่ได้อยู่ root)
  - เพิ่ม `docker/docker-compose.portainer.yml` — stack file สำหรับ Portainer, ไม่มี user/password ฝังในไฟล์ (ใช้ `${DOCKERHUB_IMAGE}`/`${HOST_PORT}` ตั้งผ่าน Portainer environment variables เท่านั้น) และมี named volume `nginx_logs` กัน log หายเวลา container ถูกลบ/redeploy
  - เพิ่ม `docs/wiki/deploy-camt/docker-portainer-guide.md` — ขั้นตอนเต็ม build/push/deploy/verify volume/update image เวอร์ชันใหม่ พร้อม checklist งานค้าง (ยืนยัน Docker Hub namespace จริง, spec ของ feature log การเข้าใช้งานที่ยังไม่ชัดเจน)
  - ⚠️ **พบบั๊กเดิมที่มีอยู่ก่อนแล้วระหว่างทดสอบ:** `package-lock.json` ไม่ sync กับ `package.json` (ขาด `@emnapi/core`/`@emnapi/runtime`) ทำให้ `npm ci` fail ทั้งบน Windows host และใน Docker build — ไม่เกี่ยวกับไฟล์ Docker ที่เพิ่มใหม่ ยืนยันแล้วด้วย `npm ci --dry-run` บนเครื่อง dev เอง ตัดสินใจปล่อยไว้ก่อนตามที่ผู้ใช้แจ้ง (ยังไม่แก้ในรอบนี้ — ต้องรัน `npm install` แล้ว commit lock file ใหม่ก่อน build จริงครั้งแรก)
  - อัปเดตลิงก์ใน `docs/wiki/deploy-camt/README.md` และ `request-form-guide.md` (ขั้นตอน "หลังยื่นคำขอ") ให้ชี้มาคู่มือนี้
  - ⚠️ สถานะร่างเตรียมไว้ล่วงหน้าเช่นกัน — ยังไม่ได้ build/push/deploy จริง รอคำขอเครื่องแม่ข่าย CAMT อนุมัติก่อน

## 2026-07-15
- **ปรับเปลี่ยนและควบรวมเป็น Sprint 03 polishing** (`docs/agile/sprint-backlog/sprint-03-polishing.md`):
  - ตรวจสอบความคืบหน้าของการพัฒนาโปรแกรมพบว่า โค้ดของทุกฟีเจอร์ใน Sprint 01 และ Sprint 02 พัฒนาเสร็จสิ้นทั้งหมดแล้วและบิลด์ผ่านสมบูรณ์
  - ปรับเปลี่ยนแผนงานโดยการเปลี่ยน "Sprint 01 Reboot" ไปเป็น **Sprint 03 polishing** (สถานะ Active ตั้งแต่วันที่ 2026-07-15 → 2026-08-05)
  - ควบรวมงานตรวจสอบคุณภาพ (QA เกมหลัก G3, G5, G6), งาน Theme/Visual Polish, งาน Domain Handoff และงาน Hardening ใน Sprint 03 เดิม (User Testing กับผู้สูงอายุ, การทดสอบ LINE browser, การซ้อม Flow และเตรียม QR สำหรับเชียงใหม่) เข้ามาอยู่ใน Sprint 03 polishing
  - ลบไฟล์แผนงานเก่า `sprint-01-reboot.md` และ `sprint-03.md` ออก
  - ปรับปรุงสถานะ User Stories ของ Sprint 02 ที่พัฒนาเสร็จแล้ว (`US-GAME-01`, `US-GAME-02`, `US-REWARD-01`, `US-LEAD-01`, `US-UX-01`, `US-DATA-02`) เป็น `✅ Done` และย้ายไฟล์ไปยังโฟลเดอร์เก็บถาวร `docs/agile/user-stories/archives/`
  - ปรับปรุง Status ของ User Stories ที่อยู่ระหว่างตรวจสอบ (`US-GAME-03`, `US-GAME-05`, `US-GAME-06`) ให้ชี้ลิงก์ตรวจสอบคุณภาพมายัง `Sprint 03 polishing`
  - อัปเดตตารางแผนงานใน `02-sprint-planning.md` และ `index.md` ให้เชื่อมโยงและสะท้อนสถานะปัจจุบันได้อย่างถูกต้อง สอดประสานกันทั้งระบบ
  - ปรับปรุงลิงก์ในหน้า `01-product-backlog.md` และ `wiki/dns-setup.md` ให้สอดคล้องกันทุกจุด
- **[NEW] จัดทำแนวทางการออกแบบหน้าจอสำหรับผู้สูงอายุแบบไม่เลื่อนหน้าจอ (Screen Design for Elderly):**
  - สร้างเอกสาร `docs/software/05-screen-design.md` เพื่อกำหนดสเปกและตารางการเลือกเก็บ/ตัดเนื้อหาสำหรับหน้าจอระบบทั้ง 7 หน้า โดยจำกัดเลย์เอาต์ไว้ที่ความสูง `100dvh` (No-Scroll Viewport Rule) เพื่อขจัดปัญหาความสับสนและข้อผิดพลาดในการเลื่อนจอของผู้เรียนสูงวัย
  - เพิ่มการเชื่อมโยงระบบเอกสารและปรับลำดับหัวข้อใน `docs/index.md`

## 2026-07-05
- **[NEW] จัดทำเอกสารออกแบบรายละเอียดของเกม G6 (design-g6.md):** ร่างสเปกการจำลองหน้าจอ LINE แบบละเอียด (Status bar, Chat header + ป้ายยืนยันตัวตน, ฟองข้อความ, การ์ดลิงก์ Open-Graph, ปุ่ม CTA แบบ Flex Message, Input bar), ชุดสถานการณ์หลอกลวง 3 รูปแบบพร้อม Red Flag Hotspots, ระบบ Hint แบบไม่จับเวลากดดัน, ระบบเฉลย และสเปกทางเทคนิคของ Component `G6LineSimulation.jsx`; เพิ่มลิงก์อ้างอิงจาก `gdd/01-mechanics.md`
- **ปรับปรุงโครงสร้าง แยกมินิเกม G5 แอคชั่นเป็น 2 เกมย่อย (G5 กางโล่ และ G7 กระโดดหลบภัย), จัดทำ Detailed Design, พัฒนาโปรแกรมระบบเกม และสลับรหัสเรื่องย่อยสอดคล้องกัน:**
  - [NEW] **พัฒนาหน้าจอเกม G5 (G5DigitalShield.jsx):** เขียนโค้ดระบบเกมกางโล่สลายสแกนเนอร์สำหรับผู้สูงวัยแบบแอคชั่นเดี่ยว, อนิเมชั่นสโลว์โมชั่นและสโลแกนหยุดคิดถามทำ, หน้าคำแนะนำบวกเมื่อปล่อยฟองหลุดขอบล่าง, และฟังก์ชันส่ง Asynchronous logs เข้าตาราง action_logs
  - **ปรับปรุงความลื่นไหลในการร่วงหล่นของฟองสแกม G5:** แทนที่ logic การอัปเดตตำแหน่ง Y เดิมที่ใช้ setInterval ถี่ๆ ด้วยระบบ Hardware-Accelerated CSS Transitions (`top 8.5s linear` และตรวจจับปลายทางผ่าน `onTransitionEnd`) ปรับปรุงเฟรมเรตให้ลื่นไหล 60fps/120fps บนหน้าจอมือถือทุกเครื่อง และขยายกรอบ Touch target wrapper ให้รองรับพิกัดจิ้มนิ้วกว้างเป็นพิเศษ
  - [NEW] **จัดทำเอกสารออกแบบรายละเอียดของเกม G5 (design-g5.md):** ร่างสเปกรายละเอียดการมีปฏิสัมพันธ์แบบแอคชั่นเดี่ยว, เลย์เอาต์และ UI, รายชื่อข้อความสิ่งเร้า 5 ชุด, อนิเมชั่นสโลแกน และการเชื่อมโยงระบบบันทึกเหตุการณ์ทางเทคนิค
  - ปรับปรุงและแบ่งย่อยเกมใน `gdd/00-concept.md` และ `gdd/01-mechanics.md`:
    - **G5 — หยุด คิด ถาม ทำ (กางโล่กู้ชีพ):** กำหนดให้เหลือเพียง Action เดียว (แตะสอยภัยเพื่อกางโล่) เพื่อให้ง่ายขึ้นสำหรับผู้สูงอายุ และลิงก์ไปหน้าออกแบบรายละเอียดเดี่ยว
    - [NEW] **G7 — วิ่งสู้ภัยไซเบอร์ (กระโดดหลบภัย):** เพิ่มมินิเกมวิ่งกระโดดข้ามอุปสรรคภัยสแกนเนอร์ ควบคุมแบบ Action เดียว (แตะจุดใดก็ได้เพื่อกระโดด)
  - จัดสัดส่วนรหัสเรื่องราวย่อย (User Stories) และไฟล์ให้ตรงตามลำดับ G-numbers และควบรวมฟีเจอร์ "ไม่แน่ใจ" (Unsure Option):
    - ควบรวมรายละเอียดของตัวเลือก "ไม่แน่ใจ" เข้าสู่เรื่องย่อยของเกมประเภท Content-Focused ทุกเกมโดยตรง ได้แก่ `US-GAME-01` (G1), `US-GAME-02` (G2), `US-GAME-03` (G3) และ `US-GAME-04` (G4) และยุบยกเลิกรหัสสำหรับไม่แน่ใจแยกเฉพาะตัวออก
    - **`US-GAME-04` (G4 - แชร์ดีไหม?):** จัดทำเอกสารสำหรับเกมตอบคำถามระดับแชร์ปลอดภัย (Nice / Sprint 06) พร้อมใส่ตัวเลือกไม่แน่ใจ
    - **`US-GAME-05` (G5 - หยุด คิด ถาม ทำ):** จัดทำเอกสารสำหรับเกมแตะกางโล่สลายภัย (Should / Sprint 05)
    - **`US-GAME-06` (G6 - จำลองแชท LINE):** ปรับแก้เรื่องราวย่อยเกมจำลองแชท LINE ให้ตรงกับรหัส G6 (Must / Sprint 02)
    - **`US-GAME-07` (G7 - วิ่งสู้ภัยไซเบอร์):** ปรับแก้เรื่องราวย่อยเกมกระโดดหลบภัยให้ตรงกับรหัส G7 (Should / Sprint 05)
    - [DELETE] ลบไฟล์ `US-GAME-08.md` ดั้งเดิมออก
  - ปรับปรุงการเชื่อมโยงระบบ Agile Backlogs:
    - ปรับปรุง `agile/01-product-backlog.md` เพื่อจัดสรรและเชื่อมโยงไฟล์ `US-GAME-04.md` ถึง `US-GAME-07.md`
    - ปรับปรุงแผนงานใน `agile/02-sprint-planning.md` และ `agile/sprint-backlog/sprint-02.md` ให้เชื่อม G6 เข้ากับ `US-GAME-06`
    - ปรับปรุงแผนงานใน `agile/sprint-backlog/sprint-05.md` เพื่อนำ G5 (`US-GAME-05`) และ G7 (`US-GAME-07`) เข้าสู่เป้าหมายการพัฒนาร่วมกัน
    - ปรับปรุงแผนงานใน `agile/sprint-backlog/sprint-06.md` เพื่อใช้รหัส `US-GAME-04` สำหรับเกมแชร์ดีไหม? G4

## 2026-07-03
- **ปิดงานและย้ายเอกสารแผนงาน Sprint 01 ไปยังโฟลเดอร์เก็บถาวร:**
  - ปรับปรุงสถานะงานย่อยใน `sprint-01.md` ให้เป็นเสร็จสมบูรณ์ `[x]` ทุกหัวข้อ (US-CORE-01 ถึง US-CORE-04)
  - ย้ายเอกสารจาก `docs/agile/sprint-backlog/sprint-01.md` ไปยังโฟลเดอร์เก็บถาวร `docs/agile/sprint-backlog/archives/sprint-01.md`
  - ปรับปรุงสถานะของ User Stories ใน Sprint 01 เป็นเสร็จสมบูรณ์ (`US-CORE-01` ถึง `US-CORE-04` เป็น `✅ Done`) และย้ายไฟล์ไปยัง `docs/agile/user-stories/archives/` เพื่อเก็บถาวร
  - อัปเดตสถานะของ Sprint 01 ใน `02-sprint-planning.md` เป็น **Completed** พร้อมปรับปรุงลิงก์และอ้างอิงให้ถูกต้อง
  - อัปเดตสถานะโครงการใน `index.md` ให้เข้าสู่ Sprint 02 อย่างเป็นทางการ
  - อัปเดตลิงก์พาร์ทใน `01-product-backlog.md` และ `sprint-01.md` ที่จัดเก็บใหม่เพื่อความถูกต้องแม่นยำของระบบเอกสาร
- **สร้างเอกสารรายละเอียด User Story ของ Sprint 02:**
  - แยกรายละเอียด User Story `US-GAME-01.md`, `US-GAME-02.md`, `US-GAME-03.md`, `US-REWARD-01.md`, `US-LEAD-01.md`, `US-UX-01.md`, และ `US-DATA-02.md` ในโฟลเดอร์ `docs/agile/user-stories/` เพื่อระบุรายละเอียด Description, Acceptance Criteria และ Technical Tasks
  - เชื่อมโยงรายละเอียด User Story ใน `docs/agile/01-product-backlog.md` และ `docs/agile/sprint-backlog/sprint-02.md`

## 2026-07-03
- **แยกรายละเอียด Sprint Planning เป็นเอกสารราย Sprint:**
  - สร้างไดเรกทอรี `docs/agile/sprint-backlog/` และสร้างเอกสารราย Sprint: `sprint-01.md` ถึง `sprint-06.md` เพื่อเก็บรายละเอียดเป้าหมาย ขอบเขตงานย่อย แผนเวลา ความเสี่ยง และ DoD ของแต่ละ Sprint
  - อัปเดตตารางและแผนภาพใน `docs/agile/02-sprint-planning.md` เพื่อเชื่อมโยงไปยังแผนงานแต่ละ Sprint
  - อัปเดต `docs/index.md` ให้มีลิงก์เข้าถึง Sprint Backlogs
- **สร้างเอกสารรายละเอียด User Story ของ Sprint 01:**
  - สร้างไดเรกทอรี `docs/agile/user-stories/` และแยกรายละเอียด User Story `US-CORE-01.md`, `US-CORE-02.md`, `US-CORE-03.md`, และ `US-CORE-04.md` เพื่อระบุรายละเอียด Description, Acceptance Criteria และ Technical Tasks
  - เชื่อมโยงรายละเอียด User Story ใน `docs/agile/01-product-backlog.md` และ `docs/agile/sprint-backlog/sprint-01.md`

## 2026-07-03
- **เพิ่มเอกสารโครงสร้างสถาปัตยกรรมและผังระบบ:** 
  - สร้าง `software/02-architecture.md` เพื่ออธิบายโครงสร้างแต่ละเลเยอร์และการไหลของข้อมูล Onboarding และ Event Logging 
  - สร้าง `software/04-application-flow.md` เพื่อแสดง Route และผังการเปลี่ยนหน้าจอที่สอดคล้องกับ User Journey ทั้งกลุ่มผู้นำชุมชนและผู้สูงอายุ
  - แก้ไขฟอร์แมตใน `agile/01-product-backlog.md` และเชื่อมโยงเอกสารทั้งหมดใน `index.md`

## 2026-07-03
- **ยืนยัน Technical Stack:** Vite + React (`vite-plugin-pwa`) / Supabase (Postgres + Edge Functions) / Cloudflare Pages (geolocation ผ่าน `request.cf.*` แทนบริการภายนอก) — อัปเดต `gdd/00-concept.md` (§2 Technical Stack + หมายเหตุ PWA), `software/01-system-design.md` (diagram, subsystem, NFR, Open Decisions), `software/03-data-schema.md` (IP Geolocation Flow), และ `index.md` (ปิดคำถามเปิดเรื่อง stack)

## 2026-07-03
- **ย้ายเอกสาร Requirement ต้นทาง** `Interactive เกม-ระบบ.docx` จาก root ของ repo ไปที่ `docs/wiki/base-requirement/` และอัพเดทลิงก์ใน `index.md`

## 2026-07-03
- **สร้างชุดเอกสารโครงการรุ่นแรก** จากเอกสาร Requirement `Interactive เกม-ระบบ.docx`:
  - `gdd/00-concept.md` — Concept, กลุ่มผู้ใช้ 2 กลุ่ม, สถาปัตยกรรม, นโยบายการนำเสนอเนื้อหาที่สร้างจาก AI
  - `gdd/01-mechanics.md` — Core loop และสเปกเกมย่อย G1–G5
  - `gdd/02-narrative.md` — โครงเนื้อหาหลักสูตรวิดีโอ 2 ชุด (3 Topics + "หยุด คิด ถาม ทำ")
  - `gdd/03-art-direction.md` — UI/UX และ Accessibility สำหรับผู้สูงวัย
  - `gdd/05-user-journey.md` — ข้อเสนอ User Journey สำหรับผู้นำชุมชนและผู้สูงอายุ (ส่วนที่ Requirement ยังไม่ได้ลงรายละเอียด)
  - `software/01-system-design.md` — Subsystem breakdown (Draft)
  - `software/03-data-schema.md` — Data schema + ประเด็น PDPA (Draft)
  - `agile/01-product-backlog.md` — Product backlog (Must 10 / Should 5 / Nice 3)
  - `agile/02-sprint-planning.md` — Roadmap ก.ค.–ต.ค. 2569, Gantt, ความเสี่ยง
  - `index.md` — Project index + คำถามเปิดถึงทีม
