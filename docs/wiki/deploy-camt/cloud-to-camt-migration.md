# ย้ายฐานข้อมูลจาก Supabase Cloud มา CAMT (Runbook)

**สถานะ (2026-12-09):** production ถูกสลับมาใช้ Supabase self-host บน CAMT แล้ว (ตรวจจาก `/api/monitor/db-workload` ได้ `maxConnections` 100 เดิม 60 บน Cloud) แต่ **ข้อมูลของกิจกรรมวันที่ 9 ธ.ค. ยังอยู่บน Cloud เท่านั้น** (pre 103 / post 85 และ event log) ฐาน CAMT เริ่มว่าง มีเฉพาะข้อมูลทดสอบหลังสลับ

เอกสารนี้เป็นแผน ยังไม่มีการย้ายข้อมูลจริง และห้ามลบข้อมูลบน Cloud จนกว่าจะตรวจครบตามข้อ 5

## 1. ข้อมูลที่ต้องย้าย

| ตาราง | หมายเหตุ |
|---|---|
| `sessions` | กรอง `cohort_code <> 'zz-test-20261209'` (ข้อมูลทดสอบ load test) |
| `self_assessment_submissions`, `self_assessment_answers` | ตามหลัง `sessions` (`ON DELETE RESTRICT` / `CASCADE`) |
| `elderly_self_assessment_submissions`, `elderly_self_assessment_answers` | คำตอบของ `elderly_research_v1` (US-CF-63) — รัน `docs/sql/elderly-research-v1.sql` ทั้ง Cloud และ CAMT ก่อน export |
| `action_logs`, `page_views`, `lesson_progress`, `player_info`, `quiz_attempts`, `quiz_answers` | เฉพาะแถวที่ `session_id` อยู่ใน `sessions` ที่ย้าย |
| `game_id` | ที่ `player_info.gid` อ้างถึง |
| ไม่ต้องย้าย | `self_assessment_item_sets/items`, `quiz_questions/options` (ลง seed ด้วย `docs/supabase-schema.sql` อยู่แล้ว ตรวจให้ตรงกับ Cloud) |
| บัญชี `/admin` | อยู่ใน `auth.users` ของ Cloud ย้ายไม่ได้ตรงๆ ให้สร้างใหม่ด้วย `node scripts/staff-admin.mjs` |

## 2. ก่อนย้าย

1. ตั้งเวลานอกกิจกรรม และแจ้งทีมว่าช่วงนั้นห้ามมีผู้เล่น (เขียนลงทั้งสองฝั่งไม่ได้)
2. สำรอง Cloud (`pg_dump` ทั้งฐาน) เก็บนอก git และอย่าลบ
3. ยืนยันว่า `docs/supabase-schema.sql` ถูกใช้กับฐาน CAMT แล้ว และจำนวนข้อแบบประเมินตรงกับ Cloud
4. นับแถวต้นทางต่อตาราง (ไม่นับ cohort ทดสอบ) เก็บไว้เทียบ

## 3. ย้าย

ใช้การเชื่อมต่อตรงพอร์ต 5432 ของ Cloud (ไม่ผ่าน pooler) ส่งออกด้วย `\copy (SELECT ...) TO file` ตามลำดับตารางแม่ก่อนลูก แล้ว `\copy ... FROM file` เข้า CAMT ตัวอย่างสำหรับ `sessions` และตารางลูก:

```sql
-- ต้นทาง (Cloud)
\copy (SELECT * FROM public.sessions WHERE cohort_code IS DISTINCT FROM 'zz-test-20261209') TO 'sessions.csv' CSV HEADER
\copy (SELECT a.* FROM public.action_logs a JOIN public.sessions s ON s.id = a.session_id
       WHERE s.cohort_code IS DISTINCT FROM 'zz-test-20261209') TO 'action_logs.csv' CSV HEADER
-- ทำแบบเดียวกันกับ page_views, lesson_progress, player_info, quiz_attempts,
-- self_assessment_submissions (answers ตามด้วย submission_uuid + item_set)
```

ข้อควรระวัง: `action_logs.session_id` ที่เป็น `NULL` (แถวที่ไม่มี session) ต้องส่งออกแยก; ลำดับ `COPY` ต้องผ่าน foreign key; หลังนำเข้าให้รีเซ็ต sequence ถ้ามี

