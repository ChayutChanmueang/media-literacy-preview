# 16 — เครื่องมือ admin: ดู แก้ และนำเข้าข้อมูล

**Status:** 🔍 In QA — ซ้อมบน Docker ในเครื่องด้วย stack แบบ CAMT ผ่านแล้ว (2026-12-10) ยังไม่ได้ติดตั้งบน CAMT

บน CAMT ฐานข้อมูลไม่เปิดพอร์ตและไม่มี Supabase Studio ให้ใช้ หน้า `/admin` ของแอปจึงเป็นช่องทางจัดการข้อมูลของทีม

| หน้า | ทำอะไรได้ | ใครใช้ |
|---|---|---|
| `/admin/data` | สรุปตาม cohort, ค้นหา session, ดูรายละเอียดรายคน, ค้นชื่อบนกระดานคะแนน, ดูประวัติการแก้ | ทุกบัญชีเจ้าหน้าที่ |
| `/admin/data` (ปุ่มแก้) | เปลี่ยน cohort ทีละหลายรายการ, แก้ช่วงอายุ/อำเภอ/ตำบล, แก้ชื่อบนกระดานคะแนน, ย้อนกลับ | บัญชีใน `ADMIN_EDITOR_EMAILS` |
| `/admin/import` | อัปโหลดโฟลเดอร์ export → ตรวจ (dry run) → นำเข้า | บัญชีใน `ADMIN_EDITOR_EMAILS` |

## กติกาความปลอดภัย

- แก้ได้เฉพาะ 3 งานข้างบน ไม่มีการลบ และไม่มีการแก้ช่องอื่น
- ทุกการแก้ต้องกรอกเหตุผล และบันทึกใน `admin_audit_log` (ใคร เมื่อไร ค่าเดิม ค่าใหม่) ชื่อผู้แก้มาจากบัญชีที่ล็อกอิน
- ย้อนกลับได้ทั้งรายการ ถ้าแถวใดถูกแก้ซ้ำหลังจากนั้น ระบบจะไม่ย้อนเลยสักแถว
- การนำเข้าไม่เขียนทับแถวเดิม ทำใน transaction เดียว ถ้าแถวใดเข้าไม่ได้จะไม่เหลือข้อมูลครึ่งชุด
- dry run คือการ insert จริงแล้ว rollback จึงเจอ foreign key และ constraint เดียวกับตอนนำเข้าจริง
- **การนำเข้าย้อนกลับจากหน้าเว็บไม่ได้** สำรองฐานก่อน
- ไฟล์ที่อัปโหลดพักอยู่ในตาราง `admin_import_chunks` (มีข้อมูลผู้เข้าร่วม) ถูกลบเมื่อนำเข้าหรือกดยกเลิก ที่ค้างเกิน 1 วันถูกลบตอนมีการอัปโหลดครั้งถัดไป
- ถ้าไม่ตั้ง `ADMIN_EDITOR_EMAILS` ทุกบัญชีดูได้อย่างเดียว
- บัญชีใน `ADMIN_EDITOR_EMAILS` ออก [API key](./17-admin-api-cli.md) ให้สคริปต์ได้ การแก้ด้วย key บันทึกในประวัติเป็น `api:<ชื่อ key> (<อีเมลผู้สร้าง>)`

## ติดตั้งบน CAMT (ทำครั้งเดียว)

> ตั้งแต่ US-CF-63 (2026-12-17) ไฟล์นี้อ่านตารางของ `elderly_research_v1` ด้วย ต้องรัน `docs/sql/elderly-research-v1.sql` ก่อน (ใช้คำสั่ง `schema --file` แบบเดียวกัน) ฐานที่เคยติดตั้งแล้วให้รันสองไฟล์นี้ใหม่ตามลำดับ

ต้องต่อ Portainer ได้: เปิด VPN (SOCKS ที่ `127.0.0.1:1080`) หรือถ้าเครื่องเข้าถึงได้ตรง ให้เติม `--no-proxy` ท้ายคำสั่ง (ทดสอบจาก Windows แล้ว 2026-12-10)

1. ลองติดตั้ง SQL โดยไม่เขียน:
   `node scripts/db/camt-portainer.cjs schema --file docs/sql/admin-data.sql`
