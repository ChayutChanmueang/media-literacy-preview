# แผนงานย้ายและรวม Stack บน CAMT (Next.js Full-stack + Supabase Self-hosted)

**อ้างอิงไดอะแกรม:**
- สถาปัตยกรรม Before → After: [camt-migration-architecture.drawio](./camt-migration-architecture.drawio) · [PNG](./camt-migration-architecture.png)
- สถาปัตยกรรม 3 โดเมนเดิม & Audit: [ml-3-domains-architecture.drawio](./ml-3-domains-architecture.drawio) · [PNG](./ml-3-domains-architecture.png)
- เปรียบเทียบ Schema & CAMT Additions: [camt-schema-diff.drawio](./camt-schema-diff.drawio) · [PNG](./camt-schema-diff.png)
- แผนงาน 5 Phases (Implementation Roadmap): [camt-implementation-phases.drawio](./camt-implementation-phases.drawio) · [PNG](./camt-implementation-phases.png)
- การเชื่อมต่อ Analytics Pipeline: [camt-analytics-pipeline.drawio](./camt-analytics-pipeline.drawio) · [PNG](./camt-analytics-pipeline.png)
**บริบทเดิม:** [13-supabase-api-instead-of-pooler.md](../../software/13-supabase-api-instead-of-pooler.md)

---

## 1. เป้าหมายและแนวคิด (Before → After)

| ประเด็น | เดิม (Before) | ใหม่บน CAMT (After) |
|---|---|---|
| **ตำแหน่งระบบ** | Next.js รันแยกจาก Supabase Cloud/External (`ml-research-app.kohtnas.com`) | Next.js + Supabase Self-hosted รันบนเครื่อง **CAMT** ใน Docker Network เดียวกัน (`supabase_default`) |
| **ช่องทาง Data Access (API Routes)** | Server เรียก `NEXT_PUBLIC_SUPABASE_URL` อ้อมออก Cloudflare/NAT | Server เรียก `SUPABASE_URL=http://kong:8000` ภายใน Docker Network โดยตรง |
| **สาย Postgres (`DATABASE_URL`)** | ถูกบล็อก (`ETIMEDOUT`) เพราะติด NAT และ Cloudflare Free | ต่อ `db:5432` ภายใน Docker Network ได้โดยตรง |
| **Admin Export (`/api/admin/export`)** | พึ่ง Edge Function `ml_functions` (เคยติด `InvalidWorkerCreation`) | ยิง Postgres ภายใน (`db:5432`) จาก Next.js server โดยตรงได้ |
| **ความปลอดภัย (Browser ↔ DB)** | Browser ไม่คุยกับ Supabase ตรง (ผ่าน `/api/*` เท่านั้น) | คงเดิมทุกประการ `service_role` key อยู่เฉพาะฝั่ง server |

### ภาพรวมสถาปัตยกรรม 3 โดเมนเดิม (บริบทก่อนรวมบน CAMT)

![3-Domain Topology, App Modes & Database Audit](./ml-3-domains-architecture.png)

### แผนภาพการย้ายระบบ (Before → After)

![CAMT Unified Stack, Before and After](./camt-migration-architecture.png)

---

## 2. แผนงานการย้าย (Implementation Plan)

![CAMT Implementation Plan (Phase 1 to Phase 5)](./camt-implementation-phases.png)

### Phase 1: เตรียม Docker Network และ Environment สำหรับ CAMT
- [x] แก้ไข `docker/docker-compose.portainer.yml` และ `docker/docker-compose.yml` ให้ container `media-literacy` เชื่อมเข้า external network `supabase_default`
- [x] เพิ่มตัวแปร `SUPABASE_URL` (ชี้ภายใน `http://kong:8000`) และปรับ `.env.example` ให้มีตัวอย่างการตั้งค่าแบบ CAMT Self-hosted

