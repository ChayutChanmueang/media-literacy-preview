# คู่มือการบันทึก Log และดึงผลแบบทดสอบ

เอกสารนี้อธิบายการบันทึก Log การใช้งานในโครงการ NAPLAB Media Literacy การจัดเก็บผล Pre-test และ Post-test และวิธีดึงข้อมูลเพื่อวิเคราะห์

## ภาพรวม

ระบบเก็บข้อมูลสองประเภท

- ข้อมูลพฤติกรรมการใช้งานอยู่ใน `public.action_logs`
- ข้อมูลแบบทดสอบเก็บตามประเภทของการทดสอบ

ระบบมีแบบทดสอบสองกลุ่มที่ใช้คนละตาราง

| ระบบ | เส้นทาง | ตารางผลลัพธ์ |
|---|---|---|
| แบบประเมินตนเองในโหมดวิจัย | `/self-assessment/pre` และ `/self-assessment/post` | `self_assessment_submissions` และ `self_assessment_answers` |
| แบบทดสอบแบบปรนัยเดิม | `/pretest` และ `/posttest` | `quiz_attempts` และ `quiz_answers` |

หน้า Admin Data Export รองรับแบบประเมินตนเองของโหมดวิจัย ขณะนี้หน้าเดียวกันยังไม่ส่งออก `quiz_attempts` และ `quiz_answers`

## การไหลของข้อมูล Log

กระบวนการบันทึก Log การใช้งานเป็นดังนี้

```text
โค้ดหน้าจอเรียก loggingService.logEvent()
-> frontend สร้างข้อมูล event
-> POST /api/action-logs
-> route ตรวจสอบ session
-> INSERT ลง public.action_logs
```

ไฟล์หลัก

- `src/services/loggingService.ts`
- `src/services/apiClient.ts`
- `src/app/api/action-logs/route.ts`
- `src/lib/sessionRows.ts`

`loggingService.logEvent()` เพิ่มข้อมูลต่อไปนี้ก่อนส่ง

- `session_id`
- `event_name`
- `page_url`
- `payload`
- `userAgent`
- `screenSize`
- เวลาปัจจุบันใน `created_at`

API ใช้เวลา `NOW()` ตอนบันทึกลงฐานข้อมูล แม้ frontend ส่งเวลา `created_at` ไปด้วย

### ตัวอย่างการบันทึก Event

```ts
loggingService.logEvent("game_complete", {
  lessonId: "topic-1",
  score: 8,
});
```

### Event ที่ควรพบ

| กลุ่ม | Event ตัวอย่าง |
|---|---|
| การเริ่มใช้งาน | `landing_page_view`, `consent_page_view`, `consent_submitted` |
| เนื้อหา | `enter_video`, `play_video`, `video_complete`, `skip_video` |
| เกม | `game_start`, `game_complete`, `answer_question`, `select_response` |
| แบบประเมินตนเอง | `self_assessment_intro_view`, `self_assessment_start`, `self_assessment_sync_rejected` |
| แบบทดสอบปรนัยเดิม | `start_quiz`, `submit_quiz_answer`, `pretest_completed_screen_transition`, `posttest_completed_screen_transition` |
| การจบระบบ | `course_completion_view`, `course_completion_back_home`, `generate_certificate` |

ชื่อ Event ที่ใช้งานจริงต้องยึดค่าที่โค้ดเรียกผ่าน `loggingService.logEvent()`

## การบันทึก Log ขณะออฟไลน์

เมื่อเบราว์เซอร์รายงานว่าออฟไลน์ ระบบเก็บ Log ใน `localStorage`

- ชื่อคีย์: `naplab_ml_offline_logs`
- จำนวนสูงสุด: 500 รายการ
- การส่งซ้ำ: ส่งตามลำดับ FIFO
- จุดส่งซ้ำ: เหตุการณ์ `online` และ 3 วินาทีหลังโหลดหน้า

ระบบลบคิวเก่าออกจาก `localStorage` ก่อนส่งใหม่ หากส่งบางรายการล้มเหลว ระบบจะเก็บเฉพาะรายการที่ล้มเหลวกลับเข้าคิว

Log ที่เกิน 500 รายการจะถูกตัดรายการเก่าสุดออก การตั้งค่านี้หมายความว่า Log การใช้งานระหว่างออฟไลน์นานอาจไม่ครบ

## ตาราง Log หลัก

### `public.sessions`

ใช้ระบุผู้ใช้แต่ละ session และข้อมูลประชากร

