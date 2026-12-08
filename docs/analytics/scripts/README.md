# 🛠️ Analytics & Export Scripts

โฟลเดอร์รวบรวมสคริปต์สำหรับสกัดข้อมูล (ETL), ส่งออกไฟล์สถิติ (JSON/CSV) และสร้างแผนภูมิสรุปผล (PNG Charts) สำหรับโครงการ **Media Literacy Interactive**

---

## 📂 รายการสคริปต์ในโฟลเดอร์นี้

| ไฟล์สคริปต์ | ประเภท | หน้าที่การทำงาน |
|---|---|---|
| `export_all_analytics.cjs` | Node.js | สกัดข้อมูลสรุปสถิติระดับภาพรวม (Demographics, Timeline, Funnel) บันทึกลง `unique_users_data.json` |
| `export_domain_csvs.cjs` | Node.js | ส่งออกข้อมูลสถิติแยกตาม 4 โดเมนหลักเป็น 8 ไฟล์ CSV พร้อม UTF-8 BOM สำหรับเปิดใน Excel |
| `export_quiz_analytics.cjs` | Node.js | ส่งออกข้อมูลสถิติผลสัมฤทธิ์ Pre-test และ Post-test รายบุคคล (Paired Scores), ความยากรายข้อ (Item Difficulty) และ Distractor Analysis |
| `export_raw_logs.cjs` | Node.js | ดึง Raw Action Logs ทั้งหมดจากตาราง `action_logs` ลงไฟล์ `action_logs.csv` |
| `export-action-logs.cjs` | Node.js | ดึงข้อมูล Raw Logs แบบกำหนดเงื่อนไข (`--from`, `--to`, `--event`, `--session`) |
| `generate_unique_user_charts.py` | Python | อ่านไฟล์ JSON แล้วพล็อตแผนภูมิ Demographics, Timeline และ Funnel (PNG) |
| `generate_quiz_charts.py` | Python | พล็อตแผนภูมิเปรียบเทียบคะแนนก่อน-หลังเรียน (Pre vs Post Mean & Donut) และความถูกต้องรายข้อ (Item Accuracy) |
| `generate_field_analytics.py` | Python | ประมวลผลและสร้างแผนภูมิกิจกรรมสำหรับการอบรมภาคสนาม |
| `analytics-queries.sql` | SQL | รวมชุดคำสั่ง Master SQL สำหรับ Query ข้อมูลผ่าน Supabase Studio หรือ psql |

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