> ตั้งแต่ 2026-12-10 นำเข้าผ่านหน้าเว็บ `/admin/import` ได้ด้วย (หลัง deploy) ดู [16 — เครื่องมือ admin](../../software/16-admin-data-tools.md)

## 3.1 เครื่องมือย้ายข้อมูล (ทำเองผ่าน VPN + Portainer ของ CAMT)

ข้อจำกัดของ CAMT: stack Supabase **ไม่เปิดพอร์ตออกนอก host** (มีแต่ Envoy `api-gw` เป็นทางเข้า) เพิ่ม DNS ไม่ได้ และ Supabase Studio ไม่มีเอกสารทางการว่ารองรับการเสิร์ฟใต้ path ย่อย (ดูเหตุผลที่ไม่เอา Studio ขึ้นโดเมนแอปในหัวข้อท้ายนี้) ทางที่ใช้ได้จริงคือ **Portainer API** (`dev2.camt.cmu.ac.th`) ที่เข้าผ่าน VPN ได้อยู่แล้ว: ส่งไฟล์เข้า container `db` แล้วรัน `psql` ในนั้น รหัสผ่านฐานข้อมูลอ่านจาก env ของ container เอง ไม่ผ่านเครื่องผู้รัน

สองสคริปต์ใน `scripts/db/`:

| สคริปต์ | หน้าที่ |
|---|---|
| `cloud-to-camt.cjs` | `plan` / `export` (อ่าน Cloud อย่างเดียว ไม่รวม cohort ทดสอบ) / `sql` / `import` / `verify` |
| `camt-portainer.cjs` | `check` / `backup` / `apply` / `verify` ผ่าน Portainer ภายใน container `db` |

ขั้นตอน (ทำตามลำดับ ทุกขั้นก่อน `--commit` ไม่เขียนข้อมูลถาวร):

```bash
# 0) เปิด VPN: ~/.local/bin/cmu-vpn-proxy  (อาจขอล็อกอิน SSO เอง)  แล้วต้องมี SOCKS ที่ 127.0.0.1:1080
node scripts/db/cloud-to-camt.cjs export --out ~/ml-migration/YYYY-MM-DD     # อ่าน Cloud ~45 วินาที; โฟลเดอร์นี้มีข้อมูลผู้เข้าร่วม อยู่นอก git
node scripts/db/camt-portainer.cjs check                                      # อ่านอย่างเดียว: หา container, psql ทำงานไหม, นับแถวตอนนี้
node scripts/db/camt-portainer.cjs apply --dir ~/ml-migration/YYYY-MM-DD      # DRY RUN: รันทั้งหมดใน transaction แล้ว ROLLBACK
node scripts/db/camt-portainer.cjs apply --dir ~/ml-migration/YYYY-MM-DD --commit   # pg_dump สำรอง -> นำเข้า -> ตรวจจำนวน
node scripts/db/camt-portainer.cjs verify --dir ~/ml-migration/YYYY-MM-DD     # ตรวจซ้ำภายหลัง
```

ตัวเลือก: `--stack NAME` (ค่าเริ่มต้น `ageconnect-supabase-318`), `--container NAME`, `--endpoint ID`, `--proxy host:port`, `--env FILE` (ค่าเริ่มต้น `.secrets/config/.env.gitlab-pipeline` ใช้ `PORTAINER_URL`, `PORTAINER_API_KEY`) `--commit` เขียนจริงเมื่อไม่มี `--skip-backup` จะสำรองด้วย `pg_dump -Fc` ก่อนและดาวน์โหลดไว้ที่ `~/ml-migration/backups/`

ความปลอดภัยที่ใส่ไว้: ไม่มีคำสั่งลบ/อัปเดตข้อมูลเดิม, `ON CONFLICT DO NOTHING` รันซ้ำได้, ทั้งหมดอยู่ใน transaction เดียว, ตรวจ seed แบบประเมิน (ไม่นับ `created_at`) ว่าตรงกับ Cloud ไม่เช่นนั้นหยุด, ตรวจจำนวนแถวก่อน `COMMIT`, ลบไฟล์นำเข้า (มีข้อมูลผู้เข้าร่วม) ออกจาก container ทุกครั้งแม้ล้มเหลว

