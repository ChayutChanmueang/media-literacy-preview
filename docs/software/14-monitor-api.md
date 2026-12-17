# 14 — Monitor API (อ่านอย่างเดียว ใช้ token)

**Version:** 0.1 | **Last Updated:** 2026-12-09 | **Owner:** NAPLAB Dev Team
**สถานะ:** 🔍 เขียนและทดสอบบน `development` แล้ว ยังไม่ deploy

เครื่องมือเฝ้าระบบ (`Tools/ml-monitor` ใน repo naplab-ai-assistant) เคยต้องให้คนล็อกอิน `/admin` ใน Chrome แล้วต่อ CDP ดึงข้อมูล
เส้นทางชุดนี้ให้เครื่องมือเรียกด้วย token แทน ไม่ต้องมีคนล็อกอิน และคืนเฉพาะ **ตัวเลขรวม** ไม่มี session id หรือคำตอบรายคน

## 1. การตั้งค่า

- ตัวแปร env `MONITOR_API_TOKEN` ยาวอย่างน้อย 32 ตัวอักษร ใส่ในไฟล์ `.secrets/config/` ของเครื่องแม่ข่าย (ดู AGENTS.md ของ repo naplab-ai-assistant หัวข้อ Symlink / Junction Mapping) **ห้ามใส่ใน repo, image หรือแชท**
- ไม่ตั้งค่า หรือสั้นกว่า 32 ตัวอักษร → ทุกเส้นทางตอบ **404** (ปิดโดยปริยาย)
- สร้างค่า: ใช้สคริปต์ของ repo naplab-ai-assistant `./scripts/naplab.sh gen-monitor-token --env-file camt.env` (สุ่ม token, เขียนลงไฟล์ env ใน `.secrets/config/` และให้เครื่องมือ monitor ใช้ค่าเดียวกัน, ไม่พิมพ์ค่า, `--rotate` เพื่อหมุน)
- หมุน token: `gen-monitor-token --rotate` แล้ว restart container (ค่าเก่าใช้ไม่ได้ทันที)

## 2. การเรียกใช้

`Authorization: Bearer <token>` ทุกคำขอ เป็น `GET` ทั้งหมด

| เส้นทาง | พารามิเตอร์ | คืนอะไร |
|---|---|---|
| `/api/monitor/live` | `windowMinutes` (15/60/360/1440), `appMode`, `cohortCode` | ตัวเลขเหมือนหน้า admin monitor (ไม่มี `recentEvents`) |
| `/api/monitor/db-workload` | — | การเชื่อมต่อ, lock, query ที่ใช้เวลานาน |
| `/api/monitor/usage` | `from`, `to` (ISO, ค่าเริ่มต้น 6 ชม.ล่าสุด, ไม่เกิน 7 วัน), `excludeCohort`, `track` | จำนวน session/event, funnel, ผู้ใช้ active ต่อ 5 นาที, event ยอดนิยม |
| `/api/monitor/self-assessment` | `from`, `to`, `excludeCohort`, `track` | สรุป pre/post รายข้อ, เทียบรายคู่, แยกตามช่วงอายุ/จังหวัด/อำเภอ |

- `excludeCohort=<รหัส>` ตัด session ที่มี `cohort_code` นั้นออก (ใช้ตัดข้อมูลทดสอบ)
- `track=research` หรือ `track=elderly_research_v1` นับเฉพาะสายนั้น (ไม่ใส่ = ทุกสาย ค่าอื่น = 400); `/api/analytics/export` รับพารามิเตอร์เดียวกัน
- `self-assessment` นับเฉพาะแถวที่ `is_dev_skip = false` และส่งตั้งแต่ `from`; ใช้คำตอบแรกต่อ session ต่อชุด (pre/post)
- `self-assessment` สรุปแยกตามชุดคำถาม ไม่รวมสเกล: ค่าหลักคือชุดใหม่สุดที่มีข้อมูลในช่วงนั้น (`itemSet` เช่น `sa-v4`) ชุดเก่ากว่าอยู่ใน `otherSets[]` โครงสร้างเดียวกัน
- กลุ่มที่มี session น้อยกว่า 5 คืนค่าเฉลี่ยเป็น `null` (นับจำนวนยังเห็น) กันการระบุตัวบุคคลจากอำเภอ/ช่วงอายุเล็ก ๆ

## 3. ความปลอดภัย

- เทียบ token แบบ constant-time (SHA-256 + `timingSafeEqual`)
- ผิดเกิน 10 ครั้งใน 1 นาทีจาก client เดียวกัน (ดูจาก `X-Forwarded-For`) → 429 ชั่วคราว นับในหน่วยความจำของ process จึงรีเซ็ตเมื่อ restart และแยกต่อ replica
- ทุกคำขออ่านใน `BEGIN READ ONLY`; ผ่าน `pg` Pool เหมือนหน้า admin
- header `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`
- token รั่ว = คนภายนอกอ่านตัวเลขรวมได้ ไม่ได้ข้อมูลรายคน; ถ้าสงสัยให้หมุน token ทันที
- ข้อจำกัด: ยังไม่จำกัด IP (ทำที่ reverse proxy/Cloudflare ได้ถ้าต้องการ)

## 3.1 `GET /api/action-logs` (ปิดจากสาธารณะแล้ว)

เส้นทางนี้เคยเปิดให้ใครก็อ่านยอดรวมการใช้งานได้ ตั้งแต่ 2026-12-09 ต้องใช้ token เดียวกับ API นี้ **หรือ** ล็อกอิน `/admin` (`src/lib/staffAccess.ts`) ไม่เช่นนั้นตอบ 401 ผู้เล่นใช้แค่ `POST` ซึ่งไม่เปลี่ยน (หน้าเว็บไม่เคยเรียก `GET`)

## 4. โค้ด

- `src/lib/monitorAuth.ts` — ตรวจ token, rate limit
- `src/lib/monitorAggregates.ts` — SQL + `summarizeSelfAssessment` (ฟังก์ชันล้วน)
- `src/lib/monitorRoute.ts` — wrapper read-only, parse ช่วงเวลา
- `src/app/api/monitor/{live,db-workload,usage,self-assessment}/route.ts`
- ทดสอบ: `src/tests/unit/monitor-api.test.ts` (token, สรุปคะแนน, SQL บน PGlite ด้วย schema จริง)
