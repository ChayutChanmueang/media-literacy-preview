# 13 — เลิกให้เว็บต่อ Postgres ตรง แล้วเรียก Supabase API ทาง HTTPS

**Version:** 0.3 | **Last Updated:** 2026-12-04 | **Owner:** NAPLAB Dev Team
**สถานะ:** เขียนตารางได้แล้วบน `https://ml-research-app.kohtnas.com` เมื่อ 2026-12-04 (`POST /api/action-logs` ตอบ 201) ฟังก์ชัน RPC ทั้งหกยังไม่ได้ติดตั้ง จึงทำให้แบบประเมินและความคืบหน้าบทเรียนตอบ 500

หน้าจอและ URL ที่เบราว์เซอร์เรียกไม่เปลี่ยน คนเล่นไม่ต้องติดตั้งอะไรเพิ่ม

---

## 1. ทำไมต้องเปลี่ยน

เว็บที่ผู้เล่นเปิดอยู่ใช้ HTTPS พอร์ต 443 ผ่าน Cloudflare อยู่แล้ว ก่อนหน้านี้เซิร์ฟเวอร์ของเว็บบันทึก session, log และคะแนนด้วยไลบรารี `pg` ผ่าน `DATABASE_URL` ซึ่งเป็นสาย Postgres ไปที่ pooler

เครือข่ายมหาวิทยาลัยออกอินเทอร์เน็ตได้แค่ IPv4 เครื่องฐานข้อมูลรับสาย IPv4 เข้าไม่ได้เพราะอยู่หลัง NAT และ Cloudflare แผน Free ส่งได้แค่เว็บ ไม่ส่งสาย Postgres ดังนั้น `DATABASE_URL` ที่ชี้ชื่อหลัง Cloudflare ต่อไม่ถึง (error `ETIMEDOUT` ที่ `POST /api/action-logs`)

Supabase API เป็นเว็บ พอร์ต 443 โฮสต์ `https://ml-research-app.kohtnas.com` ถึงได้แล้ว: `GET /auth/v1/health` ตอบ 200 (GoTrue v2.186.0) เมื่อ 2026-12-04

---

## 2. สิ่งที่ตรวจบนโฮสต์จริงเมื่อ 2026-12-04

1. **คีย์ใช้ได้เมื่อ PostgREST ถือ secret ชุดเดียวกับที่เซ็นคีย์** anon key และ service role key เป็น JWT แบบ HS256 ที่เซ็นด้วย `JWT_SECRET` ของสแตกนั้น Kong รับคีย์นี้แล้ว แต่ container `rest` เคยตั้ง `PGRST_JWT_SECRET` เป็นค่าอื่นที่ยาวเท่ากัน จึงตอบ 401 `PGRST301` (`No suitable key or wrong key type`) ที่ `ensureSession` หลังตั้ง `PGRST_JWT_SECRET` ให้ตรงกับ `JWT_SECRET` แล้ว `GET /rest/v1/game_id` ตอบ 200 และ `POST /api/action-logs` ตอบ 201
2. **ตารางเปิด row level security แต่ใน `docs/supabase-schema.sql` ไม่มี policy** บทบาท anon เขียนหรืออ่านตารางเหล่านี้ผ่าน API ไม่ได้ เซิร์ฟเวอร์ต้องเรียกด้วย service role key และคีย์นี้ห้ามใส่ในตัวแปรที่ขึ้นต้น `NEXT_PUBLIC_` เพราะจะหลุดไปที่เบราว์เซอร์
3. **ฟังก์ชัน RPC ทั้งหกยังไม่อยู่ใน schema cache** `POST /api/self-assessment` ตอบ 500 เพราะหา `save_self_assessment_submission(req)` ไม่เจอ และ `POST /api/lesson-progress` ตอบ 500 เพราะหา `upsert_lesson_progress(req)` ไม่เจอ ต้องรัน `node scripts/db/migrate-supabase-api.cjs` บนฐานข้อมูลของสแตกนี้ก่อน แล้วให้ PostgREST โหลด schema ใหม่ ความคืบหน้าเกมที่ส่งไม่สำเร็จถูกเก็บในเครื่องผู้เล่น ส่วนคำตอบแบบประเมินรอบที่เจอ 500 ไม่ได้ลงฐานข้อมูล
4. **Studio MCP** ที่เส้นทาง `/mcp` อ่านตารางได้เมื่อ role `supabase_read_only_user` มีรหัสผ่านเดียวกับ `POSTGRES_PASSWORD` ถ้า role นี้ยังไม่มีรหัสผ่าน เครื่องมืออย่าง `list_tables` จะขึ้น `password authentication failed`

