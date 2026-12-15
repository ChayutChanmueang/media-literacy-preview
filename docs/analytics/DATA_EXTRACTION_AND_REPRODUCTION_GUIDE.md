# 📖 คู่มือกระบวนการดึงข้อมูลและการทำซ้ำ (Data Extraction & Reproduction Guide)

เอกสารฉบับนี้อธิบาย **สถาปัตยกรรมข้อมูล (Data Architecture)**, **กระบวนการดึงข้อมูล (Data Extraction / ETL)**, **การประมวลผลทางสถิติ (Data Processing & Filtering)** และ **ขั้นตอนการรันคำสั่งเพื่อทำซ้ำ (Step-by-Step Reproduction)** สำหรับระบบวิเคราะห์ข้อมูลผู้ใช้งาน (Analytics & Action Logs) ของโครงการ **NAPLAB Media Literacy (รู้ทันสื่อ Interactive)**

---

## 📑 สารบัญ
1. [ภาพรวมสถาปัตยกรรมข้อมูล (Data Flow Architecture)](#1-ภาพรวมสถาปัตยกรรมข้อมูล-data-flow-architecture)
2. [โครงสร้างตารางข้อมูลในระบบ (Database Schema & Key Entities)](#2-โครงสร้างตารางข้อมูลในระบบ-database-schema--key-entities)
3. [เครื่องมือและสคริปต์ทั้งหมด (Available Scripts & Tools)](#3-เครื่องมือและสคริปต์ทั้งหมด-available-scripts--tools)
4. [กระบวนการดึงข้อมูลและการวิเคราะห์ (Data Extraction Workflow)](#4-กระบวนการดึงข้อมูลและการวิเคราะห์-data-extraction-workflow)
5. [คู่มือขั้นตอนการทำซ้ำ (Step-by-Step Reproduction)](#5-คู่มือขั้นตอนการทำซ้ำ-step-by-step-reproduction)
   - [กรณีที่ 1: การอัปเดตข้อมูลภาพรวมระบบทั้งหมด (Cumulative Snapshot)](#กรณีที่-1-การอัปเดตข้อมูลภาพรวมระบบทั้งหมด-cumulative-snapshot)
   - [กรณีที่ 2: การวิเคราะห์เฉพาะรอบกิจกรรมลงพื้นที่ (Field Test / Workshop Session)](#กรณีที่-2-การวิเคราะห์เฉพาะรอบกิจกรรมลงพื้นที่-field-test--workshop-session)
   - [กรณีที่ 3: การคัดกรองเฉพาะผู้เข้าอบรมจริง (Training Cohort Filtering)](#กรณีที่-3-การคัดกรองเฉพาะผู้เข้าอบรมจริง-training-cohort-filtering)
6. [ข้อควรระวังและเทคนิคการจัดการข้อมูล (Best Practices & Gotchas)](#6-ข้อควรระวังและเทคนิคการจัดการข้อมูล-best-practices--gotchas)

---

## 1. ภาพรวมสถาปัตยกรรมข้อมูล (Data Flow Architecture)

การจัดเก็บและการดึงข้อมูลสถิติของโครงการดำเนินการผ่าน 3 ชั้นหลัก (Layers):

```mermaid
flowchart TD
    subgraph ClientLayer ["1. Frontend Client (Mobile / LINE WebApp)"]
        UI["User Interaction\n(ดูคลิป / เล่นเกม / ตอบแบบสอบถาม)"]
        Tracker["tracker.ts\n(Event Logger)"]
        UI --> Tracker
    end

    subgraph BackendLayer ["2. Supabase Cloud (PostgreSQL DB)"]
        APILog["/api/action-logs\n(Ingestion Endpoint)"]
        DB_Sessions[("public.sessions\n(Device & Demographics)")]
        DB_Logs[("public.action_logs\n(Raw Event Streams)")]
        DB_Progress[("public.lesson_progress\n(Completion Status)")]
        DB_Leaderboard[("public.player_info\n(Mini-game Scores)")]
        
        Tracker -->|POST JSON| APILog
        APILog --> DB_Sessions
        APILog --> DB_Logs
        APILog --> DB_Progress
        APILog --> DB_Leaderboard
    end

    subgraph AnalyticsLayer ["3. Analytics & Export Pipeline (Local Scripts)"]
        ExportNode["Node.js Scripts\n(export_all_analytics.cjs\nexport_sep19_csvs.cjs)"]
        PythonPlot["Python Scripts\n(generate_unique_user_charts.py\ngenerate_aug19_analytics.py)"]
        OutputDocs["docs/analytics/\n(.json, .csv, .png, .md, .docx, .pdf)"]
        
        DB_Sessions -->|DATABASE_URL| ExportNode
        DB_Logs -->|DATABASE_URL| ExportNode
        DB_Progress -->|DATABASE_URL| ExportNode
        DB_Leaderboard -->|DATABASE_URL| ExportNode
        ExportNode --> OutputDocs
        OutputDocs --> PythonPlot
        PythonPlot --> OutputDocs
    end
```

---

## 2. โครงสร้างตารางข้อมูลในระบบ (Database Schema & Key Entities)

ข้อมูลที่ถูกนำมาประมวลผลถูกจัดเก็บอยู่ใน Supabase PostgreSQL ประกอบด้วยตารางหลักดังนี้:

| ชื่อตาราง | หน้าที่และข้อมูลที่จัดเก็บ | ฟิลด์สำคัญที่ใช้ในการวิเคราะห์ |
|---|---|---|
| `public.sessions` | ข้อมูล Session ของอุปกรณ์และผู้ใช้ | `id`, `created_at`, `age_range`, `selected_district`, `device_metadata` (OS, Browser, Screen Size, LINE WebView) |
| `public.action_logs` | บันทึกทุก Event ที่เกิดขึ้นแบบ Time-series (Granular Events) | `id`, `session_id`, `event_name`, `page_url`, `payload` (JSONB), `created_at` (UTC) |
| `public.lesson_progress` | สถานะการผ่านบทเรียนและมินิเกมแต่ละหมวด | `session_id`, `lesson_id` (`topic-1`, `topic-3`, `topic-6`), `video_completed_at`, `game_completed_at` |
| `public.player_info` | ข้อมูลคะแนนบน Leaderboard ของมินิเกม | `id`, `player_uuid`, `attempt_uuid`, `name` (ชื่อเล่น), `gid`, `score`, `created_at` |
| `public.game_id` | Master ข้อมูลเกม | `gid`, `name` (เช่น G13 เกมต่อไอติม) |
| `public.quiz_questions` | ข้อมูลข้อสอบ Pre-test และ Post-test | `id`, `test_type` ('pretest'/'posttest'), `question_text`, `sort_order` |
| `public.quiz_options` | ตัวเลือกคำตอบของข้อสอบ | `id`, `question_id`, `option_text`, `is_correct` |
| `public.quiz_attempts` | บันทึกการทำแบบทดสอบและคะแนนราย Session | `id`, `session_id`, `test_type`, `score`, `completed_at` |
| `public.quiz_answers` | บันทึกคำตอบรายข้อของผู้เรียน | `id`, `attempt_id`, `question_id`, `selected_option_id`, `is_correct` |

### รายการ Event สำคัญใน `action_logs`
- **Navigation & Consent**: `landing_page_view`, `consent_page_view`, `consent_submitted` (เก็บ `age_range`, `province`, `district`, `sub_district` ใน payload), `lessons_dashboard_view`
- **Video Engagement**: `play_video`, `enter_video`, `video_complete`, `video_auto_advance`, `video_slow_load_shown`, `skip_video`
- **Minigames**: `game_start`, `game_complete`, `scoop_catch`, `bomb_dodge` (G1/G13), `enter_scenario`, `select_response` (G6 LINE Chat), `answer_question` (G3)
- **Pre/Post-Test**: `pretest_completed_screen_transition`, `posttest_completed_screen_transition`, `start_quiz`, `submit_quiz_answer`
- **Funnel Completion**: `course_completion_view`, `course_completion_back_home`, `generate_certificate`

---

## 3. เครื่องมือและสคริปต์ทั้งหมด (Available Scripts & Tools)

สคริปต์สำหรับการ Export และประมวลผลอยู่ที่โฟลเดอร์ `projects/media-literacy/docs/analytics/scripts/`:

| หมวดหมู่ | สคริปต์ | ฟังก์ชันการทำงาน | ผลลัพธ์ (Output) |
|---|---|---|---|
| **Raw Export** | `export_raw_logs.cjs` | ดึง Raw Action Logs ทั้งหมดเป็นไฟล์ CSV เดี่ยว | `docs/analytics/reports-by-date/<folder>/action_logs.csv` |
| **Domain CSVs** | `export_domain_csvs.cjs` | Query แยก 4 Domains หลัก พร้อมแปลงภาษาไทย + UTF-8 BOM สำหรับเปิดใน Excel | `docs/analytics/reports-by-date/<folder>/domain1..4_*.csv` |
| **Quiz Analytics** | `export_quiz_analytics.cjs` | ส่งออกข้อมูลสถิติ Pre-test/Post-test, Paired Scores, Item Difficulty, Distractor Analysis | `docs/analytics/reports-by-date/<folder>/domain5_*.csv`, `quiz_evaluation_data.json` |
| **Aggregated JSON** | `export_all_analytics.cjs` | รัน Aggregate Query สรุปสถิติผู้ใช้, Demographics, Timeline, Funnel | `docs/analytics/reports-by-date/<folder>/unique_users_data.json` |
| **Visualization** | `generate_unique_user_charts.py` | อ่าน JSON แล้วพล็อตชาร์ต Demographics, Timeline, Funnel (PNG) | `sep19_unique_user_*.png` (3 ชาร์ต) |
| **Quiz Visuals** | `generate_quiz_charts.py` | พล็อตชาร์ตคะแนนก่อน-หลังเรียน (Pre vs Post Mean & Donut) และความถูกต้องรายข้อ | `quiz_pre_post_comparison.png`, `quiz_item_difficulty.png` |
| **Field Visuals** | `generate_field_analytics.py` | พล็อตชาร์ต 8 มิติสำหรับการอบรมภาคสนาม (Timeline, OS, Game Accuracy, ฯลฯ) | `aug19_*.png` |
| **Master Runner** | `../run_analytics.ps1` | สคริปต์ PowerShell สำหรับสั่งงาน Pipeline ทั้งหมดแบบ Interactive / CLI | สั่งงานครบวงจรผ่าน Terminal |
| **Aggregated JSON** | `docs/analytics/scripts/export/export_all_analytics.cjs` | รัน Aggregate Query สรุปสถิติผู้ใช้, Demographics, Timeline, Funnel | `docs/analytics/reports-by-date/sep19/unique_users_data.json` |
| **Field Stats JSON** | `scripts/analytics/compute_aug19_stats.py` | กรอง Log เฉพาะช่วงเวลาอบรมและสกัดตัวเลขสถิติเชิงลึก | `docs/analytics/reports-by-date/<folder>/summary_stats.json` |
| **Visualization** | `docs/analytics/scripts/charts/generate_unique_user_charts.py` | อ่าน JSON แล้วพล็อตชาร์ต Demographics, Timeline, Funnel (PNG) | `sep19_unique_user_*.png` (3 ชาร์ต) |
| **Field Visuals** | `scripts/analytics/generate_aug19_analytics.py` | พล็อตชาร์ต 8 มิติสำหรับการอบรมภาคสนาม (Timeline, OS, Game Accuracy, ฯลฯ) | `aug19_*.png` (8 ชาร์ต) |
| **Ad-hoc SQL** | `docs/analytics/scripts/sql/analytics-queries.sql` | รวบรวมชุดคำสั่ง SQL สำหรับรันใน Supabase SQL Editor | สถิติตรวจสอบแบบทันที (Interactive Queries) |

---

## 4. กระบวนการดึงข้อมูลและการวิเคราะห์ (Data Extraction Workflow)

กระบวนการตั้งแต่ต้นจนได้รายงานประกอบด้วย 4 ขั้นตอน:

```
[1. Connect & Extract] ───> [2. Filter & Transform] ───> [3. Aggregate & Plot] ───> [4. Generate Report]
  - เชื่อมต่อ Supabase        - กรอง Timezone (+07:00)       - สรุปตัวเลขสถิติ               - เขียนเอกสารสรุปผล (.md)
  - Query ตารางหลัก           - คัดกรอง Dev/Test Session     - พล็อตแผนภูมิความละเอียดสูง     - Export รายงานเป็น
  - Export เป็น CSV/JSON      - ตรวจจับ Session ซ้ำ          - จัดทำตารางเปรียบเทียบ         Word (.docx) / PDF
```

---

## 5. คู่มือขั้นตอนการทำซ้ำ (Step-by-Step Reproduction)

### ข้อกำหนดเบื้องต้น (Prerequisites)
1. ติดตั้ง **Node.js** (v18 ขึ้นไป) และ **Python** (v3.10 ขึ้นไป)
2. มีไฟล์ `.env` ที่ root ของโปรเจกต์ `projects/media-literacy/` โดยตั้งค่าการเชื่อมต่อฐานข้อมูล:
   ```env
   DATABASE_URL="postgres://postgres.[project-ref]:[password]@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
   ```
3. ติดตั้ง Dependencies ของ Python:
   ```bash
   pip install matplotlib numpy seaborn pandas
   ```

---

### กรณีที่ 1: การอัปเดตข้อมูลภาพรวมระบบทั้งหมด (Cumulative Snapshot)

ใช้เมื่อต้องการสรุปภาพรวมผู้ใช้งานทั้งหมดตั้งแต่วันแรกจนถึงปัจจุบัน (เช่น ออกรายงานรอบเดือนใหม่):

```bash
# 1. เข้าสู่โฟลเดอร์โปรเจกต์
cd projects/media-literacy

# 2. ดึงข้อมูลสรุปสถิติระดับภาพรวมออกมาเป็น JSON
node docs/analytics/scripts/export/export_all_analytics.cjs

# 3. ส่งออกข้อมูลจำแนกตามโดเมนเป็นไฟล์ CSV แยก 8 มิติ (พร้อมเปิดใน Microsoft Excel)
node scripts/analytics/export_sep19_csvs.cjs

# 4. สร้างแผนภูมิและชาร์ตกราฟิกความละเอียดสูง (Demographics, Timeline, Funnel)
python docs/analytics/scripts/charts/generate_unique_user_charts.py
```

> **ผลลัพธ์ที่ได้**:
> - `docs/analytics/reports-by-date/<target_folder>/unique_users_data.json`
> - `docs/analytics/reports-by-date/<target_folder>/domain1_unique_users_master.csv` (ข้อมูลระดับรายคน 21 คอลัมน์)
> - `docs/analytics/reports-by-date/<target_folder>/domain1_demographics_summary.csv`
> - `docs/analytics/reports-by-date/<target_folder>/domain2_daily_usage_timeline.csv`
> - `docs/analytics/reports-by-date/<target_folder>/domain2_monthly_usage_timeline.csv`
> - `docs/analytics/reports-by-date/<target_folder>/domain2_action_events_summary.csv`
> - `docs/analytics/reports-by-date/<target_folder>/domain3_completion_funnel.csv`
> - `docs/analytics/reports-by-date/<target_folder>/domain3_user_lesson_progress.csv`
> - `docs/analytics/reports-by-date/<target_folder>/domain4_leaderboard_player_scores.csv`
> - `docs/analytics/reports-by-date/<target_folder>/sep19_unique_user_*.png`

---

### กรณีที่ 2: การวิเคราะห์เฉพาะรอบกิจกรรมลงพื้นที่ (Field Test / Workshop Session)

ใช้เมื่อมีการจัดกิจกรรมอบรมในพื้นที่จริง และต้องการเจาะจงเฉพาะช่วงเวลาของกิจกรรม:

```bash
# 1. ดึง Raw Action Logs ทั้งหมดเก็บในโฟลเดอร์รอบกิจกรรม (เช่น oct10)
node scripts/analytics/export_logs.js oct10

# 2. ปรับแต่งเงื่อนไขเวลาในสคริปต์ generate (ระบุวันและช่วงเวลาจัดงาน เช่น 09:00 - 16:00 น.)
# ตัวอย่าง: แก้ไข filter ใน scripts/analytics/generate_aug19_analytics.py หรือสร้างไฟล์ใหม่ generate_oct10_analytics.py

# 3. รันสคริปต์ประมวลผลสถิติและสร้างชาร์ต 8 มิติ
python scripts/analytics/generate_aug19_analytics.py

# 4. คำนวณค่าสถิติเชิงลึกสรุปรวมเป็น JSON
python scripts/analytics/compute_aug19_stats.py
```

---

### กรณีที่ 3: การคัดกรองเฉพาะผู้เข้าอบรมจริง (Training Cohort Filtering)

เพื่อตัดข้อมูลการทดสอบของทีมงาน การเปิดซ้ำ และการใช้งานรายบุคคลนอกห้องอบรม ให้ใช้เกณฑ์ตาม [training-participants-summary.md](./training-participants-summary.md):

1. **การจัดกลุ่ม Session (Clustering)**:
   - เรียง Session ตามเวลาเริ่มใช้งาน (`first_active_at`)
   - รวม Session ที่เริ่มห่างจากคนก่อนหน้าไม่เกิน **20 นาที** เข้าเป็นกลุ่มเดียวกัน
2. **เกณฑ์การยอมรับกลุ่มว่าเป็น "กิจกรรมอบรมแบบกลุ่ม"**:
   - ต้องมีผู้ผ่านหน้ายินยอม (`consent_submitted`) อย่างน้อย **10 คน**
   - ผู้ยินยอมอย่างน้อย **70%** ต้องระบุพื้นที่ในจังหวัดเดียวกันกับที่จัดงาน
   - ต้องมีอุปกรณ์ที่หลากหลายอย่างน้อย **8 รูปแบบ** (พิจารณาจาก OS + Browser + ความละเอียดหน้าจอ)
3. **เกณฑ์การนับผู้เข้าร่วมรายบุคคล**:
   - นับเฉพาะผู้ที่กดยินยอมและระบุข้อมูล
   - ตัดผู้ที่อยู่นอกพื้นที่จัดงาน (หรือผู้ที่เลือก "อื่น ๆ" จากเครื่องคอมพิวเตอร์)
   - หากพบ OS, ความละเอียดหน้าจอ, ช่วงอายุ, อำเภอ และตำบลตรงกันทุกประการ ให้ถือเป็นเครื่องเดิมเข้าซ้ำและนับเพียง **1 คน**

---

## 6. ข้อควรระวังและเทคนิคการจัดการข้อมูล (Best Practices & Gotchas)

1. **การแปลงเขตเวลา (Timezone Handling)**:
   - ฟิลด์ `created_at` ใน PostgreSQL จัดเก็บเป็น **UTC** เสมอ
   - ในการ Query และจัดกลุ่มข้อมูลรายวันหรือรายชั่วโมง **ต้องแปลงเป็นเวลาประเทศไทย** เสมอ:
     ```sql
     created_at AT TIME ZONE 'Asia/Bangkok'
     -- หรือ
     TO_CHAR(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS')
     ```
2. **ภาษาไทยในไฟล์ CSV (Excel UTF-8 BOM)**:
   - เพื่อให้โปรแกรม Microsoft Excel บน Windows เปิดไฟล์ CSV ภาษาไทยได้ถูกต้องโดยตัวอักษรไม่เป็นภาษาต่างดาว สคริปต์ Export ต้องใส่ **BOM Header (`\uFEFF`)** นำหน้าบรรทัดแรกเสมอ (สคริปต์ `export_sep19_csvs.cjs` ฝังฟังก์ชันนี้ไว้แล้ว)
3. **การจัดการ Session vs Unique Person**:
   - Session ID ผูกอยู่กับ LocalStorage/Cookie ในเบราว์เซอร์
   - หากผู้ใช้เปิดจาก LINE In-App Browser แล้วสลับไปเปิดใน Safari/Chrome จะนับเป็น 2 Sessions จึงต้องใช้ Demographics + Device Fingerprint ในการ Cross-check เมื่อต้องการตัวเลขนับหัวคนจริง
4. **Connection Pooler ของ Supabase**:
   - สำหรับงานดึงข้อมูลขนาดใหญ่หรือรัน Script หลายตัว ให้ใช้ Connection String แบบ **Transaction Pooler (Port 6543)** หรือ **Session Pooler (Port 5432)** ตามความเหมาะสมของ Network IPv4/IPv6
