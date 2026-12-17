# รู้ทันสื่อ Interactive — Data Schema

**Version:** 2.0 | **Last Updated:** 2026-12-09 (ตรวจกับ `docs/supabase-schema.sql` และโค้ด `0.31.2`)
**สถานะ:** 🟢 ใช้งานจริง — Next.js (TypeScript) + Supabase (PostgreSQL) / เลือกพื้นที่แมนนวลผ่าน UI / route ของผู้เล่นเขียน-อ่านผ่าน **Supabase API (PostgREST + RPC) ด้วย service role** (`src/lib/dataApi.ts`, ดู [13](./13-supabase-api-instead-of-pooler.md)) — `pg` Pool + `DATABASE_URL` เหลือเฉพาะ API เจ้าหน้าที่และสคริปต์ผู้ดูแล

> ℹ️ **การติดตั้ง Schema บน Docker Container:**
> - **Production (Portainer Stack):** แอปเรียก Supabase API ผ่าน `SUPABASE_URL` / `SUPABASE_INTERNAL_URL` + `SUPABASE_SERVICE_ROLE_KEY` (`DATABASE_URL` ใช้เฉพาะหน้าเจ้าหน้าที่บางส่วน) — schema และฟังก์ชัน RPC ติดตั้งด้วย `node scripts/db/migrate-db.cjs` / `node scripts/db/migrate-supabase-api.cjs`
> - **Local Testing (`docker/docker-compose.yml`):** มีตัวเลือกเปิดคอนเทนเนอร์ Postgres 15 local (`media-literacy-db`) ซึ่งจะ mount สคริปต์ [docs/supabase-schema.sql](../supabase-schema.sql) ในโฟลเดอร์ `/docker-entrypoint-initdb.d/` เพื่อรันสร้าง Schema ตารางและคีย์เริ่มต้นให้อัตโนมัติ

## หลักการ (Data Minimization & Privacy-First)

Requirement ระบุให้เก็บ **อายุ** และ **ตำแหน่งที่เปิดเล่นแอป** — ออกแบบให้เก็บน้อยที่สุดที่ตอบโจทย์การประเมินโครงการและสอดคล้องกับ PDPA:

- ❌ ไม่เก็บ: ชื่อจริง-นามสกุล, เบอร์โทร, LINE ID หรือเลขระบุตัวตนทางราชการ
- ✅ เก็บ: ชื่อเล่นที่ผู้ใช้ยินยอมให้แสดงบน Leaderboard, UUID แบบ local ที่ไม่ผูกกับบัญชี, ช่วงอายุ (ไม่ใช่วันเกิด), ตำแหน่งที่ผู้เรียนเลือกเอง (จังหวัด/อำเภอ/ตำบล), ความคืบหน้าการเล่นแบบ anonymous และบันทึกกิจกรรมการกดใช้งาน
- ⚠️ **PDPA:** ต้องมีหน้าขอความยินยอมภาษาง่ายก่อนเก็บ; ผู้ปฏิเสธการแชร์ตำแหน่งต้องใช้งานแอปได้ครบทุกฟีเจอร์ โดยระบบจะบันทึกสถานะยินยอมหรือไม่ยินยอมไว้ด้วย

## ข้อมูลส่วนบุคคลเก็บที่ไหนบ้าง (Personal Data Inventory)