### Phase 2: ปรับช่องทางการเข้าถึงข้อมูลและระบบสลับโหมดฝั่ง Next.js Server
- [x] ปรับ `src/lib/dataApi.ts` ให้ลำดับการอ่าน URL เป็น `SUPABASE_INTERNAL_URL` → `SUPABASE_URL` → `NEXT_PUBLIC_SUPABASE_URL` (ให้คุยผ่าน `http://kong:8000` ภายใน Docker ก่อน)
- [x] ปรับ `src/lib/adminAuth.ts` (`getSupabaseAuthConfig`) ให้ฝั่ง server Auth (`/admin`) ใช้ internal URL ได้เช่นเดียวกัน โดยไม่กระทบ httpOnly cookies ใน `src/lib/supabase/server.ts`
- [x] ปรับระบบ `APP_MODE` ใน `src/lib/appMode.ts`, `src/proxy.ts` (หรือ middleware) และ `src/components/AppLayout.tsx`:
  - เข้าผ่าน `/` ปกติ → `normal` mode (default)
  - เข้าผ่าน `/?code=research` (หรือรหัสงานที่กำหนดใน `RESEARCH_ACCESS_CODE`) → เซ็ต Cookie (อายุสั้น เช่น 1 วัน / ล้างเมื่อกดเริ่มใหม่) เพื่อเข้า `research` mode ข้ามทุกหน้า (`Pre-test → บทเรียน → Post-test`)
  - เพิ่มแถบสลับโหมดในเมนูด้านซ้ายบน (`AppLayout.tsx`) โดยซ่อนไว้ใต้สิทธิ์เจ้าหน้าที่ (เช่น Staff PIN / `?staff=1`) เพื่อกันผู้สูงอายุกดสลับโหมดเองโดยไม่ตั้งใจ
    - **หมายเหตุพฤติกรรมปัจจุบัน (รอทีมพัฒนายืนยัน flow หน้างาน):** ใน `src/proxy.ts` การเปิด URL ด้วย `?staff=1` จะตั้งค่า cookie `naplab_ml_staff_mode=1` ให้ทันทีโดยยังไม่บังคับกรอก `STAFF_MODE_PIN` (ส่วนตัวแปร `STAFF_MODE_PIN` ใช้ตรวจเฉพาะผ่าน `POST /api/staff/unlock`) — ยังคงพฤติกรรมนี้ไว้ก่อนจนกว่าทีมพัฒนาจะยืนยันว่าหน้างานต้องการให้ `?staff=` บังคับใส่ PIN หรือคงไว้เพื่อความสะดวก
  - ส่งค่า `app_mode` (และ `cohort_code` จากลิงก์) ไปบันทึกใน `sessions` ผ่าน `POST /api/sessions` และ `ensureSession`

### Phase 3: ปรับระบบ Admin Data Export และ Analytics Export API (HTTPS + Secret Key)
- [x] ปรับ `src/app/api/admin/export/route.ts` ให้รองรับการ query ผ่าน `DATABASE_URL` (`db:5432` ใน Docker network) โดยตรงใน Next.js เพื่อตัดการพึ่งพา Edge Function `ml_functions`
- [x] เพิ่ม endpoint `GET /api/analytics/export` ที่ตรวจสิทธิ์ด้วย `Authorization: Bearer <ANALYTICS_EXPORT_KEY>` (ตั้งค่า env หลัง deploy ใน Portainer) เพื่อให้นักวิจัยดึงข้อมูล Pre/Post, Quiz, และ Event Frequency Logs ผ่าน **HTTPS :443** ได้เลยโดยไม่ต้องเปิดพอร์ต 5432 หรือ SSH ผ่านฝ่าย IT

### Phase 4: เตรียมฐานข้อมูลและ Migration บน CAMT Supabase
- [ ] รัน `docs/supabase-schema.sql`, migration เพิ่มคอลัมน์ `sessions.app_mode` / `sessions.cohort_code`, และ `scripts/migrate-supabase-api.cjs` บน Postgres ของ CAMT
- [ ] ตรวจสอบความสอดคล้องของ Secret/Role บน Self-hosted:
  - `PGRST_JWT_SECRET` ของ container `rest` ต้องตรงกับ `JWT_SECRET` ของ Kong
  - รหัสผ่านของ `supabase_read_only_user` ต้องตรงกับ `POSTGRES_PASSWORD`
  - ปิด public sign-up ใน GoTrue (`GOTRUE_DISABLE_SIGNUP=true`) และสร้างบัญชีเจ้าหน้าที่ `/admin` ใน Supabase Studio ของ CAMT