2. ติดตั้งจริง (สำรอง `pg_dump` ให้ก่อน):
   `node scripts/db/camt-portainer.cjs schema --file docs/sql/admin-data.sql --commit`
3. ใน Portainer stack ของเว็บ ตั้ง `ADMIN_EDITOR_EMAILS=อีเมล1,อีเมล2` และเพิ่มบรรทัดนี้ใน compose (ดู `docker/docker-compose.portainer.yml`)
4. deploy image ที่มีโค้ดนี้
5. สร้างบัญชีเจ้าหน้าที่ด้วย `scripts/staff-admin.mjs` (บัญชีของ Cloud ย้ายมาไม่ได้)

ถ้าต้องกู้ฐานจากไฟล์สำรอง ให้รัน `pg_restore` ด้วย user `supabase_admin` ตารางของแอปเป็นของ role นี้ การกู้ด้วย `postgres` จะ error ทุกคำสั่งเปลี่ยน owner

## ย้ายข้อมูล Cloud → CAMT ผ่านหน้าเว็บ

1. บนเครื่องที่มีรหัสฐาน Cloud: `node scripts/db/cloud-to-camt.cjs export --out ~/ml-migration/YYYY-MM-DD`
2. สำรองฐาน CAMT: `node scripts/db/camt-portainer.cjs backup`
3. เปิด `/admin/import` เลือกทุกไฟล์ในโฟลเดอร์ export แล้วรอผลตรวจ
4. ตรวจจำนวน "แถวใหม่" ต่อตาราง พิมพ์ `นำเข้า` แล้วกดนำเข้าจริง
5. ตรวจตัวเลขตาม [runbook ข้อ 5](../wiki/deploy-camt/cloud-to-camt-migration.md) แล้วลบโฟลเดอร์ export

ทาง CLI เดิม (`camt-portainer.cjs apply`) ยังใช้ได้ เหมาะเมื่อหน้าเว็บยังไม่ได้ deploy

## ซ้อมแบบ CAMT (2026-12-10)

`scripts/dev/docker-test/camt/run.sh` ใช้ compose ของ CAMT ทั้งสอง stack (`ageconnect-supabase-318`: Postgres 17.6, Envoy, PostgREST, Auth และ `ageconnect-ml-318`: เว็บ) แล้วเพิ่ม nginx ด้านหน้าด้วยค่าเริ่มต้น (body 1 MB, timeout 60 วินาที) แทน reverse proxy ของ CAMT ซึ่งยังไม่ทราบค่าจริง ใช้ข้อมูลสังเคราะห์และกุญแจทดสอบเท่านั้น

```bash
R=scripts/dev/docker-test/camt/run.sh
bash $R up && bash $R sql && bash $R probe && bash $R e2e 1 && bash $R backup
bash $R down
```

| ตรวจ | ผล |
|---|---|
| ติดตั้ง `admin-data.sql` ด้วย `camt-portainer.cjs schema` (dry run, commit, รันซ้ำ) | ผ่าน หา container จากชื่อ stack ได้ |
| เรียกฟังก์ชันและตาราง admin ผ่าน Envoy โดยไม่มี key, ด้วย anon key, ด้วยบัญชีที่ล็อกอิน | ถูกปฏิเสธทั้งหมด (401/403) |
| สมัครบัญชีเอง | ปิด (422) |
| ขนาด request ผ่าน Envoy | รับได้ถึง 8 MB |
| login และนำเข้าผ่าน proxy แล้วตัวเลข pre/post ใน Monitor API เพิ่มตรงกับไฟล์ | ผ่าน |
| นำเข้าไฟล์เดิมซ้ำ | เพิ่ม 0 แถว |
| นำเข้าแถวที่ชนกับข้อมูลเดิม | ล้มทั้งชุด ไม่มีแถวถูกเขียน |
| แก้ cohort, แก้ข้อมูลผู้เล่น, แก้ชื่อบนกระดานคะแนน แล้วย้อนกลับ | ผ่าน |
| ย้อนรายการที่แถวถูกแก้ซ้ำแล้ว | ถูกปฏิเสธ (conflict) |
| บัญชีที่ไม่อยู่ใน `ADMIN_EDITOR_EMAILS` | เขียนไม่ได้ (403) |

