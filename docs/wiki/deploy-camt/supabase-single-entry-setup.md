# Supabase self-hosted + เว็บ: ตั้งค่าแบบทางเข้าเดียว

เอกสารนี้อธิบายวิธีตั้งค่า Supabase self-hosted บนเครื่อง CAMT ที่อยู่ข้างแอป (Docker network `supabase_default`) เมื่อมีโดเมนเดียว (`https://ageconnect.camt.cmu.ac.th`) และเปิดให้เข้าถึงได้ทางหน้าเว็บเท่านั้น

คู่มือนี้ทดสอบบน Docker ในเครื่องและ Portainer CAMT (`ageconnect-supabase-318`) เมื่อ 2026-12-07
Supabase 6 services healthy และไม่มี published port. App Stack ยังไม่ cutover. HTTPS และ reverse proxy ของ CAMT ยังไม่ได้เปลี่ยน

## ภาพรวม

[Open the CAMT Portainer deployment diagram](./supabase-portainer-overview.drawio)

- gateway ของ Supabase รุ่นนี้คือ Envoy (service `api-gw`) แต่มี network alias `kong` และ `envoy` จึงใช้ `http://kong:8000` ได้
- **ไม่มี port ของ Supabase เปิดออกเครื่อง host** เหลือเฉพาะ port ของแอป
- ไม่มีโค้ดฝั่งเบราว์เซอร์เรียก Supabase ตรง ๆ proxy `/supabase` จึงเป็นทางเลือกสำรอง และส่งต่อ **เฉพาะ `/auth/v1` กับ `/rest/v1`** ห้ามส่งต่อทั้งหมด เพราะ gateway ให้บริการ Studio ที่ราก `/` ด้วย

## ค่าลับและรหัสผ่าน

| ค่า | ใช้โดย | ตั้งอย่างไร |
| :--- | :--- | :--- |
| `POSTGRES_PASSWORD` | ฐานข้อมูล และ role ภายใน (authenticator, supabase_auth_admin ฯลฯ) | keygen สร้าง **ตั้งก่อนรันครั้งแรกเท่านั้น** ถ้าเปลี่ยนทีหลังต้องเปลี่ยนในฐานข้อมูลเองด้วย |
| `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY` | เซ็นและตรวจ key ทั้งหมด | keygen สร้างเป็นชุดเดียวกัน ตั้งก่อนรัน ถ้าหมุน `JWT_SECRET` key เดิมใช้ไม่ได้ |
| `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD` | Studio (หน้า dashboard ของ Supabase) | keygen สร้างรหัสผ่านให้ ค่าตัวอย่างของ Supabase เป็นสาธารณะ ใช้ไม่ได้ |
| `SECRET_KEY_BASE`, `REALTIME_DB_ENC_KEY` (16 ตัวอักษรพอดี), `VAULT_ENC_KEY`, `PG_META_CRYPTO_KEY`, `LOGFLARE_*`, `S3_PROTOCOL_*` | service ภายในของ Supabase | keygen สร้างให้ แอปไม่ใช้ |
| `ANALYTICS_EXPORT_KEY` | สคริปต์วิจัยเรียก `/api/analytics/export` | keygen สร้าง เก็บในไฟล์แอป |
| `STAFF_MODE_PIN`, `RESEARCH_ACCESS_CODE` | โหมดเจ้าหน้าที่/โหมดวิจัยของแอป | ตั้งเอง ไม่ใช้ค่า default `research` |
| บัญชีเจ้าหน้าที่ `/admin` | อีเมล+รหัสผ่านใน Supabase Auth | สร้างโดยแอดมิน (ดูด้านล่าง) |

### ค่าที่ต้องตั้งเพื่อความปลอดภัย (keygen ใส่ให้อัตโนมัติและ `check` ตรวจ)

แอปให้ **บัญชี Auth ที่ไม่ใช่ anonymous คนไหนก็ export ข้อมูลได้** (`src/lib/adminAuth.ts`) ดังนั้นต้องไม่มีใครสมัครบัญชีเองได้:

```text
DISABLE_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
ENABLE_PHONE_SIGNUP=false
ENABLE_PHONE_AUTOCONFIRM=false
ENABLE_ANONYMOUS_USERS=false
```

ทดสอบแล้ว: ถ้าเปิดสมัครไว้ ใครก็สมัครผ่าน `/supabase/auth/v1/signup` ได้ ส่วนเมื่อตั้งค่าข้างบนจะได้ `422 signup_disabled`

