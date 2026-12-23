# Hand-off: เตรียมฐานข้อมูล CAMT ให้ลิงก์ `elderly_research_v1` (2026-12-17)

เป้าหมาย: ลิงก์ <https://ageconnect.camt.cmu.ac.th/?code=elderly_research_v1> ขึ้นระบบจริงแล้ว (0.33.0 deploy 15:55 น., 0.33.1 ตามมา) แต่โค้ดสายนี้เขียนคำตอบแบบประเมินลงตารางใหม่ `elderly_self_assessment_*` ซึ่ง **ต้องสร้างในฐานข้อมูล CAMT ก่อน** ([FB-2026-12-17](../feedback/FB-2026-12-17-elderly-research-v1.md) สถานะ "รอรัน SQL บนฐานข้อมูลจริง") งานนี้ต้องทำจากเครื่องที่ต่อ VPN และ Portainer ของ CAMT ได้

เขียนโดย: ML Media Literacy (OpenBot) สั่งโดย นพพล · ไม่ได้แตะฐานข้อมูลหรือ Portainer จริง

## สถานะ ณ ตอนส่งงาน

| เรื่อง | สถานะ | หลักฐาน |
|---|---|---|
| เว็บจริง | 0.33.0 `f5404579` (`/api/health` 15:55 น.) — `main` มี 0.33.1 `e45900e` แล้ว | pipeline #226 ผ่านทุก job รวมขั้นตรวจท้าย `deploy:camt` |
| SQL `elderly-research-v1.sql` บน CAMT | **ยังไม่ยืนยันว่ารันแล้ว** (เอกสาร FB ยังเขียนว่ารออยู่) | — |
| ลิงก์ `?code=elderly_research_v1` | เปิดหน้าได้ (HTTP 200) ยังไม่ได้ทดสอบส่งคำตอบจริง | `curl` 15:56 น. |
| `/?code=research` | กลับเป็นพฤติกรรม 0.32.5 ใช้ตารางเดิม ไม่ต้องรอ SQL | changelog 0.33.0 (US-CF-61) |

## ขั้นต่อไป (ทำตามลำดับ)

1. **เปิด VPN ของ CMU** แล้วตรวจว่าเครื่องเรียก `dev2.camt.cmu.ac.th` ได้ ใช้ไฟล์ env ใน `.secrets/config/` (ห้ามพิมพ์ค่าออกมา) ดู [cloud-to-camt-migration](../../wiki/deploy-camt/cloud-to-camt-migration.md) — สคริปต์ใช้ SOCKS ของ `cmu-vpn-proxy` (`127.0.0.1:1080`) เป็นค่าเริ่มต้น ถ้าเครื่องต่อ Portainer ได้ตรง (เช่น Windows ที่ต่อ VPN ทั้งเครื่อง) ให้เติม `--no-proxy` ทุกคำสั่ง
2. **ตรวจว่าตารางมีแล้วหรือยัง (อ่านอย่างเดียว)**
   `node scripts/db/camt-portainer.cjs check`
   - บรรทัด `elderly submissions|N` ออกมา = ตารางมีแล้ว ข้ามไปข้อ 5
   - `psql failed ... relation "public.elderly_self_assessment_submissions" does not exist` = ยังไม่มี ทำข้อ 3–4
3. **ซ้อมรัน (dry run, ROLLBACK อัตโนมัติ)**
   `node scripts/db/camt-portainer.cjs schema --file docs/sql/elderly-research-v1.sql` ต้องได้ `dry run passed (rc 0)`
4. **รันจริง (ต้องให้ผู้มีอำนาจยืนยันก่อน)**
   `node scripts/db/camt-portainer.cjs schema --file docs/sql/elderly-research-v1.sql --commit`
   - สคริปต์สำรอง `pg_dump` ไว้ที่ `~/ml-migration/backups/camt-before-schema-<เวลา>.dump` ก่อน แล้วรันใน transaction เดียว
   - SQL นี้เพิ่มตาราง/วิว/ชุดคำถาม `sa-v3`, `sa-v4` และแทนที่ฟังก์ชัน `save_self_assessment_submission`, `get_self_assessment_status` ไม่แก้หรือลบข้อมูลในตารางเดิม รันซ้ำได้
   - ทางสำรองถ้า Portainer ไม่ให้ exec: `node scripts/db/migrate-self-assessment.cjs --elderly --print` แล้ววางในคอนโซล `psql` ของ container `db` ใน Portainer