การดาวน์โหลดไฟล์เจ้าหน้าที่ยังพึ่ง Edge Function `ml_functions` รอบนี้ไม่ได้ยิงซ้ำ จุดที่เคยบูตไม่ขึ้น (`InvalidWorkerCreation`) จึงยังไม่ถือว่าแก้แล้ว

---

## 3. สิ่งที่ผู้ใช้เห็น — ไม่เปลี่ยน

- เบราว์เซอร์ยังเรียก route เดิมของเว็บ (`/api/sessions`, `/api/action-logs`, `/api/game-results` และอื่นในตารางข้อ 4) ไม่ได้ยิง Supabase จากเครื่องผู้เล่น
- รูปแบบ JSON ที่ส่งเข้าและที่ตอบกลับคงเดิม รวมคิวออฟไลน์และปุ่มลองใหม่บนกระดานคะแนน
- การจำกัดความถี่การส่งคะแนนยังอยู่ในโปรเซสของ Next.js
- สคริปต์ใน `scripts/` ที่ผู้ดูแลรันเอง (migrate, backfill, export csv) ยังใช้ `DATABASE_URL` เพราะเป็นคำสั่งสร้างตารางหรือดึงข้อมูลก้อนใหญ่จากเครื่องที่ต่อฐานข้อมูลได้ ไม่ได้อยู่ในแอปที่ผู้เล่นเปิด

---

## 4. Route ของเว็บที่เลิกใช้ `pg`

โค้ดลงแล้ว route เหล่านี้เรียก Supabase API ด้วย service role จากเซิร์ฟเวอร์ ไม่เปิด `pg.Pool`

### 4.1 เรียกตารางผ่าน API ได้ตรง ไม่ต้องสร้างฟังก์ชันใหม่

| Route | สิ่งที่ SQL ทำวันนี้ | หลังเปลี่ยน |
|---|---|---|
| `POST /api/sessions` | upsert แถว `sessions` ตาม `id` | upsert ตาราง `sessions` |
| `POST /api/action-logs` | สร้างแถว session ถ้าว่าง แล้ว insert `action_logs` | สองคำขอเรียงกัน เหมือนลำดับในโค้ดปัจจุบัน |
| `POST /api/page-views` | แบบเดียวกับ action log | แบบเดียวกัน |
| `POST /api/quiz-attempts` | upsert ตาม `(session_id, test_type)` แล้วทับคะแนนกับเวลาที่ทำเสร็จ | upsert |
| `POST /api/quiz-answers` | insert ทีละข้อ หรือเป็นชุด | insert หนึ่งหรือหลายแถว |
| `GET /api/quiz-questions` | อ่านคำถามตาม `test_type` แล้วอ่านตัวเลือก | สองครั้งของการ select แล้วประกอบในเซิร์ฟเวอร์เหมือนเดิม |
| `GET /api/leaderboard/games` | อ่าน `gid, name` จาก `game_id` | select ตามรายการ gid |
| `GET /api/self-assessment` | อ่านว่า session นี้ทำ pre/post แล้วหรือยัง ไม่นับแถว dev-skip | RPC `get_self_assessment_status` เพื่อให้เทสต์บน PGlite กับ route ใช้ทางเดียวกัน |
| `POST /api/game-results` | สร้างแถว session ถ้ามี `session_id` แล้ว insert `player_info` ถ้า `attempt_uuid` ซ้ำให้ตอบว่าซ้ำโดยไม่เขียนทับ ค่า `session_link` เป็น `exact` เมื่อมี session | สองคำขอ ค่า `session_link` คำนวณในเซิร์ฟเวอร์ก่อนส่ง การกันแถวซ้ำใช้โหมด ignore duplicates |