URL ของ stack ต้องตรงกับ `NEXT_PUBLIC_SUPABASE_URL` ในไฟล์แอป (keygen คำนวณให้):

```text
SUPABASE_PUBLIC_URL=https://ageconnect.camt.cmu.ac.th/supabase
API_EXTERNAL_URL=https://ageconnect.camt.cmu.ac.th/supabase/auth/v1
SITE_URL=https://ageconnect.camt.cmu.ac.th
```

## เตรียมค่าลับ

ไฟล์ที่ใช้อยู่ใน `.secrets/config/` (นอก Git):

| ไฟล์ | หน้าที่ |
| :--- | :--- |
| `.env.camt-supa-salf` | ค่าของแอป (อัปโหลดเข้า Portainer stack ของแอป) |
| `.env.camt-supa-stack` | ค่าของ stack Supabase |

1. **สร้างค่า** (รันซ้ำได้ ค่าจริงเดิมถูกใช้ต่อ)
   ```bash
   node scripts/supabase-keygen/index.mjs generate
   ```
2. **ตรวจค่า**
   ```bash
   node scripts/supabase-keygen/index.mjs check --no-probe
   ```

ต้องแก้ warning ทั้งหมด โดยเฉพาะ `RESEARCH_ACCESS_CODE` และ `STAFF_MODE_PIN`

## Build custom images

> ⚠️ 2026-12-10: เลิกใช้ Docker Hub แล้ว คำสั่ง `docker push` ด้านล่างใช้ไม่ได้ ส่ง image เข้าเซิร์ฟเวอร์ผ่าน Portainer (Images > Import) แทน

DB image รวม SQL init และ Envoy image รวม config ไว้แล้ว จึงไม่ใช้ bind mount จาก Git checkout

1. Build
   ```bash
   docker build \
     -f docker/supabase-selfhost/Dockerfile \
     --target database \
     -t naplabstudio/media-literacy-supabase-db:0.1.0 \
     .

   docker build \
     -f docker/supabase-selfhost/Dockerfile \
     --target api-gw \
     -t naplabstudio/media-literacy-supabase-envoy:0.1.0 \
     .

   docker push naplabstudio/media-literacy-supabase-db:0.1.0
   docker push naplabstudio/media-literacy-supabase-envoy:0.1.0
   ```

## Deploy ผ่าน Portainer (`dev2.camt.cmu.ac.th`)

1. **Stacks → Add stack → Repository**
   - **Repository URL:** GitLab `camtcmu/naplab/Group_ML/media-literacy` (ใส่ Deploy Token / PAT หากเป็น private)
   - **Reference:** `refs/heads/main` (หรือ `refs/heads/feat/supabase-selfhost` ช่วงทดสอบ)
   - **Compose path:** `docker/supabase-selfhost/docker-compose.yml`
   - **Additional paths:** ไม่ต้องใส่ เพราะ init scripts และ Envoy config ถูกบรรจุใน custom images แล้ว
2. **Environment variables:** อัปโหลดค่าจาก `.env.camt-supa-stack` ชื่อ stack คือ `ageconnect-supabase-318` (`scripts/db/camt-portainer.cjs` หา container ฐานข้อมูลจากชื่อนี้) ส่วน network `supabase_default` ไฟล์กำหนดไว้แล้ว
3. **Deploy** แล้วตรวจ logs ของ `ageconnect-ml-db` จนกว่า initdb + schema เสร็จ และทุก container (`db`, `rest`, `auth`, `api-gw`, `meta`, `studio`) ขึ้น `healthy`
   - healthcheck ของ `db` มี `start_period: 120s`, service อื่นมี `start_period` 30–60 วินาที และทุก service retry 30 ครั้ง
   - `depends_on` ใช้ `service_started` เพื่อไม่ให้ Portainer rollback ทั้ง stack ก่อนเปิด log ได้ ส่วน `restart: unless-stopped` และ healthcheck ทำหน้าที่รอ service เพื่อนกัน
   - Envoy config อยู่ใน image
4. **ตรวจ Supabase API**
   - `db`, `rest`, `auth`, `api-gw`, `meta`, `studio` healthy
   - Published ports ของ 6 services = 0
   - Auth health และ REST query ผ่าน Envoy ด้วย `200 OK`
5. **ยังไม่แก้ App Stack** จนกว่าผ่าน backup, restore, RLS, signup-disabled และ cutover review

## สร้างบัญชีเจ้าหน้าที่ `/admin`

