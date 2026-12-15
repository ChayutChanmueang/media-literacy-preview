# 📈 Media Literacy Analytics & Usage Reports

โฟลเดอร์รวบรวมข้อมูลการวิเคราะห์การใช้งานและสถิติของผู้ใช้ระบบ (Analytics & Action Logs) ของโครงการส่งเสริมการรู้เท่าทันสื่อสำหรับผู้สูงอายุ (Elderly Media Literacy Platform)

---

## 📑 สารบัญรายงานการวิเคราะห์ (Analytics Reports)

### 👥 [สรุปผู้เข้าร่วมกิจกรรมอบรม (Training Participants Summary)](./training-participants-summary.md)
- นับเฉพาะผู้ใช้ในกิจกรรมอบรมแบบกลุ่ม ตัดการเข้าใช้รายบุคคลและการทดสอบของทีมพัฒนา: **5 ครั้ง, 3 จังหวัด, 145 คน** (อายุ 50+ 112 คน, จบครบ 3 หัวข้อ 88 คน)
- รวมข้อมูลจาก `reports-by-date/sep19/` และ log ดิบของ `reports-by-date/aug07/`, `reports-by-date/aug18/`, `reports-by-date/aug19/` พร้อมเกณฑ์คัดข้อมูลและตารางเทียบกับรายงานเดิม

### 🌟 [รอบข้อมูล 11 ธันวาคม 2026 (`dec11`) — กิจกรรมภาคสนามแม่ริม เชียงใหม่ + pre/post](./reports-by-date/dec11/README.md)
- 33 session (พีค 25 ใน 5 นาที) ระบบปกติตลอดช่วง ไม่มี ALERT
- ผล pre/post (ครบคู่ 17): เฉลี่ย 4.43 → 4.54 (+0.11) ไม่มีนัยสำคัญ (p = 0.146) · post เกือบทั้งหมดมาจากปุ่มข้ามของเจ้าหน้าที่ · ฉบับเต็ม [`dec11_pre_post_statistics.md`](./reports-by-date/dec11/dec11_pre_post_statistics.md)

### 🌟 [รอบข้อมูล 9 ธันวาคม 2026 (`dec09`) — ทดสอบระบบ + กิจกรรมภาคสนามลำพูน + pre/post](./reports-by-date/dec09/README.md)
- สรุปการทดสอบ: load test สูงสุด 170 คนพร้อมกัน ไม่มี error · กิจกรรมจริง 119 session (พีค 89 ใน 5 นาที) ระบบปกติ
- ผล pre/post (ครบคู่ 85): เฉลี่ย 4.50 → 4.81 (+0.31) เพิ่ม 54 / เท่าเดิม 30 / ลด 1 · ฉบับเต็ม [`dec09_pre_post_statistics.md`](./reports-by-date/dec09/dec09_pre_post_statistics.md)
- เป็นรอบแรกที่ดึงข้อมูลผ่าน Monitor API (`/api/monitor/*`) แทนการส่งออก event log
- วิเคราะห์รายคู่: [`dec09_paired_analysis.md`](./reports-by-date/dec09/dec09_paired_analysis.md) (Wilcoxon, dz, bootstrap CI จากข้อมูลรายคนใน Supabase Cloud)

### 🖥️ [รอบข้อมูล 21 ตุลาคม 2026 (`oct21`) — เซิร์ฟเวอร์ self-host 2 เครื่อง](./reports-by-date/oct21/README.md)
- แยกรายงานต่อเครื่อง: [`100.75.225.202` (โหมดปกติ)](./reports-by-date/oct21/oct21_server-202_report.md) — 11 sessions, 1,339 actions · [`100.75.146.233` (โหมดวิจัย)](./reports-by-date/oct21/oct21_server-233_report.md) — 6 sessions, 307 actions
- ช่วงข้อมูล 20–21 ต.ค. 2026 น่าจะเป็นข้อมูลทดสอบของทีม ใช้ตรวจระบบเท่านั้น — พบ Leaderboard G13 บันทึกลง DB ไม่สำเร็จ 4 ครั้งบนเครื่อง 202

