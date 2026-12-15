# รายงานสรุปการพัฒนาและทดสอบระบบ CAMT Unified Stack (Next.js + Supabase Self-hosted)

**วันที่จัดทำ:** 7 ธันวาคม 2569  
**แผนงานอ้างอิง:** [camt-unified-stack-plan.md](./camt-unified-stack-plan.md) · [supabase-single-entry-setup.md](../../wiki/deploy-camt/supabase-single-entry-setup.md)  
**Branch เป้าหมาย:** `audit` → เตรียม Merge เข้า `main` เพื่อ deploy บน Portainer (`https://dev2.camt.cmu.ac.th/`, Stack ID `80`)

---

## 1. สรุปสิ่งที่พัฒนาและปรับปรุง

| หมวดงาน | รายละเอียดสิ่งที่ทำ | ไฟล์หลักที่เกี่ยวข้อง |
|---|---|---|
| **Docker & Network** | เชื่อม container แอปเข้า external network `supabase_default` และเพิ่ม runtime env (`SUPABASE_URL`, `SUPABASE_INTERNAL_URL`, `RESEARCH_ACCESS_CODE`, `STAFF_MODE_PIN`, `ANALYTICS_EXPORT_KEY`) | `docker/docker-compose.portainer.yml`, `docker/docker-compose.yml`, `.env.example` |
| **Internal Gateway & Single-Entry Proxy** | ให้ฝั่งเซิร์ฟเวอร์เรียก Supabase ผ่าน `SUPABASE_INTERNAL_URL` → `SUPABASE_URL` (`http://kong:8000`) ก่อนออก public URL และเพิ่ม rewrite เฉพาะ `/supabase/auth/v1` กับ `/supabase/rest/v1` | `src/lib/dataApi.ts`, `src/lib/adminAuth.ts`, `next.config.ts` |
| **โหมดวิจัยผ่านลิงก์ & สิทธิ์เจ้าหน้าที่** | รองรับเข้าใช้งานผ่าน `/?code=research` (เซ็ต cookie `naplab_ml_app_mode=research` และ `naplab_ml_cohort_code`), ปุ่มสลับโหมดสำหรับเจ้าหน้าที่ (`?staff=1` / `POST /api/staff/unlock`), และบันทึก `app_mode` + `cohort_code` ลง `public.sessions` | `src/lib/appMode.ts`, `src/proxy.ts`, `src/components/AppLayout.tsx`, `src/app/api/sessions/route.ts`, `src/app/api/staff/unlock/route.ts` |
| **Database Schema & Migration** | เพิ่มคอลัมน์ `app_mode` (`normal` / `research`) และ `cohort_code` ใน `public.sessions` พร้อม migration แบบ idempotent | `docs/supabase-schema.sql`, `scripts/migrate-db.cjs` |
| **Admin Data Export & Analytics API** | ปรับ `POST /api/admin/export` ให้ query ตรงผ่าน `DATABASE_URL` (`BEGIN READ ONLY`) เมื่อกำหนดค่าไว้ (คง Edge Function เป็น fallback) และเพิ่ม `GET /api/analytics/export` ตรวจสิทธิ์ด้วย Bearer token (`ANALYTICS_EXPORT_KEY`) | `src/app/api/admin/export/route.ts`, `src/app/api/analytics/export/route.ts`, `docs/analytics/scripts/export-action-logs.cjs` |
| **หน้ากราฟติดตามการใช้งานเรียลไทม์ (`/admin/monitor`)** | เพิ่มแดชบอร์ดสำหรับเจ้าหน้าที่แสดง KPI, กราฟแท่งตามช่วงเวลา, กราฟ Top 8 Events, ตาราง Mode/Cohort และ Event ล่าสุด 12 รายการ รีเฟรชอัตโนมัติทุก 5 วินาที | `src/app/admin/monitor/page.tsx`, `src/app/api/admin/monitor/route.ts`, `src/components/admin/LiveMonitorDashboard.tsx`, `src/lib/adminMonitor.ts` |
| **เครื่องมือแอดมินผ่าน Portainer Console** | เพิ่ม CLI `scripts/staff-admin.mjs` (แพ็กเข้า `docker/Dockerfile` แล้ว) สำหรับจัดการบัญชีเจ้าหน้าที่ (`users:list`, `users:create`, `users:passwd`, `users:delete`), ตรวจ/รัน migration DB (`db:status`, `db:migrate`), และดู/ล้างข้อมูลทดสอบ (`sessions:summary`, `sessions:purge-test`) | `scripts/staff-admin.mjs`, `docker/Dockerfile`, `docs/wiki/deploy-camt/supabase-single-entry-setup.md` |
| **GitLab CI/CD → Portainer API** | แก้ `.node` template เป็น `npm install --legacy-peer-deps` ให้ตรง `Dockerfile` และเพิ่มการ deploy ผ่าน Portainer REST API (`X-API-Key`, `pullImage: true`) คู่กับ webhook เดิม | `.gitlab-ci.yml`, `docs/wiki/deploy-camt/gitlab-ci-variables.md` |

