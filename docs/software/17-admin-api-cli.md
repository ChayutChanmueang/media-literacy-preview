# 17 — API key และ CLI ของเครื่องมือ admin

**Status:** 🔍 In QA — ทดสอบบน Docker ในเครื่องแล้ว (2026-12-10) ยังไม่ได้ติดตั้งบน CAMT

ให้สคริปต์และ AI agent ดูและแก้ข้อมูลได้โดยไม่ต้องเปิดเบราว์เซอร์ เจ้าหน้าที่ออก API key ได้เองจากหน้าเว็บ CLI ใช้ API เดียวกับหน้า [`/admin/data`](./16-admin-data-tools.md) จึงมีกติกาเดียวกัน: แก้ได้ 3 งาน ไม่มีการลบ ต้องใส่เหตุผล ทุกการแก้เข้าประวัติและย้อนกลับได้

| ทำด้วย key ได้ | ทำด้วย key ไม่ได้ |
|---|---|
| สรุปตาม cohort, ค้นหา session, ดูราย session, ค้นชื่อผู้เล่น, ดูประวัติ | นำเข้าข้อมูล (ใช้ `/admin/import` หรือ `camt-portainer.cjs`) |
| เปลี่ยน cohort, แก้ช่วงอายุ/อำเภอ/ตำบล, แก้ชื่อบนกระดานคะแนน, ย้อนกลับ | สร้างหรือยกเลิก key, ลบข้อมูล |

## ออก key

1. ล็อกอินแล้วเปิด `/admin/api-keys` (ต้องเป็นบัญชีใน `ADMIN_EDITOR_EMAILS`)
2. ตั้งชื่อให้รู้ว่าใครหรืออะไรใช้ เลือกสิทธิ์และวันหมดอายุ

   | สิทธิ์ | อายุสูงสุด |
   |---|---|
   | อ่านอย่างเดียว | 90 วัน |
   | อ่านและแก้ไข | 30 วัน |

3. คัดลอกบรรทัดที่ขึ้นมาไปใส่ใน `.secrets/config/.env.admin-cli` **แสดงครั้งเดียว** ถ้าหายให้ยกเลิกแล้วสร้างใหม่

AI agent สร้าง key ให้ตัวเองไม่ได้ ต้องมีคนล็อกอินสร้างให้

## ใช้งาน CLI

```bash
export ADMIN_API_URL=https://ageconnect.camt.cmu.ac.th
# ใส่เมื่อเข้าโดเมนได้เฉพาะผ่าน VPN proxy (SOCKS5)
export ADMIN_API_PROXY=127.0.0.1:1080

node scripts/admin-cli.mjs overview
node scripts/admin-cli.mjs search --cohort research --limit 20
node scripts/admin-cli.mjs session <session-id>
node scripts/admin-cli.mjs players --name สม
node scripts/admin-cli.mjs history

# คำสั่งแก้ข้อมูล: ไม่ใส่ --commit จะแค่แสดงสิ่งที่จะส่ง ไม่ส่งจริง
node scripts/admin-cli.mjs set-cohort --ids <id>,<id> --to test --reason "ข้อมูลทดสอบ" --commit
node scripts/admin-cli.mjs edit-session <session-id> --age 70-79 --reason "กรอกผิด" --commit
node scripts/admin-cli.mjs rename-player <player-id> --name ผู้เล่น --reason "ชื่อไม่เหมาะสม" --commit
node scripts/admin-cli.mjs undo <audit-id> --commit
```

ผลลัพธ์เป็น JSON ถ้าถูกปฏิเสธหรือไม่สำเร็จ exit code เป็น 1

## ติดตั้งบน CAMT

ไม่มีตัวแปร env เพิ่ม