`ensureSessionRow` ใน `src/lib/sessionRows.ts` ถูกใช้ร่วมกันหลาย route จะกลายเป็นการ upsert ที่ไม่ทับแถวเดิม ถ้าแถวนั้นมีอยู่แล้ว

### 4.2 ต้องเพิ่มฟังก์ชันในฐานข้อมูล แล้วเรียกผ่าน API เดียวกัน

PostgREST ทำธุรกรรมหลายคำสั่ง ฟังก์ชันหน้าต่าง และการรวมกลุ่มแบบที่ SQL พวกนี้ใช้ไม่ได้ในการยิงตารางตรง ฟังก์ชันอยู่ในการ migrate ของ `docs/supabase-schema.sql` และถูกเรียกเป็น RPC

| ฟังก์ชันใหม่ | ใช้โดย | เหตุผลที่ต้องเป็นฟังก์ชัน |
|---|---|---|
| `save_self_assessment_submission` | `POST /api/self-assessment` ผ่าน `src/lib/selfAssessmentStore.ts` | วันนี้เปิดธุรกรรมเดียว: สร้าง session, insert แบบประเมิน ถ้า `submission_uuid` หรือเฟสซ้ำให้ rollback ทั้งก้อน แล้ว insert คำตอบด้วย `unnest` ห้ามมีแถวคำตอบโดยไม่มีแถวแบบประเมิน |
| `upsert_lesson_progress` | `POST /api/lesson-progress` | วันนี้ใช้ `COALESCE` เพื่อไม่ให้เวลาที่ดูวิดีโอจบหรือเวลาที่เล่นเกมจบถูกลบทับด้วยค่าว่าง เมื่ออีกฝั่งยังไม่มีค่า การอัปเดตนี้ต้องเกิดในคำสั่งเดียว |
| `get_leaderboard` | `GET /api/leaderboard` | จัดอันดับด้วย `DENSE_RANK()` ทั้งเกม แล้วตัด top N และหาอันดับของผู้เล่นปัจจุบันแม้ไม่อยู่ใน top N ลำดับเรียงคะแนนมากไปน้อย เวลาส่งเก่าไปใหม่ |
| `get_action_log_analytics` | `GET /api/action-logs` ผ่าน `src/lib/analytics.ts` | นับทั้งหมด แล้วจัดกลุ่มตามชื่อเหตุการณ์, ตามหน้า, และตามวัน (`date_trunc`) พร้อมตัวกรองช่วงเวลา |
| `get_self_assessment_status` | `GET /api/self-assessment` | คืน `{ pre, post }` โดยไม่นับแถว dev-skip อยู่ในฟังก์ชันเดียวกับที่เทสต์เรียก |
| `export_page_meta` | หน้า `/admin/data-export` (`src/app/admin/data-export/page.tsx`) | นับ session, นับ event, ตรวจว่ามีตารางแบบประเมินและคอลัมน์ `player_info.session_id` และนับคะแนนที่ยังไม่มี session |

ผลที่ฟังก์ชันเหล่านี้คืนต้องตรงกับ JSON ที่ route ส่งให้อยู่แล้ว แต่ละฟังก์ชันรับอาร์กิวเมนต์ `jsonb` ตัวเดียวชื่อ `req` ห้ามตั้งชื่อ `payload` เพราะตาราง `action_logs` มีคอลัมน์ชื่อนี้อยู่แล้ว ฟังก์ชันภาษา SQL จะอ่านคอลัมน์แทนค่าที่ส่งเข้าไป ตัวกรองของ `get_action_log_analytics` เคยไม่ทำงานด้วยเหตุนี้