คอลัมน์สำคัญ

- `id`
- `created_at`
- `age_range`
- `selected_province`
- `selected_district`
- `selected_sub_district`
- `is_registered`
- ข้อมูลอุปกรณ์

ใช้ `session_id` เชื่อมข้อมูลรายคนระหว่างไฟล์และตาราง

### `public.action_logs`

เก็บ Event การใช้งานแบบหนึ่งแถวต่อหนึ่ง Event

คอลัมน์สำคัญ

- `id`
- `session_id`
- `event_name`
- `page_url`
- `payload`
- `created_at`

`payload` เป็น JSONB ข้อมูลใน payload เปลี่ยนได้ตามชนิดของ Event

### `public.lesson_progress`

เก็บสถานะบทเรียน

คอลัมน์สำคัญ

- `session_id`
- `lesson_id`
- `video_completed_at`
- `game_completed_at`

## แบบประเมินตนเอง Pre-test และ Post-test

โหมดวิจัยใช้แบบประเมินตนเองแทนแบบทดสอบปรนัยเดิม

เส้นทาง

```text
/self-assessment/pre
/self-assessment/post
```

การส่งข้อมูล

```text
selfAssessmentService
-> POST /api/self-assessment
-> self_assessment_submissions
-> self_assessment_answers
```

ไฟล์หลัก

- `src/services/selfAssessmentService.ts`
- `src/app/api/self-assessment/route.ts`
- `src/lib/selfAssessmentStore.ts`
- `src/data/self-assessment-items.json`

### ตารางผลแบบประเมิน

> คำตอบของ `/?code=elderly_research_v1` อยู่ในตาราง `elderly_self_assessment_*` โครงสร้างเดียวกัน (US-CF-63) ดู [03-data-schema](../software/03-data-schema.md)

`self_assessment_submissions` เก็บหนึ่งแถวต่อการกดส่งแบบประเมิน

- `submission_uuid`
- `session_id`
- `phase`: `pre` หรือ `post`
- `item_set`
- `started_at`
- `submitted_at`
- `received_at`
- `is_dev_skip`
- `source`

`self_assessment_answers` เก็บหนึ่งแถวต่อคำตอบ

- `submission_uuid`
- `item_set`
- `item_id`
- `value`: 1 ถึง 5
- `shown_position`

ระบบบล็อกคำตอบซ้ำของผู้ใช้หนึ่ง session หนึ่ง phase สำหรับข้อมูลจาก client ที่ไม่ใช่ `is_dev_skip`

### View สำหรับวิเคราะห์

ฐานข้อมูลมี View ต่อไปนี้

- `self_assessment_primary`: เลือก submission แรกของแต่ละ session และ phase
- `self_assessment_scores`: คำนวณจำนวนข้อ ค่ารวม ค่าเฉลี่ย และ straight-line response
- `self_assessment_pairs`: จับคู่ Pre และ Post ที่ครบถ้วนและใช้ชุดข้อที่เทียบกันได้

## ดึงผลแบบประเมินจากหน้าเว็บ

เข้า **Admin Data Export** บนเว็บโหมดวิจัย แล้วเลือกข้อมูลดังนี้

1. ติ๊ก **แบบประเมินตนเองก่อน/หลังเรียน**
2. ติ๊ก **รวมคำตอบรายข้อ** ถ้าต้องการคะแนน 1 ถึง 5 ของแต่ละข้อ
3. เลือก scope เป็นทั้งระบบหรือ session เดียว
4. กดดาวน์โหลด

ผลลัพธ์อยู่ใน `participants.csv` คอลัมน์สำคัญมีดังนี้

| คอลัมน์ | ความหมาย |
|---|---|
| `sa_pre_total` | คะแนนรวมของ Pre-test |
| `sa_post_total` | คะแนนรวมของ Post-test |
| `sa_diff` | คะแนน Post-test ลบคะแนน Pre-test |
| `sa_has_pair` | มีผล Pre และ Post ที่ครบถ้วนและเทียบกันได้ |
| `sa_pre_submitted_at` | เวลาที่ส่ง Pre-test |
| `sa_post_submitted_at` | เวลาที่ส่ง Post-test |
| `sa_pre_duration_sec` | เวลาที่ใช้ทำ Pre-test |
| `sa_post_duration_sec` | เวลาที่ใช้ทำ Post-test |
| `sa_pre_<nn>` | คำตอบรายข้อของ Pre-test |
| `sa_post_<nn>` | คำตอบรายข้อของ Post-test |