- [ ] Migrate/Seed ข้อมูลตั้งต้น (`game_id`, `quiz_questions`, `quiz_options`, `self_assessment_item_sets`, `self_assessment_items`) และข้อมูลวิจัยเดิม (ถ้ามี)

### Phase 5: ทดสอบและตรวจรับ
- [ ] รัน `npx tsc --noEmit` และ `npm test` (Vitest + PGlite) ให้ผ่านทั้งหมด
- [ ] ทดสอบบน CAMT Portainer:
  - `/api/sessions`, `/api/action-logs`, `/api/game-results`, `/api/leaderboard`
  - `/api/lesson-progress`, `/api/self-assessment`
  - `/admin/login` และดาวน์โหลด CSV/ZIP จาก `/admin/data-export`
- [ ] ทดสอบ Pipeline วิเคราะห์ข้อมูลใน `docs/analytics/`:
  - `run_analytics.ps1 -Action TestDb` เชื่อมต่อฐานข้อมูล CAMT สำเร็จ
  - ดึงผล Pre/Post-Test (`-Action AssessmentOnly` และ `-Action QuizOnly`) และดึง Event Frequency Logs (`-Action RawLogs` / `export-action-logs.cjs`) ได้ครบถ้วน

---

## 3. เปรียบเทียบข้อมูลตาราง: ส่วนที่ตรงกันบน Cloud vs ส่วนที่ทำเพิ่มบน CAMT

![Database Schema Parity & CAMT Self-hosted Additions](./camt-schema-diff.png)

### 3.1 ส่วนที่ตรงกัน (Schema & Logic Parity — ใช้โครงสร้างเดิมทั้งหมด)

โครงสร้างฐานข้อมูลใน `public` schema ([docs/supabase-schema.sql](../../supabase-schema.sql)) ย้ายมาใช้บน CAMT ได้ **100% เหมือนเดิม** ดังนี้:

| หมวดหมู่ | รายชื่อตาราง / ฟังก์ชัน | สถานะบน Cloud | สถานะเมื่อย้ายมา CAMT |
|---|---|---|---|
| **Session & Tracking** | `public.sessions`, `public.page_views`, `public.action_logs` | เปิด RLS, เขียนผ่าน `service_role` | **โครงสร้างหลักตรงกัน** (`sessions` เพิ่ม `app_mode`, `cohort_code` เพื่อแยกรอบวิจัยใน DB เดียวกัน) |
| **ความคืบหน้า & คะแนนเกม** | `public.lesson_progress`, `public.game_id`, `public.player_info` | เปิด RLS, เขียนผ่าน `service_role` | **ตรงกัน 100%** (โครงสร้าง + RLS เดิม) |
| **แบบทดสอบ (Quiz)** | `public.quiz_questions`, `public.quiz_options`, `public.quiz_attempts`, `public.quiz_answers` | เปิด RLS, เขียนผ่าน `service_role` | **ตรงกัน 100%** (โครงสร้าง + RLS เดิม) |
| **แบบประเมินวิจัย (Self-Assessment)** | `public.self_assessment_item_sets`, `public.self_assessment_items`, `public.self_assessment_submissions`, `public.self_assessment_answers` | เปิด RLS, เขียนผ่าน `service_role` | **ตรงกัน 100%** (โครงสร้าง + RLS เดิม) |
| **RPC Functions (6 ฟังก์ชัน)** | `save_self_assessment_submission`, `upsert_lesson_progress`, `get_leaderboard`, `get_action_log_analytics`, `get_self_assessment_status`, `export_page_meta` | รับอาร์กิวเมนต์ `req jsonb` | **ตรงกัน 100%** (ต้องรัน migration ลง DB ใหม่) |
| **ระบบยืนยันตัวตนเจ้าหน้าที่** | `auth.users` (Supabase Auth / GoTrue) | จัดการผ่าน Supabase Auth | **โครงสร้างตรงกัน** (ต้องสร้าง account ใหม่บน CAMT) |

---

### 3.2 ส่วนที่ปรับ / ทำเพิ่มเมื่อย้ายมารวมกันบน CAMT

