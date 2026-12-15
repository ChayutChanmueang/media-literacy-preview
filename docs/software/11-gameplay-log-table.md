# Media Literacy — Game Play Log Table (ฉบับเก่า)

> ⚠️ **ฉบับเก่า — ใช้ [13 — Gameplay Log Table](./13-gameplay-log-table.md) แทน** (ทำเครื่องหมาย 2026-12-09) ไฟล์นี้กับไฟล์ 13 เขียนวันเดียวกัน (2026-11-21) ไฟล์ 13 เป็นฉบับหลัง merge `development` ที่ละเอียดกว่า (แยกตาราง `self_assessment_*` รายคอลัมน์ + หัวข้อการดึงข้อมูลออก) เทียบแล้วยังไม่พบเนื้อหาที่มีเฉพาะในไฟล์นี้ แต่ **เก็บไว้ก่อนเพื่อไม่ให้ข้อมูลสำคัญหาย** — ถ้าจะลบ ให้เทียบกับไฟล์ 13 อีกครั้ง และไม่ต้องแก้ไฟล์นี้ให้ตรงโค้ดอีก

> ตารางสรุปข้อมูลการเล่น/การใช้งานที่โปรเจคเก็บจริง · อัปเดต: 2026-11-21 · อ้างอิงจาก `docs/supabase-schema.sql`, `src/services/apiClient.ts`
> Backend: **Supabase (Postgres)** ผ่าน REST API ของแอป · ผู้ใช้ระบุด้วย anonymous `session_id` (UUID สร้างฝั่ง client)

## 1. ตารางเก็บข้อมูลการเล่น

| Table | ระดับข้อมูล | คอลัมน์สำคัญ | API |
| :--- | :--- | :--- | :--- |
| `sessions` | โปรไฟล์ผู้เล่นต่อ session | id, age_range, role, location_consent, selected_district, selected_sub_district, user_agent, device_metadata (JSONB), created_at (gps_* ไม่ใช้แล้ว = NULL) | `POST /api/sessions` |
| `page_views` | การเข้าหน้า | session_id, page_path, referrer, duration_seconds, created_at | `/api/page-views` |
| `action_logs` | event stream พฤติกรรม | session_id, event_name (เช่น skip_video, enter_question, toggle_audio), page_url, payload (JSONB), created_at | `/api/action-logs` |
| `lesson_progress` | ความคืบหน้าบทเรียน | session_id, lesson_id, video_completed_at, game_completed_at | `/api/lesson-progress` |
| `player_info` | ผลเล่นเกม/leaderboard | id, name, gid, score (0–1,000,000), player_uuid, attempt_uuid (unique), created_at | `/api/game-results`, `/api/leaderboard` |
| `game_id` | Reference เกม | gid, name | — |
| `quiz_attempts` | ผลทำแบบทดสอบ | id, session_id, test_type (`pretest`\|`posttest`), score, completed_at | `/api/quiz-attempts` |
| `quiz_answers` | คำตอบรายข้อ | attempt_id, question_id, selected_option_id, is_correct, created_at | `/api/quiz-answers` |
| `quiz_questions`, `quiz_options` | Reference ข้อสอบ | — | — |
| `self_assessment_item_sets/items/submissions/answers` | แบบประเมินตนเอง pre/post | ดู `09-research-pre-post-data-collection.md` | — |

รวม 14 tables ใน schema

## 2. ความสัมพันธ์
`sessions` ← `page_views`, `action_logs`, `lesson_progress`, `quiz_attempts` ← `quiz_answers`

## 3. ข้อสังเกต
- ครบที่สุดในกลุ่มเกม NapLab: มีทั้ง behavior log, pretest/posttest, self-assessment, leaderboard
- `player_info` ผูกกับ `player_uuid`/`attempt_uuid` ไม่ใช่ `session_id` — การ join กับ sessions ต้องทำผ่านฝั่งแอป
- รายละเอียดการวิจัย pre/post ดู `09-` และ `10-research-pre-post-backend.md`