ชุดปัจจุบัน `sa-v1-post` มี 15 ข้อ ส่วนชุดก่อนเรียน `sa-v1` มี 12 ข้อ ตัว `sa_diff` ใช้คะแนนรวมของทั้งชุดก่อนและหลังเมื่อระบบยืนยันว่าชุดหลังมีข้อของชุดก่อนครบและข้อความตรงกัน

### กรองเฉพาะคนที่มีผลคู่

หน้าเว็บซ่อนตัวกรอง `self_assessment_pair_only` และส่งค่า `false` เสมอในขณะนี้

ดึงข้อมูลทั้งหมดจากหน้าเว็บ แล้วกรองใน CSV ดังนี้

```text
sa_has_pair = true
```

ระบบยังไม่เปิด checkbox สำหรับตัวกรอง View `self_assessment_pairs`

## ดึงผลแบบประเมินจาก Terminal

จากโฟลเดอร์ `projects/media-literacy` ตั้งค่า `DATABASE_URL` ใน `.env` แล้วรันสคริปต์

```powershell
node scripts/export/export-self-assessment.cjs --shape=wide --format=csv
```

สามารถเรียกผ่าน analytics runner ได้ โดยผลลัพธ์จะลงใน `docs/analytics/reports-by-date/<Target>/`

```powershell
.\docs\analytics\run_analytics.ps1 `
  -Action AssessmentOnly `
  -Target 2026-11-26 `
  -From 2026-11-01 `
  -To 2026-11-26
```

คำสั่งนี้สร้างไฟล์ผลแบบกว้าง ผลแบบรายข้อ และรายการข้อความคำถาม

หากต้องการผลแบบทดสอบปรนัยเดิม ให้เปลี่ยนเป็น `-Action QuizOnly`

ตัวเลือกที่ใช้บ่อย

```powershell
# หนึ่งแถวต่อหนึ่งคำตอบ
node scripts/export/export-self-assessment.cjs --shape=long --format=csv

# รายการข้อความคำถาม
node scripts/export/export-self-assessment.cjs --shape=items --format=csv

# กรองช่วงเวลา
node scripts/export/export-self-assessment.cjs --shape=wide --from=2026-11-01 --to=2026-11-30

# ระบุไฟล์ปลายทาง
node scripts/export/export-self-assessment.cjs --shape=wide --out=C:\temp\pre-post.csv
```

สคริปต์ไม่รวม `is_dev_skip` และใช้ submission แรกของแต่ละ session และ phase ตามค่าเริ่มต้น

ไฟล์นี้เป็นข้อมูลวิจัย ห้าม commit ไฟล์ export เข้า repository

## แบบทดสอบปรนัยเก่า

แบบทดสอบปรนัยอยู่ในเส้นทาง `/pretest` และ `/posttest`

ตารางที่เกี่ยวข้อง

- `quiz_questions`: ข้อคำถาม
- `quiz_options`: ตัวเลือก
- `quiz_attempts`: คะแนนรวมแต่ละครั้ง
- `quiz_answers`: คำตอบรายข้อ

การส่งผลเริ่มจาก `QuizScreen.tsx`

```text
POST /api/quiz-attempts
-> quiz_attempts
-> POST คำตอบแบบ batch
-> quiz_answers
```

หน้า Admin Data Export ยังไม่รวมข้อมูลจากตารางนี้ ใช้ SQL ใน `docs/analytics/scripts/sql/analytics-queries.sql` หรือ `scripts/analytics/run-analytics.cjs` แทน

ปัจจุบันฐานข้อมูลตาม `docs/supabase-schema.sql` ไม่มี unique constraint สำหรับ `(session_id, test_type)` แต่ API ใช้ `ON CONFLICT (session_id, test_type)` ตรวจว่าฐานข้อมูลจริงมี constraint นี้ก่อนใช้ flow แบบทดสอบปรนัย

## ทดสอบการทำงานของระบบ Log

ทดสอบ Event log ตามลำดับนี้

1. เปิดเว็บและเริ่ม session ใหม่
2. เปิด Developer Tools แล้วดู Console
3. ทำกิจกรรมที่ต้องการทดสอบ เช่น เล่นวิดีโอหรือจบบทเรียน
4. ตรวจข้อความ `[LoggingService] Tracked Event`
5. ตรวจ Network request ไปที่ `/api/action-logs`
6. ตรวจแถวใหม่ใน `public.action_logs`