| ส่วนประกอบ | เดิมบน Cloud | สิ่งที่ทำเพิ่ม / ปรับเปลี่ยนบน CAMT |
|---|---|---|
| **Docker Network** | Container `media-literacy` รันแยกเครือข่าย | เพิ่มการเชื่อมเข้า `supabase_default` network เพื่อให้คุยกับ `kong` และ `db` ภายในได้ |
| **Server-to-Supabase URL** | อ่าน `NEXT_PUBLIC_SUPABASE_URL` วิ่งออกเน็ตสาธารณะ | เพิ่ม `SUPABASE_URL=http://kong:8000` (Internal) และให้ server อ่านค่านี้ก่อน public URL |
| **ช่องทาง Data Export (`/api/admin/export`)** | เรียก Edge Function `ml_functions` ผ่าน HTTPS | เพิ่มทางต่อ `DATABASE_URL` (`db:5432`) โดยตรงจาก Next.js ลดความเสี่ยง `InvalidWorkerCreation` ของ Edge Runtime |
| **การตั้งค่า Self-hosted Auth & Secrets** | Cloud จัดการให้เบื้องหลังอัตโนมัติ | ต้องตรวจ `PGRST_JWT_SECRET == JWT_SECRET`, ตั้งรหัส `supabase_read_only_user`, ปิด public signup และสร้าง user เจ้าหน้าที่ใน Studio เอง |
| **การสำรองและย้ายข้อมูล (Data Migration)** | ข้อมูลอยู่บน Cloud อยู่แล้ว | ต้อง export/import ข้อมูล master (`game_id`, คำถาม/แบบประเมิน) และข้อมูลผู้เล่นเดิม (ถ้าต้องการเก็บต่อเนื่อง) + ตั้ง Persistent Volume ของ Postgres บน CAMT |
| **ตาราง `sessions` & Mode Switch** | ใช้ 1 DB ต่อ 1 โหมด (`APP_MODE` คงที่) ไม่มีคอลัมน์แยกโหมด | เพิ่ม `app_mode` (`normal`/`research`) + `cohort_code` ใน `public.sessions` รองรับเข้าลิงก์ `/?code=...` และปุ่มสลับโหมดเจ้าหน้าที่ในเมนูซ้ายบน |

---

## 4. แผนรองรับการรัน Script วิเคราะห์ข้อมูล (`docs/analytics/`)

![How Analytics Scripts Connect & Extract Data on CAMT](./camt-analytics-pipeline.png)

สคริปต์วิเคราะห์ข้อมูลใน [docs/analytics/](../../analytics/README.md) (สั่งรันผ่าน [run_analytics.ps1](../../analytics/run_analytics.ps1)) ใช้ `pg` เชื่อมต่อตรงผ่าน `DATABASE_URL` เป็นหลัก เมื่อย้ายระบบมารวมบน CAMT ต้องเตรียมช่องทางและขั้นตอนดังนี้:

### 4.1 ช่องทางเชื่อมต่อฐานข้อมูลสำหรับทีมวิเคราะห์ (HTTPS + Secret Key)
เนื่องจาก `dev2.camt.cmu.ac.th` (Portainer CE) เป็นระบบปิดที่ไม่เปิดพอร์ต `5432` หรือ `SSH` ออกภายนอก จึงใช้ **Next.js เป็น Export Gateway ผ่าน HTTPS :443** แทน:
- **Path A — แนะนำ (Script + Secret Key ผ่าน HTTPS :443):**
  1. หลัง deploy บน Portainer ให้ตั้ง env `ANALYTICS_EXPORT_KEY=<random-secret-key>` ใน Stack
  2. บนเครื่องทีมวิจัย ตั้งค่าใน `.env` ของเครื่อง:
     - `ANALYTICS_BASE_URL=https://ageconnect.camt.cmu.ac.th`
     - `ANALYTICS_EXPORT_KEY=<random-secret-key>`
  3. ปรับ `run_analytics.ps1` / `docs/analytics/scripts/*.cjs` ให้เรียก `GET /api/analytics/export` พร้อม Header `Authorization: Bearer $ANALYTICS_EXPORT_KEY` — ฝั่ง Next.js จะ query `db:5432` ภายใน Docker แล้วส่ง CSV/JSON กลับมาให้เครื่องวิจัยสร้างกราฟต่อได้ทันที (**ไม่ต้องติดต่อ IT**)
