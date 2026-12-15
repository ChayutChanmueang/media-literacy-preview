# รายงานการวิเคราะห์แยกตามรอบวันที่

โฟลเดอร์นี้เก็บ snapshot รายงาน Log และข้อมูลวิเคราะห์ตามวันที่หรือรอบการทดสอบ

## กิจกรรมภาคสนาม (ข้อมูลจาก Supabase Cloud)

| วันที่ | จังหวัด | ผู้เข้าร่วม | จบครบ 3 หัวข้อ | event ทั้งวัน | แบบประเมินครบคู่ | รายงาน |
|---|---|---:|---:|---:|---:|---|
| 10 ส.ค. 2026 | เชียงใหม่ | 28 | 22 | 10,405 | – | [aug10](./aug10/cloud-data.md) |
| 19 ส.ค. 2026 | แพร่ | 41 | 29 | 17,184 | – | [aug19](./aug19/cloud-data.md) |
| 20 ส.ค. 2026 | แพร่ | 10 | 3 | 1,462 | – | [aug20](./aug20/cloud-data.md) |
| 21 ส.ค. 2026 | แพร่ | 12 | 1 | 857 | – | [aug21](./aug21/cloud-data.md) |
| 18 ก.ย. 2026 | น่าน | 54 | 33 | 11,741 | – | [sep18](./sep18/cloud-data.md) |
| 9 ธ.ค. 2026 | ลำพูน | 88 | – | 29,723 | 85 | [dec09](./dec09/cloud-data.md) |

ตัวเลข 10 ส.ค.–18 ก.ย. ตรงกับ [training-participants-summary](../training-participants-summary.md) (รวม 145 คน จบครบ 88 คน) · 9 ธ.ค. ใช้บทเรียนชุดใหม่ จึงไม่มีตัวเลข "จบครบ 3 หัวข้อ" · ยังไม่มีแบบประเมินก่อน/หลังในระบบจนถึงปลายเดือน ต.ค.

แต่ละวันมีโฟลเดอร์ `data/`: `action_logs.csv` (log ดิบทั้งวัน), `sessions.csv`, `lesson_progress.csv`, `leaderboard.csv`, `self_assessment_answers.csv` (เฉพาะวันที่มี), `summary.json` และตารางวิเคราะห์ใน `data/csv/` · ข้อมูลเป็นแบบนิรนาม รหัส session ใช้แทนผู้ใช้หนึ่งคนแบบสมมุติเท่านั้น (ตัดชื่อผู้เล่นและพิกัด GPS ออกแล้ว)

`action_logs.csv` เดิมที่อยู่นอก `data/` ใน `aug07/`, `aug18/`, `aug19/` ตรงกับ Cloud ทุกแถว แต่มีถึง 20 ส.ค. เท่านั้น

วันอื่นที่มี 20 session ขึ้นไปแต่ไม่เข้าเกณฑ์กิจกรรมกลุ่ม (ส่วนใหญ่เป็นการทดสอบของทีม): 13, 14, 18 ส.ค. · 9, 28 ต.ค. · 6 พ.ย. · 7, 8 ธ.ค.

สร้างใหม่ได้ด้วย (ต้องมีโฟลเดอร์ export จาก `cloud-to-camt.cjs export`):

```bash
node docs/analytics/scripts/analysis/by_test_date.cjs --export <DIR>
```

## โฟลเดอร์รายงาน

- [`aug07/`](./aug07/): รอบทดสอบนำร่อง 7 สิงหาคม 2026
- [`aug18/`](./aug18/): รอบเตรียมความพร้อมและ pre-testing 18 สิงหาคม 2026
- [`aug19/`](./aug19/): รอบลงพื้นที่จริง 19 สิงหาคม 2026
- [`sep19/`](./sep19/): รายงานสะสมถึง 19 กันยายน 2026
- [`oct21/`](./oct21/): ข้อมูลตรวจระบบบนเซิร์ฟเวอร์ 202 และ 233 วันที่ 21 ตุลาคม 2026
- [`dec09/`](./dec09/): สรุปการทดสอบระบบ (load test) กิจกรรมภาคสนามลำพูน และผล pre/post วันที่ 9 ธันวาคม 2026 (ดึงข้อมูลผ่าน Monitor API)
- [`dec11/`](./dec11/): กิจกรรมภาคสนามแม่ริม เชียงใหม่ และผล pre/post วันที่ 11 ธันวาคม 2026 (ฐานข้อมูล CAMT, ดึงผ่าน Monitor API)

## วิธีเพิ่มรอบข้อมูลใหม่

1. ตั้งชื่อโฟลเดอร์ด้วยรูปแบบเช่น `nov01`, `2026-11-01` หรือชื่อรอบที่ทีมกำหนด
2. รันสคริปต์ analytics โดยส่งชื่อโฟลเดอร์นั้นเป็น argument
3. ตรวจไฟล์ Log, รายงาน, กราฟ และข้อมูลสรุปก่อน commit
4. เพิ่มลิงก์รอบใหม่ใน [`../README.md`](../README.md)

ตัวอย่าง

```powershell
node docs/analytics/scripts/export/export_raw_logs.cjs nov01
node docs/analytics/scripts/export/export_domain_csvs.cjs nov01
python docs/analytics/scripts/charts/generate_unique_user_charts.py nov01
```

สคริปต์เขียนผลลัพธ์ใหม่ลงในโฟลเดอร์นี้โดยอัตโนมัติ

รอบที่ดึงผ่าน Monitor API (ตัวเลขรวม ไม่มีข้อมูลรายคน) ใช้แทน:

```bash
docs/analytics/scripts/monitor-api/fetch_monitor_api.sh <รอบ> <FROM-UTC> <TO-UTC>
python docs/analytics/scripts/monitor-api/json_to_csv.py <รอบ>
```

ข้อมูลในแต่ละรอบเป็น snapshot ที่ไม่ควรแก้โดยตรง ให้สร้างรอบใหม่เมื่อต้องดึงข้อมูลซ้ำ