1. ติดตั้ง `docs/sql/admin-data.sql` ตาม [16](./16-admin-data-tools.md) **ก่อน** deploy image (ไฟล์เดียวกัน มีตาราง `admin_api_keys` เพิ่ม)
2. ตั้ง `ADMIN_EDITOR_EMAILS` ใน stack `ageconnect-ml-318` ตาม 16
3. deploy image ที่มีโค้ดนี้
4. ออก key แบบอ่านอย่างเดียว แล้วลอง `node scripts/admin-cli.mjs overview`

## กติกาความปลอดภัย

- ฐานข้อมูลเก็บเฉพาะค่า hash ของ key ดูย้อนหลังไม่ได้
- key ที่ถูกยกเลิกหรือหมดอายุใช้ไม่ได้ทันที
- key แบบแก้ไขได้ จะใช้ไม่ได้เลย (ทั้งอ่านและแก้) เมื่อคนที่สร้างถูกถอดจาก `ADMIN_EDITOR_EMAILS`
- **เมื่อมีคนออกจากทีม ให้ยกเลิก key ของคนนั้นด้วย** key แบบอ่านอย่างเดียวยังใช้ได้จนกว่าจะถูกยกเลิกหรือหมดอายุ
- สร้างและยกเลิก key ได้จากการล็อกอินเท่านั้น key ที่หลุดจึงสร้าง key ใหม่ให้ตัวเองไม่ได้
- การสร้าง การยกเลิก และการแก้ข้อมูลอยู่ในประวัติ ผู้แก้บันทึกเป็น `api:<ชื่อ key> (<อีเมลผู้สร้าง>)`
- ใส่ key ผิด 10 ครั้งใน 1 นาที ต้องรอ (429) การนับแยกตาม `X-Forwarded-For` ถ้า proxy ของ CAMT ไม่ส่งค่านี้ ทุกคนใช้ตัวนับเดียวกัน การ login ผ่านเว็บไม่ได้รับผล
- request ที่มี `Authorization: Bearer` ตัดสินจาก key อย่างเดียว key ผิดไม่ย้อนไปใช้การ login ของเบราว์เซอร์
- CLI รับ key จาก env หรือไฟล์เท่านั้น ไม่รับเป็น argument ไม่พิมพ์ออกจอ และส่งผ่าน `https://` เท่านั้น (`http://` ใช้ได้เฉพาะเครื่องตัวเอง)
- ใครเข้าโฟลเดอร์ secrets บน Shared Drive ได้ ใช้ key ที่เก็บไว้ในนั้นได้
- ผลของ `session`, `search` และ `players` เป็นข้อมูลรายคนของผู้เข้าร่วม ถ้าให้ AI agent เรียก ข้อมูลนั้นจะเข้าไปในบทสนทนากับ AI

ถ้าเข้าหน้าเว็บไม่ได้แต่ต้องปิด key ทั้งหมด ให้บันทึก SQL นี้เป็นไฟล์ แล้วรันด้วย `camt-portainer.cjs schema --file <ไฟล์> --commit`:

```sql
UPDATE public.admin_api_keys SET revoked_at = NOW(), revoked_by = 'break-glass' WHERE revoked_at IS NULL;
```

## เรียก API ตรง

`POST /api/admin/data` ส่ง `Authorization: Bearer <key>` และ JSON `{ "op": ..., ... }` ค่าของ `op` และ input อยู่ใน `src/lib/adminData/ops.ts` (ช่อง `api` บอกว่า key ระดับไหนเรียกได้)

## ทดสอบ

- `src/tests/unit/admin-api.test.ts`: สิทธิ์ของ key, การยกเลิกและหมดอายุ, CLI ไม่ส่งอะไรเมื่อไม่มี `--commit`
- `scripts/dev/docker-test/camt/run.sh cli` (หลัง `e2e`): สร้าง key บนหน้าเว็บ ใช้ผ่าน CLI และ reverse proxy แล้วยกเลิก บน stack แบบ CAMT ผ่าน 17/17 เมื่อ 2026-12-10
