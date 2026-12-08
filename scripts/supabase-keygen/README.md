# supabase-keygen

เครื่องมือสร้างค่าลับสำหรับ Supabase self-hosted และตรวจไฟล์ `.env.camt-supa-salf` ก่อนอัปโหลดเข้า Portainer
ไม่มี dependency ภายนอก ใช้ Node 18 ขึ้นไป

```bash
node scripts/supabase-keygen/index.mjs generate [--dry-run] [--force] [--years N]
node scripts/supabase-keygen/index.mjs check [--no-probe]
```

ไฟล์เริ่มต้น (อยู่นอก Git ทั้งคู่):

| ไฟล์ | หน้าที่ |
| :--- | :--- |
| `.secrets/config/.env.camt-supa-salf` | ค่าของแอป ใช้สร้าง/อัปเดต Portainer stack |
| `.secrets/config/.env.camt-supa-stack` | ค่าสำหรับ `.env` ของ stack Supabase (สร้างโดย `generate`) |

เปลี่ยนไฟล์ได้ด้วย `--file <path>` และ `--stack-file <path>`

## generate

สร้างและเขียนค่าต่อไปนี้ ให้ตรงกันทั้งสองไฟล์:

| ค่า | ที่มา | ไฟล์ stack | ไฟล์แอป |
| :--- | :--- | :---: | :---: |
| `JWT_SECRET` | สุ่ม 32 ไบต์ (hex) | ✔ | |
| `POSTGRES_PASSWORD` | สุ่ม 32 ตัวอักษร (ตัวอักษร+ตัวเลข ไม่ต้อง URL-encode) | ✔ | ใน `DATABASE_URL` |
| `ANON_KEY` | JWT HS256 role `anon` เซ็นด้วย `JWT_SECRET` | ✔ | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `SERVICE_ROLE_KEY` | JWT HS256 role `service_role` เซ็นด้วย `JWT_SECRET` | ✔ | `SUPABASE_SERVICE_ROLE_KEY` |
| `ANALYTICS_EXPORT_KEY` | สุ่ม 32 ไบต์ (hex) | | ✔ |

- รันซ้ำได้อย่างปลอดภัย: ค่าจริงที่มีอยู่จะถูกใช้ต่อ ไม่สร้างทับ (key เดิมใช้ต่อได้เมื่อลายเซ็นตรงกับ `JWT_SECRET`) ใช้ `--force` เมื่อต้องการสร้างใหม่ทั้งหมด ค่าเดิมจะใช้ไม่ได้อีก
- ก่อนแก้ไฟล์แอปจะสำรองเป็น `<ไฟล์>.bak`
- ไม่พิมพ์ค่าลับเต็ม ๆ ออกหน้าจอ (แสดงแบบย่อ)
- `--dry-run` ดูผลโดยไม่เขียนไฟล์

หลังสร้าง ให้คัดลอกค่าใน `.env.camt-supa-stack` ไปใส่ `.env` ของ stack Supabase **ก่อน** รัน stack
ถ้า stack รันไปแล้วด้วย `JWT_SECRET` ตัวอื่น อย่าใช้ `--force` กับค่าชุดเดิม เพราะ key เดิมจะใช้ไม่ได้

สิ่งที่เครื่องมือไม่ได้ตั้งให้: `NEXT_PUBLIC_SUPABASE_URL` (public URL ของ Kong), `STAFF_MODE_PIN`, `RESEARCH_ACCESS_CODE`

### ค่าเพิ่มเติมที่ `generate` สร้างในไฟล์ stack

- ค่าลับอื่นของ Supabase: `DASHBOARD_PASSWORD`, `SECRET_KEY_BASE`, `REALTIME_DB_ENC_KEY` (16 ตัวอักษรพอดี), `VAULT_ENC_KEY`, `PG_META_CRYPTO_KEY`, `LOGFLARE_*`, `S3_PROTOCOL_*` (ค่าตัวอย่างของ Supabase เป็นสาธารณะ ห้ามใช้)
- ตั้งค่าความปลอดภัย: `DISABLE_SIGNUP=true`, `ENABLE_EMAIL_AUTOCONFIRM=false`, `ENABLE_PHONE_SIGNUP=false`, `ENABLE_PHONE_AUTOCONFIRM=false`, `ENABLE_ANONYMOUS_USERS=false` (แอปให้บัญชี Auth ใดก็ export ข้อมูลได้ จึงต้องปิดการสมัครทุกช่องทาง)
- URL ของ stack ที่คำนวณจาก `NEXT_PUBLIC_SUPABASE_URL`: `SUPABASE_PUBLIC_URL`, `API_EXTERNAL_URL` (ต่อท้าย `/auth/v1`), `SITE_URL`
- ไฟล์ stack เดิมจะถูกสำรองเป็น `.bak` ก่อนเขียน และค่าที่คุณเพิ่มเองในไฟล์จะไม่ถูกลบ

## apply

```bash
node scripts/supabase-keygen/index.mjs apply --target <path>/docker/.env
```

ใส่ทุกตัวแปรจากไฟล์ stack ลงใน `.env` ของ stack Supabase (สำรองเดิมเป็น `.bak`) แทนการคัดลอกด้วยมือ ใช้กับ stack ที่ยังไม่เคยรัน: การเปลี่ยน `POSTGRES_PASSWORD` / `JWT_SECRET` ใน `.env` ไม่เปลี่ยนค่าที่อยู่ในฐานข้อมูลเดิม

## check

ตรวจไฟล์แอป (exit code 1 เมื่อมีข้อผิดพลาด):

- ตัวแปรที่ compose ใช้ครบ และไม่เหลือ placeholder (`<…>`, `your-…`, `change-me`)
- `NEXT_PUBLIC_SUPABASE_URL` เป็น URL สาธารณะ (ไม่ใช่ `kong`, `localhost`, IP ภายใน)
- `DATABASE_URL` อ่านได้, host เป็น `db`, รหัสผ่านตรงกับ `POSTGRES_PASSWORD`
- ANON/SERVICE_ROLE: เป็น JWT, role ถูก, ไม่หมดอายุ, ลายเซ็นตรงกับ `JWT_SECRET`, ตรงกับไฟล์ stack
- ไฟล์ stack: ค่าลับครบ, ปิดการสมัครบัญชีทุกช่องทาง, `SUPABASE_PUBLIC_URL`/`API_EXTERNAL_URL` ตรงกับ URL ของแอป
- `--local` ยอมรับ `localhost`; URL ที่มี prefix `/supabase` ผ่านได้
- ทดสอบลิงก์ด้วย anon key เท่านั้น (ไม่ส่ง service role key ออกไป):
  `/auth/v1/health` และ `/rest/v1/quiz_questions?select=id&limit=1`
  ใช้ `--no-probe` เพื่อข้าม

URL ภายใน (`http://kong:8000`, `db:5432`) ทดสอบจากเครื่อง host ไม่ได้ เครื่องมือจึงตรวจเฉพาะรูปแบบ