> **หมายเหตุที่รอดูแลต่อ:** พฤติกรรม `?staff=1` ใน `src/proxy.ts` ปัจจุบันปลดล็อกโหมดเจ้าหน้าที่ใน drawer ได้ทันทีโดยยังไม่บังคับกรอก `STAFF_MODE_PIN` (PIN ใช้ตรวจใน `POST /api/staff/unlock`) — บันทึกไว้ใน [camt-unified-stack-plan.md](./camt-unified-stack-plan.md#L48) เพื่อรอทีมพัฒนายืนยัน flow หน้างาน

---

## 2. ผลการทดสอบทั้งหมด (Verified)

### 2.1 Typecheck & Unit Tests (Vitest + PGlite)
- `npx tsc --noEmit`: ผ่าน (exit code `0`)
- ชุดทดสอบ Unit & PGlite ใหม่ที่เพิ่มเข้ามา:
  - `src/tests/unit/appMode.test.ts` (16 tests) — URL precedence, cookie `/?code=research`, `?staff=1`, `POST /api/staff/unlock`
  - `src/tests/unit/analytics-export.test.ts` (13 tests) — Bearer auth, CSV/JSON export, `POST /api/admin/export` direct Postgres path
  - `src/tests/unit/admin-monitor.test.ts` (3 tests) — `GET /api/admin/monitor` auth และ aggregation บน PGlite
  - `src/tests/unit/staff-admin-script.test.ts` (4 tests) — CLI parsing, snippet, PGlite `db:status` / `sessions:purge-test`

### 2.2 ทดสอบ Full-Stack บน Docker ร่วมกับ Supabase Self-hosted
ทดสอบรัน `media-literacy` ร่วมกับชุด Supabase Self-hosted (`supabase-db`, `supabase-rest`, `supabase-auth`, `supabase-envoy`/`kong`, `supabase-meta`, `supabase-studio`) บน network `supabase_default`:
- ตรวจข้อมูลพื้นฐานใน `supabase-db`: `game_id` = 12, `self_assessment_item_sets` = 2, `self_assessment_items` = 27, คอลัมน์ `sessions.app_mode`/`cohort_code` ครบ, 6 RPCs ครบ *(หมายเหตุ: `quiz_questions`/`quiz_options` = 0 ใน schema เปล่า หากใช้โหมดปกติที่ `/pretest`–`/posttest` ต้องรัน `scripts/db-init.cjs` เพิ่ม)*
- ทดสอบ Single-Entry Proxy & Security Hardening: `/supabase/auth/v1/health` → `200`, `POST /supabase/auth/v1/signup` → `422 signup_disabled`
- ทดสอบ `scripts/staff-admin.mjs` (`users:list`, `users:create`, `users:passwd`, `users:delete`) ยิงจริงผ่าน GoTrue Admin API สำเร็จครบ

### 2.3 Smoke Test จำลองผู้ใช้ไม่ระบุตัวตน 10 คน (Research Mode: Pre-test → บทเรียน → Post-test)
จำลองผู้ใช้งานไม่ระบุตัวตนเข้าผ่าน `/?code=research` จำนวน **10 คน** ทำแบบทดสอบก่อนเรียน (`sa-v1`, 12 ข้อ) → เรียนและเล่นเกมครบ 3 บท (`topic-1`, `topic-6`, `topic-3`) → ทำแบบทดสอบหลังเรียน (`sa-v1-post`, 15 ข้อ) พร้อมเปิดหน้า `/admin/monitor` ดูกราฟอัปเดตสดทุก 5 วินาที:
- ผลลัพธ์ใน `supabase-db`: `self_assessment_submissions (pre)` = **10**, `self_assessment_submissions (post)` = **10**, `lesson_progress` = **30**, `action_logs` = **106**, `sessions (research)` = **14** (รวม 4 session จากการตรวจ browser flow ก่อนหน้า)
- Browser console errors: `0` | HTTP >= 400 errors: `0`

---

## 3. ภาพประกอบและ GIF จากการทดสอบจริง

### 3.1 การทำงานของหน้า `/admin/monitor` แบบเรียลไทม์ (GIF)
![Realtime Admin Monitor GIF](./evidence/admin-monitor-realtime.gif)

### 3.2 ภาพหน้า `/admin/monitor` และ `/admin/data-export` หลังครบ 10 ผู้ใช้
| หน้าติดตามเรียลไทม์ (`/admin/monitor`) | หน้าส่งออกข้อมูล (`/admin/data-export`) |
|---|---|
| ![Admin Monitor](./evidence/admin-monitor-full.png) | ![Admin Data Export](./evidence/admin-data-export.png) |

### 3.3 เส้นทางผู้ใช้งานโหมดวิจัย (`/?code=research`, จอมือถือ `390×844`)
| 1. หน้าแรก (`0.31.2 (research)`) | 2. เลือกช่วงอายุ (`/consent`) | 3. ที่อยู่ + PDPA (`/consent/location`) | 4. ก่อนเรียน (`/self-assessment/pre`) | 5. เมนู Drawer |
|---|---|---|---|---|
| ![Landing](./evidence/01-landing-research.png) | ![Consent Age](./evidence/02-consent-age.png) | ![Consent Location](./evidence/03-consent-location.png) | ![Pre-test](./evidence/04-self-assessment-pre.png) | ![Drawer](./evidence/05-drawer-research.png) |

---

## 4. ขั้นตอนก่อนส่งขึ้นระบบหลักจริง (`main` → CAMT Portainer)

1. Merge `audit` → `main` บน GitLab เพื่อ build Docker image ที่มี `/admin/monitor` และ `scripts/staff-admin.mjs` ล่าสุด
2. บน CAMT Portainer Stack `80`: อัปเดต Compose ตาม `docker/docker-compose.portainer.yml`, อัปโหลด env จากไฟล์จริง, และกด `deploy:production`
3. รัน `node scripts/staff-admin.mjs db:migrate` และ `db:status` ใน Portainer Console ของ container แอป (และ `users:create` สร้างบัญชีเจ้าหน้าที่จริง)