### 🌟 1. [รอบข้อมูล 19 กันยายน 2026 (`sep19`) — Unique User Analytics (Day 1 to Present)](./reports-by-date/sep19/sep19_unique_user_report.md)
- **โฟลเดอร์**: [`docs/analytics/reports-by-date/sep19/`](./reports-by-date/sep19/)
- **เอกสารรายงาน**: [`sep19_unique_user_report.md`](./reports-by-date/sep19/sep19_unique_user_report.md)
- **ช่วงเวลา**: 19 กรกฎาคม 2026 – 19 กันยายน 2026 (ตั้งแต่วันแรกจนถึงปัจจุบัน รวม 63 วัน)
- **ประเด็นสำคัญ**:
  1. **สถิติผู้ใช้งานตามอายุและพื้นที่**: จำแนกตาม 5 ช่วงอายุ และ 4 พื้นที่หลัก (เชียงใหม่ 32.0%, แพร่ 28.5%, น่าน 23.7%, อื่นๆ 15.8%) ครอบคลุม 35 อำเภอ
  2. **ปริมาณการเข้าใช้งาน**: รวม 548 Unique Users และ 65,035 Actions พร้อมไทม์ไลน์รายวัน/รายเดือน และวันพีคของกิจกรรม
  3. **ผู้ใช้งานที่เรียนจบทุกขั้นตอน (End-to-End Funnel)**: ผู้เรียนจบครบทั้ง 3 หมวดหมู่หลัก (วิดีโอและมินิเกมครบถ้วน) จำนวน **153 คน (52.6% ของผู้ยืนยันตัวตน)** และผู้ที่เข้าสู่หน้าสรุปผลสำเร็จของหลักสูตร **89 คน**
- **ไฟล์ข้อมูลดิบ**: [`unique_users_data.json`](./reports-by-date/sep19/unique_users_data.json)
- **แผนภูมิและชาร์ตสรุปผล**:
  - `sep19_unique_user_demographics.png`
  - `sep19_unique_user_timeline.png`
  - `sep19_unique_user_funnel.png`

---

### 🧪 2. รายงานผลการลงพื้นที่และการทดสอบภาคสนามเฉพาะกิจ (Field Test Reports)

- [**Field Test แพร่ (19 สิงหาคม 2026)**](./reports-by-date/aug19/README.md)
  - รายงานการวิเคราะห์ผลการอบรมเชิงปฏิบัติการ วันที่ 19 ส.ค. 2026 (12:00 – 16:00 น.) ณ จังหวัดแพร่
  - มีเอกสารสรุปผลฉบับผู้บริหาร [`aug19_usage_report.md`](./reports-by-date/aug19/aug19_usage_report.md) และ PDF Report
- [**Field Test แพร่ (18 สิงหาคม 2026)**](./reports-by-date/aug18/README.md)
  - รายงานการวิเคราะห์ผลการอบรมเชิงปฏิบัติการ วันที่ 18 ส.ค. 2026 ณ จังหวัดแพร่
  - มีเอกสารสรุปผลฉบับผู้บริหาร [`aug18_usage_report.md`](./reports-by-date/aug18/aug18_usage_report.md)
- [**Field Test นำร่อง (7 สิงหาคม 2026)**](./reports-by-date/aug07/)
  - ข้อมูลการทดสอบระบบนำร่องช่วงแรก

รายงานทั้งหมดแยกตามรอบวันที่อยู่ใน [`reports-by-date/`](./reports-by-date/README.md)

---

## 🛠️ เครื่องมือ คู่มือ และสคริปต์ที่ใช้ (Tools & Scripts)

- 📘 **[คู่มือกระบวนการดึงข้อมูลและการทำซ้ำฉบับสมบูรณ์ (Data Extraction & Reproduction Guide)](./DATA_EXTRACTION_AND_REPRODUCTION_GUIDE.md)**: อธิบายสถาปัตยกรรมการไหลของข้อมูล (Data Flow), โครงสร้างตารางในฐานข้อมูล, เทคนิคการกรอง Timezone/UTF-8 BOM สำหรับ Excel และขั้นตอนการรันซ้ำทีละ Step

- **ส่งออกข้อมูลสถิติภาพรวม (JSON Snapshot) เข้าสู่ `sep19`**:
  ```bash
  node docs/analytics/scripts/export/export_all_analytics.cjs
  ```
- **ส่งออกไฟล์ CSV แยก 8 มิติ (พร้อมเปิดใน Microsoft Excel)**:
  ```bash
  node scripts/analytics/export_sep19_csvs.cjs
  ```
- **สร้างแผนภูมิและกราฟสรุปผล (PNG Charts) ใน `sep19`**:
  ```bash
  python docs/analytics/scripts/charts/generate_unique_user_charts.py
  ```
- **ดึง Action Logs ดิบสำหรับการลงพื้นที่เฉพาะกิจ (Field Test)**:
  ```bash
  node scripts/analytics/export_logs.js <target_folder_name>
  ```