เมื่อปิดการสมัครและไม่เปิด port ให้จัดการผ่าน **Portainer Console ของคอนเทนเนอร์แอป** ด้วยเครื่องมือ `scripts/staff-admin.mjs` (ใช้ `SUPABASE_SERVICE_ROLE_KEY` และ `DATABASE_URL` ที่มีอยู่ในคอนเทนเนอร์แล้ว):

```bash
# จัดการบัญชีเจ้าหน้าที่ (/admin)
node scripts/staff-admin.mjs users:list
node scripts/staff-admin.mjs users:create --email "<อีเมล>" --password "<รหัสผ่านยาว>"
node scripts/staff-admin.mjs users:passwd --email "<อีเมล>" --password "<รหัสผ่านใหม่>"
node scripts/staff-admin.mjs users:delete --email "<อีเมล>"

# ตรวจฐานข้อมูล / รัน migration / ดูสรุป & ล้างข้อมูลทดสอบ
node scripts/staff-admin.mjs db:status
node scripts/staff-admin.mjs db:migrate
node scripts/staff-admin.mjs sessions:summary
node scripts/staff-admin.mjs sessions:purge-test --cohort "<cohort_code>" --confirm

# กรณีคอนเทนเนอร์เก่ายังไม่มีไฟล์สคริปต์: พิมพ์คำสั่งสั้นไปวางใน Portainer Console
node scripts/staff-admin.mjs snippet users:list
```

ตอบ `200` แปลว่าสร้างสำเร็จ แล้วล็อกอินที่ `/admin/login` ด้วยอีเมลและรหัสผ่านนั้น ทดสอบล็อกอินด้วย API แล้ว (`/auth/v1/token`) ส่วนการล็อกอินผ่านฟอร์มบนหน้าเว็บยังไม่ได้ทดสอบ

## เข้า Studio เมื่อไม่มี port เปิด

- ค่าล็อกอินคือ `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD` ในไฟล์ stack (ทดสอบแล้ว: รหัสใหม่ได้ `200` รหัสตัวอย่างเดิมได้ `401`)
- วิธีเข้า: เปิด port ผูกกับ localhost ของเครื่อง host เท่านั้น เช่น ใน override ใช้ `ports: !override ["127.0.0.1:8000:8000"]` แล้วใช้ SSH tunnel จากเครื่องของคุณ วิธีนี้ยังไม่ได้ทดสอบ
- ห้ามเปิด Studio ผ่านโดเมนสาธารณะ

## สิ่งที่ทดสอบแล้ว

| ขอบเขต | ทดสอบ | ผล |
| :--- | :--- | :--- |
| Docker local | 6 services | healthy |
| Docker local | Gateway Auth health | 200 |
| Portainer CAMT | 6 services | healthy |
| Portainer CAMT | published Supabase ports | 0 |
| Portainer CAMT | `/auth/v1/health` ผ่าน gateway | 200 |
| Portainer CAMT | REST `quiz_questions` ผ่าน gateway | 200 |
| Portainer CAMT | ตารางและ schema หลัก | ครบ |
| App Stack | Cloud → self-hosted cutover | ยังไม่ทำ |

## Troubleshooting volume เก่า

Init scripts ไม่รันซ้ำเมื่อ database volume มีข้อมูลแล้ว

- Password role ไม่ตรง: อัปเดต role password จาก `POSTGRES_PASSWORD`
- Auth migration แจ้ง `must be owner`: โอน owner ของ functions ใน `auth` ให้ `supabase_auth_admin`
- REST แจ้ง `graphql_public does not exist`: สร้าง schema และ grant usage

ขั้นตอนเดียวกันบันทึกไว้ใน NAPLAB Studio knowledge base ใต้เอกสาร `deployment/supabase-portainer-runbook.md` ของ Media Literacy

## ข้อควรระวัง

- `DATABASE_URL` ใช้ user `postgres` (สิทธิ์สูง) ควรพิจารณา role แยกสำหรับ export ในภายหลัง
- WebSocket (Realtime) ใช้ผ่าน proxy นี้ไม่ได้ และแอปยังไม่ใช้ ถ้าจะใช้ต้องเพิ่มเส้นทางและตั้ง proxy ที่รองรับ WebSocket
- รุ่นของ Supabase compose เปลี่ยนบ่อย (รุ่นนี้ใช้ Envoy ส่วนรุ่นก่อนใช้ Kong) ตรวจชื่อ service และ alias `kong` ของรุ่นที่ติดตั้งจริงก่อน
