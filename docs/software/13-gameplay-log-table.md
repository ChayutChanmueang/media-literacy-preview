# Media Literacy — Game Play Log Table

> ตารางสรุปข้อมูลการเล่น/การใช้งานที่โปรเจคเก็บจริง · อัปเดต: 2026-11-21 (หลัง merge `development`), เพิ่มคอลัมน์ `sessions.app_mode` / `cohort_code` และชุดแบบประเมิน `sa-v2` 2026-12-09 · อ้างอิงจาก `docs/supabase-schema.sql`, `src/app/api/*`
> Backend: **Supabase (Postgres)** ผ่าน REST API ของแอป · ผู้ใช้ระบุด้วย anonymous `session_id` (UUID สร้างฝั่ง client)

## 1. ตารางเก็บข้อมูลการเล่น

| Table | ระดับข้อมูล | คอลัมน์สำคัญ | API |
| :--- | :--- | :--- | :--- |
| `sessions` | โปรไฟล์ผู้เล่นต่อ session | id, age_range, role, location_consent, selected_district, selected_sub_district, user_agent, device_metadata (JSONB), app_mode (`normal`\|`research`), cohort_code (จาก `/?code=…`), created_at (gps_* ไม่ใช้แล้ว = NULL) | `POST /api/sessions` |
| `page_views` | การเข้าหน้า | session_id, page_path, referrer, duration_seconds, created_at | `/api/page-views` |
| `action_logs` | event stream พฤติกรรม | session_id, event_name (เช่น skip_video, enter_question, toggle_audio), page_url, payload (JSONB), created_at | `/api/action-logs` |
| `lesson_progress` | ความคืบหน้าบทเรียน | session_id, lesson_id, video_completed_at, game_completed_at | `/api/lesson-progress` |
| `player_info` | ผลเล่นเกม/leaderboard | id, name, gid, score (0–1,000,000), player_uuid, attempt_uuid (unique), created_at | `/api/game-results`, `/api/leaderboard` |
| `game_id` | Reference เกม | gid, name | — |
| `quiz_attempts` | ผลทำแบบทดสอบ | id, session_id, test_type (`pretest`\|`posttest`), score, completed_at | `/api/quiz-attempts` |
| `quiz_answers` | คำตอบรายข้อ | attempt_id, question_id, selected_option_id, is_correct, created_at | `/api/quiz-answers` |
| `quiz_questions`, `quiz_options` | Reference ข้อสอบ | — | — |
| `self_assessment_item_sets` / `self_assessment_items` | Reference แบบประเมิน (`/?code=research` ใช้ `sa-v2` / `sa-v2-post`; `elderly_research_v1` ใช้ `sa-v4` ก่อนเรียน 9 ข้อ / `sa-v4-post` หลังเรียน 13 ข้อ ตอบ 3 ตัวเลือก; ชุดเดิม `sa-v3` / `sa-v3-post` 3 ตัวเลือก, `sa-v2` / `sa-v2-post` 5 ระดับ, `sa-v1` 12 ข้อ / `sa-v1-post` 15 ข้อ) | item_set, item_id, text, sort_order | — |
| `self_assessment_submissions` | การส่งแบบประเมิน pre/post | submission_uuid (PK), session_id, phase (`pre`\|`post`), item_set, started_at, submitted_at, received_at, app_mode (`normal`\|`research`), app_version, is_dev_skip, source (`client`\|`backfill`), client_meta | `/api/self-assessment` |
| `self_assessment_answers` | คำตอบรายข้อ | submission_uuid, item_set, item_id, value (1–5), shown_position | `/api/self-assessment` |

รวม 14 tables ใน schema

## 2. ความสัมพันธ์
`sessions` ← `page_views`, `action_logs`, `lesson_progress`, `quiz_attempts` ← `quiz_answers`

## 3. การดึงข้อมูลออก (Export)
- หน้า `/admin/data-export` (login ด้วย Supabase Auth ไม่มีลิงก์จากแอป) → `/api/admin/export` ส่งออก `.csv`/`.zip` — แบบประเมินเฉพาะโหมดวิจัย, Leaderboard เฉพาะโหมดปกติ
- สถานะ **In QA ยังไม่ได้ทดสอบกับ Supabase จริง** ตาม `12-data-export-page.md`
- 2 โหมด `APP_MODE`: `normal` (DB 202) / `research` (DB 233) ฐานข้อมูลแยกกัน

## 4. ข้อสังเกต
- ครบที่สุดในกลุ่มเกม NapLab: มีทั้ง behavior log, pretest/posttest, self-assessment, leaderboard
- `player_info` ผูกกับ `player_uuid`/`attempt_uuid` ไม่ใช่ `session_id` — การ join กับ sessions ต้องทำผ่านฝั่งแอป
- รายละเอียดการวิจัย pre/post ดู `09-research-pre-post-data-collection.md` และ `10-research-pre-post-backend.md`
- `sessions` ไม่เก็บเพศ (ตัดออกตามมติ D1) และไม่มีจังหวัด (อยู่ใน payload ของ event `consent_submitted`)