| | 1 เท่า (116,004 action_logs, 47 MB) | 3 เท่า (348,012 action_logs, 142 MB) |
|---|---|---|
| ฐานข้อมูล | ไม่จำกัด | 1 CPU, 1 GB |
| อัปโหลด + dry run | 11–21 วินาที | 35–36 วินาที |
| นำเข้าจริง | 2.9–3.2 วินาที | 8.5–10.2 วินาที |
| request ช้าสุด | 6.8 วินาที | 10.2 วินาที |
| request ใหญ่สุด | 391 KB | 391 KB |
| ผู้เล่นจำลองทำแบบทดสอบวนระหว่างนั้น | สำเร็จ 4/4 รอบ (3 รอบซ้อนกับการนำเข้าจริง) | สำเร็จ 8/8 รอบ (2 รอบซ้อน) |
| สำรอง (`pg_dump`) | 6.4 MB, 5 วินาที | 18.8 MB, 8 วินาที |
| กู้ลงฐานเปล่า จำนวนแถวตรง | 3 วินาที | 4 วินาที |

role ที่ PostgREST ใช้จำกัด `statement_timeout` ไว้ 8 วินาที การนำเข้าที่ใช้ 10.2 วินาทีไม่ถูกตัด แปลว่า timeout 5 นาทีของ function ทำงานบน image จริง

**ข้อกำหนดของ reverse proxy:** ต้องส่ง `Host` หรือ `X-Forwarded-Host` เป็นชื่อโดเมนจริง ไม่เช่นนั้นฟอร์ม login ตอบ 500 (`Invalid Server Actions request`) ทีมเคย login `/admin` ผ่านโดเมนจริงเมื่อ 9 ธ.ค. จึงอนุมานว่า proxy ของ CAMT ส่งค่านี้อยู่แล้ว

ยังไม่ได้ทดสอบ: ค่าจริงของ reverse proxy CAMT (ขนาด request และเวลารอสูงสุด), ทรัพยากรจริงของเครื่อง CAMT

## ผลทดสอบรอบแรก (2026-12-10, Docker ในเครื่อง)

Postgres 15 + PostgREST v14.18 + GoTrue + แอปที่ build จาก `docker/Dockerfile` ข้อมูลสังเคราะห์ขนาดใกล้ของจริง: 1,293 sessions, 116,004 action_logs, 42.5 MB

| ขั้น | เวลา |
|---|---|
| อัปโหลด + dry run | 21–26 วินาที |
| นำเข้าจริง | 8 วินาที |

คำสั่ง import ใช้ 3.55 วินาทีขณะที่ role จำกัด `statement_timeout` ไว้ 2 วินาที และไม่ถูกตัด เพราะ function ตั้ง timeout ของตัวเอง 5 นาที

## เอาไปใช้กับโปรเจกต์อื่น

เงื่อนไข: Next.js + Supabase (PostgREST + Auth) ที่เข้าถึงฐานได้ผ่านแอปหรือ Portainer เท่านั้น

| ส่วน | ไฟล์ | ต้องแก้อะไร |
|---|---|---|
| ลำดับตารางและ key ที่ใช้ import | `admin_import_tables()` ใน `docs/sql/admin-data.sql` | แก้รายชื่อตาราง |
| รายการตารางอ้างอิงที่ต้องตรงกัน | `admin_import_run` ข้อ 2 | แก้รายชื่อ |
| งานแก้ที่อนุญาต | `admin_apply_edit`, `admin_write_row`, `editSchema` ใน `src/lib/adminData/ops.ts` | เขียนตามโดเมนของโปรเจกต์ |
| หน้าดูข้อมูล | `admin_overview`, `admin_search_sessions`, `admin_get_session`, `DataBrowser.tsx` | เขียนตามโดเมน |
| audit log, undo, stage/run, สิทธิ์, หน้า import | ส่วนที่เหลือ | ใช้ได้ตามเดิม |
| ติดตั้ง SQL ผ่าน Portainer | `scripts/db/camt-portainer.cjs schema` | เปลี่ยนชื่อ stack ด้วย `--stack` |
| ส่งออกจากต้นทาง | `TABLES` และ `SEED` ใน `scripts/db/cloud-to-camt.cjs` | แก้รายชื่อให้ตรงกับ SQL |

ยังไม่ได้แยกเป็น package กลาง ควรทำเมื่อมีโปรเจกต์ที่สองใช้จริง จะได้รู้ว่าส่วนไหนต่างกัน