> ตรวจจากโค้ด `0.23.1` และ DB self-host `100.75.225.202` / `100.75.146.233` เมื่อ 2026-10-28 — ใช้ประกอบข้อความหน้า consent (ข้อความเดิมยังใช้ได้ ตามคำตัดสินใน [สเปก 09 ข้อ 9.4](./09-research-pre-post-data-collection.md#94-ความยินยอม-pdpa)) เพิ่มช่องทางเก็บข้อมูลใหม่เมื่อไรต้องอัปเดตตารางนี้

ระบบ **ไม่มีบัญชีผู้ใช้** ทุกอย่างผูกกับ `session_id` (UUID สุ่มฝั่ง client) — ข้อมูลที่ใกล้เคียงข้อมูลส่วนบุคคลมีดังนี้:

| ข้อมูล | เซิร์ฟเวอร์ (DB) | เครื่องผู้ใช้ (cookie / localStorage) | หมายเหตุ |
|---|---|---|---|
| ช่วงอายุ | `sessions.age_range` | `naplab_ml_session` → `ageGroup` | เป็นช่วง ไม่ใช่วันเกิด; แถวที่ log สร้างไว้ก่อน consent เป็น `'unknown'` |
| พื้นที่ (จังหวัด/อำเภอ/ตำบล) | `sessions.selected_district`, `selected_sub_district` | `naplab_ml_session` → `location` | ผู้ใช้เลือกเอง; **จังหวัดไม่ถูกส่งขึ้น DB** (อยู่แค่ในเครื่อง) |
| โหมดแอป / รหัสกลุ่ม (cohort) | `sessions.app_mode`, `sessions.cohort_code` (เพิ่ม 2026-12-06) | คุกกี้ `naplab_ml_app_mode`, `naplab_ml_cohort_code` | ได้จากลิงก์ `/?code=…` หรือ env `APP_MODE` — รหัสกลุ่มกิจกรรม ไม่ใช่ข้อมูลระบุตัวบุคคล |
| สถานะยินยอม | `sessions.location_consent` | `naplab_ml_session` → `consentGiven` | |
| พิกัด GPS | `sessions.gps_latitude`, `gps_longitude` | — | คอลัมน์ยังอยู่แต่ **ไม่มีโค้ดเติมค่า** — ทั้ง 2 DB มี 0 แถวที่ไม่ว่าง |
| ข้อมูลอุปกรณ์ | `sessions.user_agent`, `sessions.device_metadata` (ยี่ห้อ/รุ่นเครื่อง, OS, browser, ความละเอียดจอ); `action_logs.payload.userAgent` / `screenSize` **ทุก event** | `naplab_ml_session` → `deviceMetadata` | ใช้วิเคราะห์ปัญหาบนมือถือ / LINE in-app browser |
| ชื่อเล่นบนกระดานคะแนน | `player_info.name` (เฉพาะเมื่อผู้เล่นกดบันทึกคะแนน) | `naplab_ml_leaderboard_player`, `naplab_ml_local_leaderboard` | ไม่ผูกกับ `session_id`; ผูกกับ `player_uuid` ในเครื่อง |
| ชื่อบนใบประกาศ | `action_logs.payload.name` ของ event `generate_certificate`, `share_certificate_line` | — (อยู่แค่ใน state ของหน้า) | ส่งไปพร้อม log; ทั้ง 2 DB ยังไม่มีแถว ณ 2026-10-28 |
| คำตอบแบบประเมินตนเอง (ทัศนคติ; 3 ตัวเลือก 5/3/1 ตั้งแต่ `sa-v3`, ก่อนหน้านั้น Likert 1–5) | `self_assessment_submissions` / `self_assessment_answers` (เฉพาะ DB โหมดวิจัย `100.75.146.233`); `action_logs` event `self_assessment_*` | `naplab_ml_progress` → `selfAssessment` | ไม่มีถูก/ผิด; ใช้วิเคราะห์ก่อน/หลังเรียน |
| ประวัติการเรียน/การเล่น | `lesson_progress`, `action_logs` | `naplab_ml_progress`, `naplab_ml_offline_logs` (คิว log ที่ยังส่งไม่ได้) | |
| IP address | **ไม่เก็บลง DB** | — | `POST /api/game-results` อ่าน `x-forwarded-for` เป็น key ของ rate limit ในหน่วยความจำ server ชั่วคราวเท่านั้น; log ของ Kong/Supabase ฝั่ง infra อยู่นอกขอบเขตแอป |

**ไม่เก็บเลย:** ชื่อจริง-นามสกุล, เบอร์โทร, LINE ID, อีเมล, เลขบัตรประชาชน

**การเข้าถึง:** ทุกตารางเปิด RLS โดยไม่มี policy (anon/authenticated ผ่าน PostgREST อ่าน/เขียนแถวไม่ได้) — แอปเข้าถึงผ่าน Route Handler ฝั่ง server ด้วย **service role key** (Supabase API, `src/lib/dataApi.ts`) และฟังก์ชัน RPC `SECURITY DEFINER` (`save_self_assessment_submission`, `upsert_lesson_progress`, `get_leaderboard`, `get_action_log_analytics`, `get_self_assessment_status`, `export_page_meta`) — API เจ้าหน้าที่บางตัวยังใช้ `DATABASE_URL`; ตาราง/view `self_assessment_*` REVOKE สิทธิ์ anon/authenticated เพิ่มอีกชั้น

## Entities

```mermaid
erDiagram
    SESSION ||--o{ LESSON_PROGRESS : has
    SESSION ||--o{ ACTION_LOG : performs
    SESSION ||--o{ PAGE_VIEW : accesses
    SESSION ||--o{ QUIZ_ATTEMPT : performs
    GAME_ID ||--o{ PLAYER_INFO : categorizes
    LESSON ||--o{ LESSON_PROGRESS : tracked_by
    QUIZ_ATTEMPT ||--o{ QUIZ_ANSWER : contains
    QUIZ_QUESTION ||--o{ QUIZ_OPTION : has
    QUIZ_QUESTION ||--o{ QUIZ_ANSWER : answered_for
    QUIZ_OPTION ||--o{ QUIZ_ANSWER : selected_in
```

### `sessions`
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | anonymous, สร้างฝั่ง client เก็บใน localStorage และ cookie |
| age_range | text | เช่น `"60-69"` — เลือกจากปุ่มช่วงอายุ |
| role | text | `elder` / `leader` (leader เมื่อเข้าผ่าน facilitator link) |
| location_consent | boolean | สถานะการยินยอมแชร์ตำแหน่ง |
| selected_district | text (nullable) | อำเภอที่ผู้ใช้เลือกเอง |
| selected_sub_district | text (nullable) | ตำบลที่ผู้ใช้เลือกเอง |
| gps_latitude | numeric (nullable) | คอลัมน์เดิม เก็บละติจูด — **UI ปัจจุบันไม่เติมค่านี้แล้ว** (ถอด GPS ตาม [FB-2026-08-18](../agile/feedback/FB-2026-08-18-gps-consent.md)) |
| gps_longitude | numeric (nullable) | คอลัมน์เดิม เก็บลองจิจูด — **UI ปัจจุบันไม่เติมค่านี้แล้ว** |
| user_agent | text | ข้อมูล Browser/Device เพื่อวิเคราะห์ประสิทธิภาพบน Mobile browser / LINE In-App browser |
| created_at | timestamptz | |
| device_metadata | jsonb | ยี่ห้อ/รุ่นเครื่อง, OS, browser, ความละเอียดจอ (ค่าเริ่ม `{}`) |
| app_mode | text, not null, default `'normal'` | `'normal'` / `'research'` — `POST /api/sessions` ใช้ค่าที่ client ส่งมา ถ้าไม่มีใช้คุกกี้โหมด (`getSessionModeFromCookies`) (เพิ่ม 2026-12-06) |
| cohort_code | text (nullable) | รหัสกลุ่ม/รุ่นกิจกรรมจากลิงก์ `/?code=…` (คุกกี้ `naplab_ml_cohort_code`) ใช้แยกข้อมูลแต่ละรอบอบรม (เพิ่ม 2026-12-06) |

> ฐานข้อมูลที่สร้างก่อน 2026-12-06 ต้องรัน `node scripts/db/migrate-db.cjs` เพื่อเพิ่ม `app_mode` / `cohort_code`

### `page_views` (ตารางบันทึกการเข้าถึงหน้าจอและระยะเวลาการเข้าชม)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | |
| session_id | uuid (FK) | อ้างอิงตาราง sessions |
| page_path | text | พาร์ทหน้าจอที่มีการเข้าถึง (เช่น `/lessons` หรือ `/pretest`) |
| referrer | text (nullable) | แหล่งที่มาก่อนหน้า (เช่น `https://line.me/` หรือลิงก์ภายนอก) |
| duration_seconds | integer | ระยะเวลาที่อยู่บนหน้านั้นๆ (หน่วยวินาที, ค่าเริ่มต้น 0) |
| created_at | timestamptz | เวลาที่เริ่มเข้าสู่หน้านี้ |

### `action_logs` (ตารางบันทึกกิจกรรมการกดใช้งานฟังก์ชันต่างๆ ในระบบ)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | |
| session_id | uuid (FK) | อ้างอิงตาราง sessions |
| event_name | text | เช่น `"click_play_video"`, `"click_next_lesson"`, `"toggle_mute"`, `"open_help"`, `"game_start"`, `"game_hint_clicked"`, `"certificate_download"` |
| page_url | text | URL ของหน้าที่เกิดเหตุการณ์ (เช่น `/lesson/t1-mil` หรือ `/game/G1`) |
| payload | jsonb (nullable) | ข้อมูลเสริมเฉพาะเหตุการณ์ (เช่น `{"video_seconds": 12.5}` หรือ `{"hint_id": "h1"}`) |
| created_at | timestamptz | เวลาที่ **server** รับ log (`NOW()` ใน `POST /api/action-logs`) — log ที่ค้างคิวออฟไลน์จะได้เวลาตอนซิงค์ ไม่ใช่เวลาที่เกิดจริง |

### `lesson_progress`
| Field | Type | Notes |
|-------|------|-------|
| session_id | uuid (FK) | |
| lesson_id | text (FK) | |
| video_completed_at | timestamptz | จาก YouTube IFrame API event |
| game_completed_at | timestamptz | ได้ดาวเมื่อ field นี้ไม่ null |

### `game_id` (ทะเบียนเกมที่เปิดใช้บน Leaderboard)
| Field | Type | Notes |
|-------|------|-------|
| gid | varchar (PK) | รหัสเกม เช่น `G13`, `G18`, `G19`, `G20` (G20K ใช้ `G20` ร่วมกัน) |
| name | varchar | ชื่อเกมที่แสดงบนหัวหน้า Leaderboard |
| created_at | timestamptz | วันที่เพิ่มเกมเข้าสู่ registry |

### `player_info` (ประวัติคะแนน Leaderboard)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | รหัสรายการคะแนนแต่ละรอบ สร้างใหม่ทุกครั้งที่บันทึก |
| attempt_uuid | uuid (Unique) | รหัสรอบจาก client สำหรับ idempotency ป้องกัน React Strict Mode/การ retry สร้างคะแนนซ้ำ |
| player_uuid | uuid | UUID ประจำ local player profile; ใช้ไฮไลท์ประวัติของเครื่องปัจจุบัน ไม่ใช่บัญชีหรือหลักฐานยืนยันตัวตน |
| name | varchar | ชื่อเล่นที่ผู้ใช้ยินยอมให้แสดงสาธารณะ ความยาว 1–30 ตัวอักษร |
| gid | varchar (FK) | อ้างอิง `game_id.gid`; ทุก query Leaderboard ต้องกรองด้วย field นี้ |
| score | integer | คะแนนของรอบนั้น ต้องไม่เป็น null และต้องไม่ติดลบ |
| created_at | timestamptz | เวลาที่ server รับและบันทึกคะแนน |

> **ข้อกำหนดก่อนเริ่ม implementation (US-CF-50):** DDL ล่าสุดที่ผู้ใช้จัดเตรียมมี `id`, `name`, `gid`, `score`, `created_at` และ FK ของ `gid` แล้ว แต่ยังต้องเพิ่ม `player_uuid uuid not null` เพื่อแยกตัวผู้เล่นออกจากรหัสรายการคะแนน หากใช้ `id` เป็น UUID ผู้เล่น จะไม่สามารถเก็บ history หลายรอบต่อผู้เล่นได้ นอกจากนี้ต้องปรับ `score` เป็น `not null`, เพิ่ม `check (score >= 0)`, name length constraint และ index `(gid, score desc, created_at asc)`

**พฤติกรรมการเก็บข้อมูล:**
- หนึ่งรอบที่เล่นจบ = หนึ่งแถวใหม่ ไม่ upsert และไม่ deduplicate ด้วยชื่อหรือ `player_uuid`
- ชื่อซ้ำและคะแนนซ้ำเป็นข้อมูล history ที่ยอมรับได้
- หน้า Leaderboard แสดง Top 10 แยกตาม `gid` เท่านั้น ห้ามนำคะแนนต่างเกมมาเรียงรวมกัน
- Browser ห้ามอ่านหรือเขียนตารางโดยตรง; Next.js Route Handler (`POST /api/game-results`, `GET /api/leaderboard` → RPC `get_leaderboard`) เรียก Supabase API ด้วย service role
- เปิด RLS โดยไม่ให้ policy แก่ `anon`/`authenticated`; API ฝั่ง server เป็นผู้ตรวจและบันทึกข้อมูล

**ข้อมูลตั้งต้นใน `game_id`** (ตรงกับ seed ใน `docs/supabase-schema.sql`, 2026-12-09 — กระดานคะแนนที่ใช้งานจริงตอนนี้คือ G13, G18, G19, G20; แถวอื่นเป็น registry สำหรับอนาคต):
```sql
insert into public.game_id (gid, name)
values
  ('G1', 'จริงหรือมั่ว?'),
  ('G2', 'จับสัญญาณมิจ'),
  ('G3', 'AI หรือ คน?'),
  ('G5', 'กางโล่กู้ชีพ'),
  ('G6', 'จำลองแชท LINE'),
  ('G13', 'ต่อไอติมฝึกสมอง'),
  ('G15', 'ลองถามเอไอ'),
  ('G16', 'คิดก่อนโพสต์'),
  ('G17', 'โล่กันโกง'),
  ('G18', 'จำให้ขึ้นใจ'),
  ('G19', 'เรียงผลไม้'),
  ('G20', 'ผักบุ้งลอยฟ้า')
on conflict (gid) do update set name = excluded.name;
```

### `quiz_questions` (ตารางคลังข้อสอบ Pretest / Posttest)
| Field | Type | Notes |
|-------|------|-------|
| id | text (PK) | ตัวระบุคำถาม (เช่น `"pre-q1"`, `"post-q1"`) |
| test_type | text | ประเภทการทดสอบ (`"pretest"` หรือ `"posttest"`) |
| question_text | text | ข้อความโจทย์คำถาม |
| media_url | text (nullable) | ลิงก์ไฟล์สื่อรูปภาพหรือคลิปแนบประกอบ |
| explanation | text (nullable) | ข้อความคำอธิบายเฉลย (แสดงหลังจากตรวจคำตอบทั้งหมดแล้ว) |
| sort_order | integer | ลำดับการเรียงในการแสดงผลแบบทดสอบ |
| created_at | timestamptz | |

### `quiz_options` (ตารางตัวเลือกคำตอบของแต่ละคำถาม)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | |
| question_id | text (FK) | อ้างอิงตาราง quiz_questions |
| option_text | text | ข้อความของตัวเลือกคำตอบ |
| is_correct | boolean | แฟล็กบอกว่าเป็นคำตอบที่ถูกต้องใช่หรือไม่ |
| created_at | timestamptz | |

### `quiz_attempts` (ตารางบันทึกการทำแบบทดสอบแยกแต่ละรอบ)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | |
| session_id | uuid (FK) | อ้างอิงตาราง sessions |
| test_type | text | ประเภทการทดสอบ (`"pretest"` หรือ `"posttest"`) |
| score | integer | คะแนนรวมที่ทำได้ (คำนวณฝั่ง client และ sync ขึ้น backend) |
| completed_at | timestamptz | วันเวลาที่ส่งแบบทดสอบสำเร็จ |
| created_at | timestamptz | วันเวลาที่เริ่มทำแบบทดสอบ |

### `quiz_answers` (ตารางบันทึกการตอบข้อสอบรายข้อของผู้เข้าสอบแต่ละเซสชัน)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid (PK) | |
| attempt_id | uuid (FK) | อ้างอิงตาราง quiz_attempts |
| question_id | text (FK) | อ้างอิงตาราง quiz_questions |
| selected_option_id | uuid (FK) | อ้างอิงตาราง quiz_options ที่ผู้เล่นเลือกตอบ |
| is_correct | boolean | คำตอบนั้นถูกต้องหรือไม่ (ช่วยวิเคราะห์รายข้อความเข้าใจผิด) |
| created_at | timestamptz | วันเวลาที่กดส่งคำตอบ |

### `self_assessment_*` (แบบประเมินตนเองก่อน/หลังเรียน โหมดวิจัย)
ออกแบบและเหตุผลอยู่ที่ [09 — สเปกการเก็บข้อมูลแบบทดสอบก่อน/หลังเรียน ข้อ 5](./09-research-pre-post-data-collection.md#5-ฐานข้อมูล) — DDL ท้าย [`docs/supabase-schema.sql`](../supabase-schema.sql); เขียนผ่าน RPC `save_self_assessment_submission` (`POST /api/self-assessment`)

| ตาราง / view | 1 แถว = |
|---|---|
| `self_assessment_item_sets` | ชุดคำถาม 1 เวอร์ชัน + `item_count` — สาย `elderly_research_v1` ใช้ `sa-v4` (ก่อนเรียน 9 ข้อ `sa4-01`…`sa4-09`) / `sa-v4-post` (หลังเรียน 13 ข้อ เพิ่ม `sa4-10`…`sa4-13`) จาก `src/data/self-assessment-items.json` ตอบ 3 ตัวเลือก; `/?code=research` ใช้ `sa-v2` (13 ข้อ) / `sa-v2-post` (17 ข้อ) 5 ระดับ จาก `self-assessment-items-v2.json`; ชุดที่เลิกใช้ `sa-v3` / `sa-v3-post` (3 ตัวเลือก, `self-assessment-items-v3.json`) และ `sa-v1` / `sa-v1-post` เก็บไว้สำหรับข้อมูลเก่า (`self-assessment-items-v1.json`) |
| `self_assessment_items` | ข้อความคำถาม 1 ข้อในชุด (`item_set`, `item_id`) |
| `self_assessment_submissions` | การกดส่ง 1 ครั้ง (`submission_uuid`, `session_id` → `sessions`, `phase` pre/post, เวลา client/server, dev skip, ที่มา client/backfill) |
| `self_assessment_answers` | คำตอบ 1 ข้อ (`value` 1–5; ชุด `sa-v3*` และ `sa-v4*` มีเฉพาะ 5 ใช่ / 3 ไม่แน่ใจ / 1 ไม่ใช่, `shown_position`) — ตั้งแต่ 2026-12-08 หน้าแบบประเมินแสดงข้อเรียงตามไฟล์ (ไม่สุ่ม) แต่ยังบันทึก `item_order` / `shown_position` เหมือนเดิม |
| view `self_assessment_primary` / `_scores` / `_pairs` | ชุดแรกต่อ phase / คะแนนรวมต่อชุด / คู่ pre↔post ต่อคน |
| `elderly_self_assessment_submissions` / `elderly_self_assessment_answers` | คำตอบของ `/?code=elderly_research_v1` (US-CF-63) คอลัมน์และกติกาเหมือนสองตารางข้างบนทุกอย่าง; สองตารางข้างบนเก็บ `/?code=research` และข้อมูลเดิม ชุดคำถามใช้ร่วมกัน |
| view `elderly_self_assessment_primary` / `_scores` / `_pairs` | เหมือน view ของตารางเดิม แต่อ่านตาราง `elderly_*` |
| view `self_assessment_all_submissions` / `self_assessment_all_answers` | สองสายรวมกัน มี `research_track` (`research` / `elderly_research_v1` / NULL = โหมดปกติ) |
| view `research_session_tracks` | สายของแต่ละ session (`session_id`, `research_track`) ใช้ join กับ `action_logs`, `lesson_progress`, `player_info` เพื่อแยกผลเกมและ event |

### Game content files (JSON, ไม่อยู่ใน DB)
```json
{
  "game_id": "G3",
  "type": "ai-or-not",
  "questions": [
    {
      "id": "g3-q1",
      "media": "img/g3/doctor-ai.webp",
      "is_ai": true,
      "ai_disclosure": "ภาพนี้สร้างโดย AI เพื่อการเรียนรู้",
      "explanation": "สังเกตนิ้วมือและเงาที่ผิดธรรมชาติ",
      "audio": "audio/g3/q1-explain.mp3"
    }
  ]
}
```
> ทุกโจทย์ที่ใช้สื่อ AI ต้องมี field `ai_disclosure` — บังคับตาม[นโยบาย AI Content](../gdd/00-concept.md#5-นโยบายการนำเสนอเนื้อหาที่สร้างจาก-ai-⚠️)

---

## สถาปัตยกรรมด้านการเก็บข้อมูลและการรักษาสภาพผู้ใช้ (Data Architecture & State Preservation)

### 1. การจำ Session/Cookie ในอุปกรณ์ (Cross-Session Persistence)
เนื่องจากกลุ่มเป้าหมายส่วนใหญ่ใช้งานผ่าน **LINE In-App Browser (WebView)** หรือ Mobile Browser อื่นๆ ซึ่งมักประสบปัญหาข้อมูลหายหรือ Session หลุดบ่อยครั้ง (เช่น เมื่อผู้ใช้ล้างแคช, ปิดหน้าต่างแชท, หรือ LINE ล้างหน่วยความจำชั่วคราว) เพื่อแก้ปัญหานี้และจำอายุของผู้เล่นบนเครื่องนั้นๆ ให้ได้นานที่สุด จึงออกแบบระบบรักษาสถานะแบบ **Hybrid Persistence**:

- **กลไกการทำ Persistence:**
  1. เมื่อเริ่มเข้าสู่เว็บแอปพลิเคชัน ฝั่ง Client จะทำการตรวจสอบข้อมูล `session_id` และ `age_range` ทั้งใน `localStorage` และ `Cookies` (ที่ตั้งค่า `Max-Age` เป็น 1 ปี และเปิดใช้งาน `SameSite=Lax`)
  2. หากพบข้อมูลในที่ใดที่หนึ่ง แต่ไม่มีในอีกที่หนึ่ง ระบบจะทำการซิงก์ข้อมูลกลับให้อัตโนมัติ (เช่น หาก LINE ล้าง `localStorage` แต่ `Cookie` ยังอยู่ ระบบจะอ่านค่าจาก Cookie มาเซ็ตกลับลงใน `localStorage`)
  3. หากไม่พบในทั้งสองที่ ระบบจึงจะถือว่าเป็น Session ใหม่ และนำไปสู่หน้ายินยอมเงื่อนไขและเลือกช่วงอายุต่อไป
- **Facilitator Link Helper:** สำหรับกรณีใช้งานในชุมชนผ่านผู้นำชุมชน จะสามารถแชร์ URL ในลักษณะ Deep Link ที่ฝังพารามิเตอร์พื้นที่ (เช่น `?province=ChiangMai&district=Muang`) เพื่อเป็น Fallback ในกรณีที่ระบบตรวจจับพิกัดไม่ได้หรือผู้ใช้ล้างแคชทั้งหมด

### 1.1 Local Player Profile สำหรับ Leaderboard
- เก็บ `{ player_uuid, name }` เป็น object เดียวใน `localStorage` ภายใต้ key ที่กำหนดร่วมกัน เช่น `naplab_ml_leaderboard_player`
- เมื่อเปิด `/lessons/[id]/leaderboard` และพบ object ที่ถูกต้อง ให้ข้ามหน้ากรอกชื่อ; หากไม่พบหรือข้อมูลเสีย ให้แสดงฟอร์มชื่อและสร้าง UUID ใหม่
- UUID นี้แยกจาก primary key `player_info.id`: UUID ผู้เล่นคงเดิมในเครื่อง แต่ `id` ของประวัติคะแนนสร้างใหม่ทุกครั้ง
- การล้างข้อมูลเว็บไซต์หรือเปลี่ยน browser/device จะสร้าง local player profile ใหม่ ซึ่งเป็นข้อจำกัดที่ยอมรับในระบบแบบไม่มีบัญชี

### 2. การจัดการตำแหน่งและข้อมูลพิกัด (PDPA & Geolocation Compliance)
เพื่อความสะดวกในการวิเคราะห์รายพื้นที่โดยไม่ละเมิดสิทธิ์ความเป็นส่วนตัวของผู้ใช้ ระบบให้ผู้เรียนเลือกพื้นที่เอง:

- **การระบุตำแหน่งผ่าน UI (Manual Location Selector):**
  1. **เลือกจังหวัด/อำเภอ/ตำบลเอง:** หน้า Consent มีรายการท้องถิ่น (ครอบคลุมพื้นที่จัดกิจกรรมเป้าหมาย: เชียงใหม่ แพร่ น่าน และตัวเลือกอื่น ๆ) ผู้เรียนเลือกได้ตามที่อยู่ที่ต้องการใช้ เช่น บ้านเกิด หรือที่อยู่ปัจจุบันที่เล่นเกม
  2. **ไม่ดึงพิกัด GPS:** ถอดปุ่ม "ดึงพิกัดจาก GPS" และ Reverse Geocode แล้ว เพราะพิกัดมักไม่ตรง และไม่ตอบโจทย์กรณีที่ผู้เรียนอยากกรอกที่อยู่อื่นที่ไม่ใช่ตำแหน่งเครื่อง — ดู [FB-2026-08-18](../agile/feedback/FB-2026-08-18-gps-consent.md)
  3. **หลักความปลอดภัย:** ระบบไม่มีการจัดเก็บไอพีแอดเดรส (IP Address) พิกัดละติจูด/ลองจิจูดจากเบราว์เซอร์ หรือช่องข้อมูลส่วนตัวของผู้เข้าชมเพื่อตัดความเชื่อมโยงในการเข้าถึงตัวตนที่แท้จริง

---

## Analytics Queries ที่ต้องรองรับ
- **ข้อมูลผู้เล่นแยกตามพื้นที่และช่วงอายุ:** รายงานจำนวนผู้เข้าเรียน (Sessions) แยกตาม จังหวัด/อำเภอ/ตำบล และช่วงอายุของผู้เล่น เพื่อรายงานให้โครงการทราบความครอบคลุม
- **เวลาและจำนวนการกดใช้งานฟังก์ชัน (Event Engagement):** รายงานความถี่และช่วงเวลาเฉลยของเกม, อัตราการกดข้ามวิดีโอ, การเปิดปิดเสียงอ่านโจทย์, หรือดาวน์โหลดใบประกาศ เพื่อระบุปัญหาจุดที่ผู้ใช้ติดขัดหรือหน้าจอที่ไม่มีผู้ใช้งาน
- **อัตราการเรียนจบต่อบท (Funnel Analysis):** สัดส่วนการไหลของกลุ่มผู้ใช้ตั้งแต่เริ่มเข้าหน้าแรก -> ดูวิดีโอจบ -> ทำเกมตอบคำถามสำเร็จในแต่ละบทเรียน
- **โจทย์ที่ตอบผิดมากที่สุด (Error Rate per Question):** สัดส่วนและจำนวนการตอบผิดแยกตามข้อคำถามของเกมเพื่อการเรียนรู้ (G1, G3, G6, G16 …) จาก `action_logs` เพื่อประเมินว่าเรื่องใดที่ผู้สูงอายุยังขาดความเข้าใจ
- **เปรียบเทียบก่อน/หลังเรียน (โหมดวิจัย):** view `self_assessment_pairs` / `_scores` แยกตาม `sessions.cohort_code`

### Analytics API: `GET /api/action-logs`

รองรับหัวข้อ "เวลาและจำนวนการกดใช้งานฟังก์ชัน (Event Engagement)" ด้านบน — ดึงข้อมูลสรุป (aggregate) จากตาราง `action_logs` **ไม่ใช่ raw rows** ถ้าต้องการข้อมูลรายแถวดิบเพื่อวิเคราะห์เพิ่มเอง ให้เพิ่ม endpoint/ฟังก์ชันแยกต่างหาก

**Query params (ทุกตัว optional ใส่ร่วมกันได้):**

| Param | ชนิด | ความหมาย |
|-------|------|----------|
| `from` | ISO date string | กรอง `created_at >= from` |
| `to` | ISO date string | กรอง `created_at <= to` |
| `event_name` | text | กรองเฉพาะ event เดียว เช่น `tap_hotspot` |
| `session_id` | uuid | กรองเฉพาะ session เดียว |

ถ้า `from`/`to` ไม่ใช่วันที่ที่ parse ได้ จะตอบกลับ `400 Bad Request`

**ตัวอย่างเรียกใช้:**
```bash
curl "https://<domain>/api/action-logs?event_name=tap_hotspot&from=2026-07-01&to=2026-07-19"
```

**รูปแบบ Response:**
```json
{
  "totalEvents": 195,
  "byEventName": [{ "event_name": "tap_hotspot", "count": 25 }],
  "byPageUrl": [{ "page_url": "/lessons", "count": 39 }],
  "byDay": [{ "day": "2026-07-19", "count": 195 }]
}
```

**เรียกจากโค้ดฝั่ง server โดยตรง** (ไม่ผ่าน HTTP) ได้ผ่านฟังก์ชัน `getActionLogAnalytics()` ใน `src/lib/analytics.ts` — ใช้ได้เฉพาะไฟล์ที่รันฝั่ง server (Server Component, Route Handler) เท่านั้น เพราะเรียก RPC `get_action_log_analytics` ด้วย service role ผ่าน `src/lib/dataApi.ts`:
```ts
import { getActionLogAnalytics } from "@/lib/analytics";

const stats = await getActionLogAnalytics({ eventName: "certificate_download" });
```

---

## Related Documents
- System: [System Design](./01-system-design.md)
- Architecture: [System Architecture](./02-architecture.md)
- Concept: [Concept & Architecture](../gdd/00-concept.md)
