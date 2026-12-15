# Hand-off: ย้ายข้อมูลงานวิจัย Cloud → CAMT (2026-12-10)

เป้าหมาย: ข้อมูลกิจกรรมวันที่ 9 ธ.ค. 2026 ยังอยู่บน Supabase Cloud เท่านั้น ต้องย้ายมาฐาน CAMT (self-host) ที่ production ใช้อยู่ โดยทำเองได้ผ่าน VPN และ CAMT server ไม่เพิ่ม DNS ไม่เปิดพอร์ต

## สถานะ ณ ตอนพักงาน

| ขั้น | สถานะ | หลักฐาน |
|---|---|---|
| เครื่องมือ `scripts/db/cloud-to-camt.cjs` (plan/export/sql/import/verify) | เสร็จ ทดสอบบน Postgres 15 ในเครื่อง | commit `69a8f85` |
| เครื่องมือ `scripts/db/camt-portainer.cjs` (check/backup/apply/verify ผ่าน Portainer API) | เสร็จ ทดสอบในเครื่อง และ `check` + dry run บน CAMT จริงผ่าน | commit `1168b16` |
| `export` จาก Cloud | เสร็จ ที่ `~/ml-migration/2026-12-10` (เครื่องผู้ทำงาน, นอก git, มีข้อมูลผู้เข้าร่วม) | 1,293 sessions / 116,004 action_logs / 256 submissions / 3,686 answers |
| dry run บน CAMT จริง | ผ่าน (rc 0, ROLLBACK, ไม่เหลือข้อมูล) | seed แบบประเมินตรงกับ Cloud |
| **`--commit` จริง** | **ยังไม่ได้ทำ** (ระบบความปลอดภัยของ Claude Code ปฏิเสธการเขียน production โดยไม่มีการยืนยันชัดเจน) | — |
| ตรวจ pre 103 / post 85 บน CAMT | ยังไม่ได้ทำ (ต้องหลัง commit) | — |

ข้อมูลบน CAMT ณ `check` ล่าสุด: sessions 684 (681 เป็น cohort ทดสอบ `zz-test-20261209`), action_logs 27,286, submissions 1,363 ข้อมูลกิจกรรมจริงยังไม่อยู่บน CAMT

## ขั้นต่อไป (ทำตามลำดับ)

1. เปิด VPN: `~/.local/bin/cmu-vpn-proxy` ต้องมี SOCKS ที่ `127.0.0.1:1080` (ครั้งล่าสุดเชื่อมต่อได้โดยไม่ต้องล็อกอินใหม่ แต่ก่อนหน้านั้นเคยขอ SSO)
2. ถ้าโฟลเดอร์ export หาย/เก่า: `node scripts/db/cloud-to-camt.cjs export --out ~/ml-migration/YYYY-MM-DD`
3. `node scripts/db/camt-portainer.cjs check` แล้ว `apply --dir DIR` (dry run) ต้องผ่าน
4. ผู้มีอำนาจยืนยันแล้วรัน `node scripts/db/camt-portainer.cjs apply --dir DIR --commit` (สำรอง `pg_dump` → นำเข้า transaction เดียว → ตรวจจำนวน)
5. ตรวจ `/api/monitor/self-assessment` ช่วงกิจกรรม: pre 103 / post 85 / ครบคู่ 85, ค่าเฉลี่ยรายคู่ 4.50 → 4.81 (ดู `docs/analytics/reports-by-date/dec09/`)
6. สร้างบัญชี `/admin` ใหม่ด้วย `scripts/staff-admin.mjs` (ย้ายจาก `auth.users` ของ Cloud ไม่ได้)
7. ลบโฟลเดอร์ export หลังตรวจเสร็จ (มีข้อมูลผู้เข้าร่วม)

คู่มือเต็ม: `docs/wiki/deploy-camt/cloud-to-camt-migration.md` หัวข้อ 3.1

## สิ่งที่ยังไม่ยืนยัน / ความเสี่ยง

- `pg_dump` ใน image `naplabstudio/media-literacy-supabase-db:0.1.0` (Postgres 17.6) ยังไม่เคยรันจริง ถ้าล้ม เครื่องมือหยุดก่อนนำเข้า (ไม่เขียน)
- การสำรอง/กู้คืนอัตโนมัติของฐาน CAMT ยังไม่เคยตรวจ ไฟล์ `pg_dump` ของเครื่องมือยังไม่เคยทดสอบกู้คืน
- ข้อมูลทดสอบ ~681 session (cohort `zz-test-20261209`) บน CAMT ยังไม่ถูกลบ (SQL ลบอยู่ใน `docs/.../test-data-zz-test-20261209.md` ของ repo ผู้ช่วย ต้องมีผู้ตัดสินใจ)
- คำยินยอมและจริยธรรมของข้อมูลผู้เข้าร่วมที่ย้ายมาอยู่บนเซิร์ฟเวอร์ CAMT เป็นเรื่องที่ทีมวิจัยต้องตัดสินใจเอง
- Studio ไม่ถูกใช้ (ไม่มีเอกสารทางการที่ยืนยันว่ารองรับ path ย่อย และ stack ไม่เปิดพอร์ต)
- ค้างเดิม: React #418 ที่ทำซ้ำไม่ได้, ทดสอบ iPhone/LINE จริง, สคริปต์ `.ps1` สร้าง token ที่ยังไม่ได้ทดสอบ

## ข้อมูลที่อยู่นอก git

- `~/ml-migration/2026-12-10/` export จาก Cloud (สิทธิ์ 0700)
- `~/ml-monitor-data/2026-12-09-camt-db/` ข้อมูลดิบ load test
- VPN ยังเปิดอยู่ตอนพักงาน: `openconnect` pid 590385 และ `ocproxy` pid 590546 หยุดด้วย PID (ห้ามใช้ `pkill -f`)