ทดสอบแล้ว (2026-12-10) บน Postgres 15 ใน Docker ในเครื่อง ผ่าน Docker Engine API ชุดเดียวกับที่ Portainer ส่งต่อ: `check`, dry run (0 แถวหลังรัน), commit จริง (ตรงทุกตาราง, สำรองเป็น `PGDMP` ถูกต้อง), รันซ้ำเพิ่ม 0 แถว, seed ถูกแก้ -> หยุดและไม่เขียน, ลบ 5 แถว -> `verify` รายงานขาดและออกรหัส 2 **ยังไม่เคยรันกับ Portainer/CAMT จริง** สิ่งที่ยังไม่ยืนยัน และ `check` จะบอกทันที: (1) API key ของ Portainer ได้สิทธิ์ exec และอัปโหลดไฟล์เข้า container หรือไม่ (บางสภาพแวดล้อมปิด exec ของผู้ใช้ที่ไม่ใช่แอดมิน) (2) image `db` มี `psql`/`pg_dump` และ env `POSTGRES_PASSWORD`, `pg_hba` ยอมให้ต่อ `127.0.0.1` ด้วยรหัสผ่านนั้น (3) VPN ต่อได้

ถ้า exec ถูกปิดไว้: ใช้ `cloud-to-camt.cjs sql --dir DIR` ได้ไฟล์เดียว แล้วรัน `psql -f` เองในคอนโซลของ container `db` ใน Portainer, หรือขอให้ผู้ดูแลเปิดสิทธิ์

ข้อมูลที่ต้องย้าย (วัด 2026-12-10, ไม่รวม cohort ทดสอบ): 1,293 sessions / 116,004 action_logs / 256 submissions / 3,686 answers / 1,353 lesson_progress / 99 player_info / 12 game_id / 3 quiz_attempts ไฟล์ SQL ~55 MB

### ทำไมไม่เอา Studio ขึ้นโดเมนแอป

Studio เป็นหน้าจัดการฐานข้อมูลทั้งหมด (รัน SQL อะไรก็ได้) ป้องกันด้วยรหัส dashboard ชั้นเดียว เอกสารทางการของ Supabase อธิบาย reverse proxy ระดับโดเมนเท่านั้น และไม่พบเอกสารรองรับ base path ย่อย (ที่คาดว่าต้อง build image ใหม่ ยังไม่ได้ตรวจ) และ stack นี้ไม่เปิดพอร์ต Studio อยู่แล้ว จึงเลี่ยงทั้งความเสี่ยงและงานแก้ proxy

## 4. สลับค่าและทดสอบ

ค่า env ที่ใช้ชี้ฐาน: `DATABASE_URL`, `SUPABASE_URL` / `SUPABASE_INTERNAL_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (ใน Portainer stack) และตรวจว่ามี `MONITOR_API_TOKEN` ด้วย

## 5. ตรวจหลังย้าย (ต้องผ่านครบก่อนปิด Cloud)

1. จำนวนแถวต่อตารางตรงกับข้อ 2.4
2. `/api/monitor/self-assessment` ช่วงกิจกรรมได้ pre 103 / post 85 / ครบคู่ 85 และค่าเฉลี่ยรายคู่ 4.50 → 4.81 เท่าเดิม (ดู `docs/analytics/reports-by-date/dec09/`)
3. `scripts/dev/docker-test/run.sh smoke` กับสำเนาข้อมูลก่อน แล้ว flow เต็มบน production
4. Load test ซ้ำด้วย `node scripts/dev/load-test.cjs 10 30 60 120 170` พร้อม `scripts/dev/sample-db-workload.sh`
5. การสำรองข้อมูลอัตโนมัติของฐาน CAMT ทำงานและกู้คืนได้ (ยังไม่เคยตรวจ)

## 6. ย้อนกลับ

ไม่ลบ Cloud ระหว่างตรวจ ถ้าตรวจไม่ผ่านให้สลับค่า env ใน Portainer กลับไปชุด `.env.camt-supa-cloud` แล้ว recreate container ข้อมูลที่เขียนบน CAMT ระหว่างนั้นต้องย้ายกลับด้วยวิธีเดียวกัน

## ประเด็นที่ต้องตัดสินใจ (ไม่ใช่ของผู้ทำเอกสาร)

- ข้อมูลผู้เข้าร่วมบน Cloud (อายุ พื้นที่ คำตอบ) อยู่นอกเครื่อง CAMT: ตรวจคำยินยอมและข้อกำหนดจริยธรรมว่าระบุที่เก็บไว้หรือไม่ และกำหนดว่าจะลบสำเนาบน Cloud เมื่อใด
- ใครเป็นผู้รัน `\copy` กับ Cloud (ต้องใช้รหัสผ่านฐาน)