ตรวจว่าค่าเหล่านี้ตรงกัน

- `session_id`
- `event_name`
- `page_url`
- `payload`
- `created_at`

ทดสอบการออฟไลน์โดยตัดเครือข่าย ทำกิจกรรม แล้วเปิดเครือข่ายอีกครั้ง ตรวจว่าแถวในฐานข้อมูลเกิดตาม Event ที่อยู่ใน `localStorage`

## ทดสอบการดึงข้อมูลจาก repo

ติดตั้ง dependencies ก่อน

```powershell
npm ci
```

รันชุดทดสอบ Data Export

```powershell
npx vitest run src/tests/unit/data-export.test.ts
```

ชุดทดสอบใช้ PGlite และครอบคลุม

- Normal mode และ Research mode
- ข้อมูล Self-assessment
- Pre และ Post แบบครบคู่
- CSV
- Formula injection
- Session scope
- Funnel และ Leaderboard
- Schema migration

การทดสอบนี้ไม่แทนการตรวจ Supabase Auth, Edge Function และฐานข้อมูลจริง

## การตรวจสอบระบบจริง

ต้องมีค่าต่อไปนี้

- `DATABASE_URL`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `APP_MODE`
- `SUPABASE_DB_URL` เมื่อใช้ Edge Function
- บัญชี staff สำหรับหน้า Admin

ตรวจระบบจริงตามลำดับนี้

1. Login ด้วยบัญชี staff
2. เปิด Data Export
3. ตรวจว่า `dbMatchesMode` เป็น `true`
4. Export ข้อมูล Self-assessment
5. เปิด `participants.csv`
6. ตรวจว่า `session_id` เดียวกันเชื่อมข้อมูล Pre และ Post
7. กรอง `sa_has_pair = true`
8. เปรียบจำนวนแถวและคะแนนกับฐานข้อมูล
9. ทดสอบ Export ผ่าน Edge Function
10. ทดสอบ Direct mode ด้วย `DATA_EXPORT_DIRECT=true`

## คำสั่ง SQL ตรวจสอบพื้นฐาน

ตรวจ View สำหรับผลแบบประเมิน

```sql
select to_regclass('public.self_assessment_pairs');
```

ตรวจจำนวน submission ตาม phase

```sql
select phase, count(*) as submissions
from public.self_assessment_submissions
where not is_dev_skip
group by phase
order by phase;
```

ตรวจ session ที่มีผล Pre และ Post ครบคู่

```sql
select count(*) as paired_sessions
from public.self_assessment_pairs;
```

ตรวจจำนวน Event ตามชื่อ

```sql
select event_name, count(*) as event_count
from public.action_logs
group by event_name
order by event_count desc;
```

## ข้อจำกัดที่ต้องรู้ก่อนวิเคราะห์

- หน้า Admin Data Export รองรับ Self-assessment แต่ยังไม่รองรับ `quiz_attempts` และ `quiz_answers`
- ตัวกรองเฉพาะคนที่มีผล Pre และ Post ครบคู่ถูกซ่อนจากหน้าเว็บ
- `self_assessment_pairs` และ View ที่เกี่ยวข้องต้อง deploy ก่อนใช้การกรองแบบคู่
- ข้อมูล leaderboard เก่าอาจไม่มี `session_id`
- Log ออฟไลน์เก็บได้สูงสุด 500 รายการ
- `usage span` เป็นเวลาระหว่าง Event แรกกับ Event สุดท้าย ไม่ใช่เวลาที่ผู้ใช้มีส่วนร่วมจริงทั้งหมด
- `session_id` ระบุ session ของเครื่องหรือเบราว์เซอร์ ไม่ใช่ตัวตนของบุคคล

## แหล่งอ้างอิงใน repository

- `src/services/loggingService.ts`
- `src/services/selfAssessmentService.ts`
- `src/app/api/action-logs/route.ts`
- `src/app/api/self-assessment/route.ts`
- `src/app/api/admin/export/route.ts`
- `src/lib/export/run.ts`
- `src/lib/export/queries.ts`
- `src/lib/export/registry.ts`
- `scripts/export/export-self-assessment.cjs`
- `docs/analytics/scripts/sql/analytics-queries.sql`
- `docs/supabase-schema.sql`
- `docs/software/10-research-pre-post-backend.md`
- `docs/software/12-data-export-page.md`
- `docs/analytics/DATA_EXTRACTION_AND_REPRODUCTION_GUIDE.md`
