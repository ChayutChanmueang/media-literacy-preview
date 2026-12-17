# 🛠️ Analytics & Export Scripts

โฟลเดอร์รวบรวมสคริปต์สำหรับสกัดข้อมูล (ETL), ส่งออกไฟล์สถิติ (JSON/CSV) และสร้างแผนภูมิสรุปผล (PNG Charts) สำหรับโครงการ **Media Literacy Interactive**

---

## 📂 โครงสร้างโฟลเดอร์ (แยกตามหน้าที่)

```
scripts/
├── export/       ← ดึงข้อมูลจากฐานข้อมูล / HTTP export เป็น JSON, CSV
├── analysis/     ← วิเคราะห์เชิงสถิติจากข้อมูลรายคนที่ export แล้ว
├── charts/       ← อ่านข้อมูลที่ export แล้วสร้างแผนภูมิ PNG
├── monitor-api/  ← ดึงข้อมูลรวมผ่าน Monitor API (ไม่ต้องต่อฐานข้อมูล) และแปลงเป็น CSV
├── sql/          ← SQL สำหรับรันเองใน Supabase Studio / psql
└── lib/          ← โค้ดที่ใช้ร่วมกัน (ไม่ได้รันตรงๆ)
```

ทุกสคริปต์เขียนผลลัพธ์ลง `docs/analytics/reports-by-date/<รอบ>/` (ยกเว้น `sql/` และ `lib/`)

### `export/` — ดึงข้อมูลจากฐานข้อมูล (ต้องมี `DATABASE_URL` หรือ HTTP export key)

| ไฟล์ | หน้าที่ |
|---|---|
| `export_all_analytics.cjs` | สกัดสถิติภาพรวม (Demographics, Timeline, Funnel) บันทึกลง `unique_users_data.json` |
| `export_domain_csvs.cjs` | ส่งออกสถิติแยกตาม 4 โดเมนหลักเป็น 8 ไฟล์ CSV (UTF-8 BOM เปิดใน Excel ได้) |
| `export_quiz_analytics.cjs` | ผลสัมฤทธิ์ Pre/Post-test รายบุคคล, ความยากรายข้อ, Distractor Analysis |
| `export_raw_logs.cjs` | ดึง Raw Action Logs ทั้งหมดลง `action_logs.csv` |
| `export-action-logs.cjs` | ดึง Raw Logs แบบกำหนดเงื่อนไข (`--from`, `--to`, `--event`, `--session`) |
| `export_sessions_cohort.cjs` | ดึง session id + cohort/อายุ/อำเภอ (อ่านอย่างเดียว) ใช้ตัด cohort ทดสอบก่อนวิเคราะห์ |

แบบประเมิน pre/post รายคน ใช้ `scripts/export/export-self-assessment.cjs` ของโปรเจกต์ (นอกโฟลเดอร์นี้)

### `analysis/` — วิเคราะห์เชิงสถิติ (Python: pandas, scipy)

| ไฟล์ | หน้าที่ |
|---|---|
| `paired_self_assessment.py` | pre/post แบบจับคู่: Wilcoxon, Cohen's dz, bootstrap CI, รายข้อ + Holm, ตามกลุ่ม, ผู้ออกกลางคัน, straight-line (`python paired_self_assessment.py <โฟลเดอร์ข้อมูล> --item-set sa-v4`; ค่าเริ่มต้น `sa-v2` = 5 ระดับ, `sa-v3` และ `sa-v4` = 3 ตัวเลือก; `--track` เลือกสาย ค่าเริ่มต้นตามชุดคำถาม) ข้อมูลรายคนเก็บนอก repo |

### `charts/` — สร้างแผนภูมิ (Python: matplotlib, seaborn)

| ไฟล์ | หน้าที่ |
|---|---|
| `generate_unique_user_charts.py` | อ่าน `unique_users_data.json` แล้วพล็อต Demographics, Timeline, Funnel |
| `generate_quiz_charts.py` | เปรียบเทียบคะแนนก่อน-หลังเรียน และความถูกต้องรายข้อ |
| `generate_field_analytics.py` | ประมวลผลและสร้างแผนภูมิกิจกรรมสำหรับการอบรมภาคสนาม (อ่าน `action_logs.csv`) |

### `monitor-api/` — วิธีดึงข้อมูลแบบใหม่ (0.32.0 เป็นต้นไป)

ใช้ Bearer token เรียก `/api/monitor/*` ได้เฉพาะค่ารวม ไม่ต้องต่อฐานข้อมูลและไม่ต้องล็อกอินแอดมิน รายละเอียด API: `docs/software/14-monitor-api.md`

| ไฟล์ | หน้าที่ |
|---|---|
| `fetch_monitor_api.sh` | `fetch_monitor_api.sh [รอบ] [FROM] [TO]` ดึง self-assessment, usage, db-workload, client-issues เป็น JSON ลง `reports-by-date/<รอบ>/data/` (token อ่านจากไฟล์ env ใน `.secrets/config/` ไม่พิมพ์ค่า) |
| `json_to_csv.py` | `python json_to_csv.py [รอบ]` แปลง JSON ข้างบนเป็น CSV ใน `data/csv/` |

### `sql/` และ `lib/`

| ไฟล์ | หน้าที่ |
|---|---|
| `sql/analytics-queries.sql` | ชุด Master SQL สำหรับ Query ผ่าน Supabase Studio หรือ psql |
| `lib/http_export_client.cjs` | โค้ดร่วมโหลด `.env` และเรียก HTTP export (ใช้โดย `export_quiz_analytics.cjs`, `export_raw_logs.cjs`, `run_analytics.ps1`) |

### เลือกวิธีไหน

- ต้องการตัวเลขรวม (pre/post, usage, funnel) และไม่ต้องการข้อมูลรายคน: ใช้ `monitor-api/`
- ต้องการข้อมูลรายคน/รายเหตุการณ์ (Wilcoxon, Cohen's dz, action log ดิบ): ใช้ `export/` ซึ่งต้องมีสิทธิ์เข้าฐานข้อมูล

---

## 🚀 การเรียกใช้งานด้วย PowerShell Script

สามารถสั่งงานทั้งหมดได้อย่างง่ายดายผ่านสคริปต์ PowerShell `run_analytics.ps1` ที่โฟลเดอร์ `docs/analytics/`:

```powershell
# รันผ่านเมนู Interactive
.\projects\media-literacy\docs\analytics\run_analytics.ps1

# ดึงผลแบบประเมิน Pre/Post ของโหมดวิจัย
.\projects\media-literacy\docs\analytics\run_analytics.ps1 `
  -Action AssessmentOnly `
  -Target 2026-11-26 `
  -From 2026-11-01 `
  -To 2026-11-26

# ดึงผลแบบทดสอบปรนัยเดิม
.\projects\media-literacy\docs\analytics\run_analytics.ps1 -Action QuizOnly -Target 2026-11-26

# หรือสั่งรัน Full Pipeline โดยตรง
.\projects\media-literacy\docs\analytics\run_analytics.ps1 -Action Full -Target sep19
```

`AssessmentOnly` สร้างไฟล์ใน `docs/analytics/reports-by-date/<Target>/`:

- `self_assessment_pre_post_wide.csv`: หนึ่งแถวต่อ session พร้อมคะแนน Pre, Post, `has_pair` และ `diff_total`
- `self_assessment_pre_post_long.csv`: หนึ่งแถวต่อคำตอบ
- `self_assessment_items.csv`: ชุดข้อความข้อประเมิน

ใช้ `-Format json` เพื่อเปลี่ยนผลลัพธ์ทั้งสามไฟล์จาก CSV เป็น JSON