5. **ตรวจหลังรัน**: รัน `check` ซ้ำ ต้องเห็น `elderly submissions|0` (หรือมากกว่า)
6. **ทดสอบจริงบนมือถือใน LINE**: เปิดลิงก์ `elderly_research_v1` ด้วย cohort ทดสอบ เดินครบ ยินยอม → ก่อนเรียน 9 ข้อ → เกม 5 เกม → หลังเรียน 13 ข้อ แล้วตรวจ `/api/monitor/self-assessment?track=...` หรือ `/admin/data-export` ว่าคำตอบเข้าตาราง elderly; บันทึก session ทดสอบไว้ให้ตัดออกจากการวิเคราะห์ (แบบ `zz-test-*`)
7. **Edge Function `ml_functions`** (`supabase/functions/ml_functions/read-database/actions.ts` เปลี่ยนใน 0.33.0): ตรวจว่า CAMT ใช้อยู่หรือไม่ ถ้าใช้ให้ deploy ตาม [deploy-supabase-function](../../wiki/deploy-supabase-function.md)
8. บันทึกผลลง `docs/changelog.md` และ log โปรเจคใน `naplab-ai-assistant/Studio/01_Projects/[ML]-Media-Literacy/log.md` แล้วแก้สถานะใน FB-2026-12-17

## งานที่รวมเข้า `development` ใน commit นี้ (ผ่านการทดสอบแล้ว)

| Branch | งาน | ผลทดสอบ |
|---|---|---|
| `fix/monitor-allfive` (`75a2aab`) | Monitor: `allFive` / `straightLine` = 0 เมื่อยังไม่มีข้อร่วมให้เทียบ (เช่น มีแต่ pre) | QA Tester 11/11 ผ่าน; หลังรวม `monitor-api.test.ts` 12/12 ผ่าน (แก้ conflict โดยเก็บเทสทั้งสองฝั่ง), `tsc --noEmit` ผ่าน |

**ไม่ได้รวม:**
- `audit` (`a8b45de`, `0e9a6e9`: CI/Docker hardening + เอกสาร secrets) — QA ไม่ผ่าน: `npm ci` ล้มเพราะ lockfile ไม่ตรง (ดูปัญหาข้อ 1)
- `preview/senior-ux-layer-a` — ระบุว่า NOT FOR RELEASE

## ปัญหาค้าง (พบจากการทดสอบวันนี้)

1. **`package-lock.json` ไม่ตรงกับ `package.json` ทุก branch** (`Missing: @emnapi/runtime@1.11.3`, `@emnapi/core@1.11.3`) — `npm ci` ล้มทั้งบน `audit` (CI #224/#225) และ `development` (npm 11.20 ในเครื่อง) ส่วน CI ของ `main` ยังผ่านเพราะยังไม่ใช้ `npm ci` ต้องสร้าง lockfile ใหม่ด้วย npm เวอร์ชันเดียวกับ CI ก่อนรวม `audit`
2. **เน็ตหลุดตอนส่งแบบประเมินข้อสุดท้ายแล้วหน้าเป็น `chrome-error`** แทนที่จะไปหน้า complete (e2e `self-assessment.spec.ts` "offline submit moves on…", QA Tester ทำซ้ำได้บน `npm run dev`) — ยังไม่รู้ว่าเกิดบน production build/`main` ด้วยหรือไม่ เสี่ยงข้อมูลวิจัย ควรตรวจก่อนกิจกรรมถัดไป
3. **ปุ่มเปิด/ปิดเมนู ☰ เล็กกว่า 48px** (41×41 และ 39×39 px บนจอ 360×640) ขัดกฎ touch target ใน `AGENTS.md`
4. Unit test บน **Node 26** ล้ม 53 ข้อ (8 ไฟล์) เพราะ `localStorage` ในตัวของ Node ชนกับ jsdom (`--localstorage-file was not provided`) ไม่เกี่ยวกับโค้ด ให้รันเทสด้วย Node 24 เหมือน CI
5. `allFive` นับคนที่ตอบ 5 ทุกข้อ ซึ่งในชุด 3 ตัวเลือก (`sa-v3`/`sa-v4`, ค่า 1/3/5) หมายถึงตอบ "ใช่" ทุกข้อ ควรตรวจว่าหน้า Monitor อธิบายความหมายถูก