- **Path B — Web Browser (`/admin/data-export`):** ล็อกอินด้วยบัญชีเจ้าหน้าที่ (Supabase Auth + httpOnly cookie) เพื่อกดดาวน์โหลด CSV/ZIP ผ่าน HTTPS
- **Path C — Direct `pg` (`DATABASE_URL`):** ใช้เฉพาะกรณีรันสคริปต์บนเครื่องที่เข้าถึง Docker/Postgres `:5432` ได้โดยตรง

### 4.2 การดึงข้อมูล Pre-Test / Post-Test เพื่อสรุปผล
1. **แบบประเมินตนเองโหมดวิจัย (`self_assessment_*`):**
   - เข้าใช้งานวันงานผ่าน `https://ageconnect.camt.cmu.ac.th/?code=research` (หรือรหัส cohort ที่กำหนด) เพื่อบันทึก `sessions.app_mode = 'research'` และต้องรัน `scripts/migrate-supabase-api.cjs` ให้ครบก่อน เพื่อไม่ให้ `POST /api/self-assessment` ตอบ 500
   - ตอนวิเคราะห์สามารถกรอง `app_mode = 'research'` (และ `cohort_code`) แยกออกจากผู้ใช้งานทั่วไป (`normal`) ใน DB เดียวกันได้ทันที
   - คำสั่งดึงข้อมูลและจับคู่ Pre/Post รายบุคคล:
     ```powershell
     .\docs\analytics\run_analytics.ps1 -Action AssessmentOnly -Target <ชื่อรอบเช่น_camt_dec> -From 2026-12-01 -To 2026-12-31
     ```
   - ผลลัพธ์ที่ได้ใน `docs/analytics/reports-by-date/<Target>/`:
     - `self_assessment_pre_post_wide.csv` (1 แถวต่อ session พร้อมคะแนน Pre, Post, `has_pair`, `diff_total`)
     - `self_assessment_pre_post_long.csv` (1 แถวต่อคำตอบ)
     - `self_assessment_items.csv` (ข้อความข้อประเมิน)
2. **แบบทดสอบปรนัย (`quiz_questions`, `quiz_options`, `quiz_attempts`, `quiz_answers`):**
   - คำสั่งดึงผลสัมฤทธิ์รายบุคคล (Paired Scores), Item Difficulty และ Distractor Analysis + สร้างกราฟ:
     ```powershell
     .\docs\analytics\run_analytics.ps1 -Action QuizOnly -Target <ชื่อรอบ>
     ```
   - ใช้สคริปต์ `export_quiz_analytics.cjs` และ `generate_quiz_charts.py` สร้างรายงานสรุปผล

### 4.3 การดึงข้อมูล Log ความถี่ของการใช้งานแต่ละ Event
- **แหล่งข้อมูล:** ตาราง `public.action_logs` (`session_id`, `event_name`, `page_url`, `payload`, `created_at`)
- **วิธีดึงข้อมูลดิบ (Raw Logs) เพื่อนับความถี่แยก Event / ช่วงเวลา:**
  - รันผ่าน pipeline: `.\docs\analytics\run_analytics.ps1 -Action RawLogs -Target <ชื่อรอบ>` (เรียก `export_raw_logs.cjs` → `action_logs.csv`)
  - หรือกรองเฉพาะช่วงวันที่และชื่อ event ด้วย:
    ```powershell
    node .\docs\analytics\scripts\export-action-logs.cjs --from 2026-12-01 --to 2026-12-31
    ```
- **วิธีดูสรุปความถี่ Event แบบเร็ว (Aggregated):**
  - เรียกผ่าน `GET /api/action-logs?from=...&to=...` (ทำงานผ่าน RPC `get_action_log_analytics` คืนยอดรวม, ความถี่แยกตาม `event_name`, `page_url`, และรายวัน)
  - หรือรันชุดคำสั่งใน `docs/analytics/scripts/analytics-queries.sql` ผ่าน Supabase Studio ของ CAMT / `psql`