เทสต์ `src/tests/unit/supabase-api.test.ts` เรียกฟังก์ชันความคืบหน้าบทเรียน กระดานคะแนน สถิติ และตัวเลขหน้า export บน PGlite แบบประเมินใช้ `src/tests/unit/self-assessment-api.test.ts` ทั้งสองไฟล์ไม่ต้องมีเครือข่าย

### 4.3 หน้าดึงข้อมูลเจ้าหน้าที่

| ส่วน | วันนี้ | หลังเปลี่ยน |
|---|---|---|
| เปิดหน้า `/admin` | เดิมต้องมี `DATABASE_URL` พร้อมกับ URL และ anon key | เปิดเมื่อมี URL, anon key และ `SUPABASE_SERVICE_ROLE_KEY` |
| ตัวเลขบนฟอร์ม | เดิมเป็น `pg` ผ่าน `readCounts` / `readDbFacts` | RPC `export_page_meta` |
| กดดาวน์โหลด | เดิมมีทางอ่าน `DATABASE_URL` ในโปรเซสเว็บเมื่อ `DATA_EXPORT_DIRECT=true` | เรียก Edge Function `ml_functions` ทาง HTTPS ทางเดียว |
| ล็อกอินเจ้าหน้าที่ | ใช้ URL ของ Supabase อยู่แล้ว | ไม่เปลี่ยน |

ฟังก์ชัน `ml_functions` รันในเครื่อง Supabase จึงต่อ Postgres ในเครื่องนั้นได้ ไม่ได้ต่อจากมหาวิทยาลัย ต้อง deploy ให้บูตได้ก่อน (ดูข้อ 2)

---

## 5. ไฟล์ที่ลงแล้ว

- `src/lib/dataApi.ts` — เรียก API ด้วย service role และในเทสต์เรียกฟังก์ชัน SQL บน PGlite
- `src/lib/database.ts` — ยังอยู่ให้สคริปต์และเทสต์ตรวจ connection string route ของเว็บไม่ import แล้ว
- `src/lib/sessionRows.ts` — เหลือ `isUuid` การสร้างแถว session ย้ายไป `ensureSession` ใน `dataApi`
- `src/lib/selfAssessmentStore.ts`, `src/lib/analytics.ts`, `src/lib/adminAuth.ts`
- route ในข้อ 4, `src/app/admin/data-export/page.tsx`, `src/app/api/admin/export/route.ts`
- `docs/supabase-schema.sql` และ `scripts/db/migrate-supabase-api.cjs` — หกฟังก์ชันในข้อ 4.2 อาร์กิวเมนต์ชื่อ `req`
- `src/tests/unit/supabase-api.test.ts` และ `src/tests/unit/self-assessment-api.test.ts`
- `.env.example`, `docker/docker-compose.yml`, `docker/docker-compose.portainer.yml`, `docker/docker-compose.dev.yml` — ส่ง `SUPABASE_SERVICE_ROLE_KEY` เข้า container `DATABASE_URL` ยังถูกส่งต่อเพื่อสคริปต์ผู้ดูแล แต่โปรเซสเว็บไม่เปิดสายนี้

---

## 6. สิ่งที่จงใจไม่เปลี่ยนในงานนี้

- สคริปต์ผู้ดูแล: `scripts/db/migrate-db.cjs`, `migrate-data-export.cjs`, `migrate-self-assessment.cjs`, `backfill-*.cjs`, `export_*.cjs`, `export-*.cjs`, `db-init.cjs`, `test-db.cjs`, `run-analytics.cjs` ยังรับ `DATABASE_URL` และรันจากเครื่องที่เปิดสาย Postgres ได้
- คำสั่ง SQL ของไฟล์ export (`src/lib/export/queries.ts`) ยังเป็นตัวที่ Edge Function ใช้ ไม่ได้ย้ายไปให้เบราว์เซอร์เรียก
- นโยบาย RLS ไม่ได้เปิดให้ anon เขียนข้อมูลวิจัย ผู้เล่นยังไม่ถือคีย์ที่ข้าม RLS ได้
