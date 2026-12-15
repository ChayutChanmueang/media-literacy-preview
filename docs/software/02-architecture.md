# รู้ทันสื่อ Interactive — System Architecture

**Version:** 2.0 | **Last Updated:** 2026-12-09 (ตรวจกับโค้ด `development` แอปเวอร์ชัน `0.31.2`) | **Owner:** NAPLAB Dev Team

> **สถานะการ implement (ตรวจ 2026-12-09):** โปรเซสเว็บเรียก Supabase API ทาง HTTPS ด้วย service role (`src/lib/dataApi.ts`) สำหรับทุก route ของผู้เล่น ไม่เปิด `pg` Pool แล้ว ([13](./13-supabase-api-instead-of-pooler.md)) — `pg` + `DATABASE_URL` เหลือเฉพาะ API ฝั่งเจ้าหน้าที่ (monitor, db-workload, analytics export) และสคริปต์ผู้ดูแล ผู้เล่นไม่ล็อกอิน หน้า `/admin` ใช้ Supabase Auth ตารางเปิด RLS แต่ไม่มี policy ยังไม่ใช้ Realtime และ Supabase Storage — เนื้อหาด้านล่างอัปเดตให้ตรงโค้ดแล้ว ส่วนที่ยังเป็นแผน (ไม่ได้ทำ) ระบุไว้ชัดในแต่ละหัวข้อ

เอกสารนี้อธิบายสถาปัตยกรรมระบบ (System Architecture) ของแอปพลิเคชันรู้ทันสื่อ Interactive ครอบคลุมการจัดแบ่งส่วนประกอบ การจัดวางระบบ (Deployment) และการไหลของข้อมูลหลัก โดยมีเป้าหมายเพื่อรองรับผู้ใช้ที่เป็นผู้สูงอายุในกลุ่มไลน์ชุมชน มีประสิทธิภาพสูงในพื้นที่ที่สัญญาณอินเทอร์เน็ตจำกัด และปฏิบัติตามหลักความปลอดภัยข้อมูลส่วนบุคคล (PDPA) อย่างเคร่งครัด

---

## 1. High-Level Architecture

ระบบถูกออกแบบในลักษณะ **Single Project Monorepo** โดยใช้ **Next.js ร่วมกับ TypeScript** ในการจัดการทั้ง Frontend (ผ่าน Next.js App Router Client Components) และ Backend/API (ผ่าน Route Handlers & Server Actions) ภายในโปรเจกต์เดียวกัน ทำให้อุปกรณ์เบราว์เซอร์ของฝั่งผู้ใช้เชื่อมต่อสื่อสารโดยตรงกับ Next.js Server ซึ่งประมวลผลอยู่บน **Docker Container (Node 24 Alpine)** แล้วเชื่อมต่อเข้ากับ **Supabase (PostgreSQL Database)** หรือบริการภายนอก:

```mermaid
flowchart TD
    subgraph Container ["Docker Environment: node:24-alpine"]
        subgraph NextJS ["Core Framework Layer: Next.js 16 + TypeScript"]
            subgraph ClientLayer ["Client Side: Next.js App Router Components"]
                direction TB
                SPA["Next.js Pages / Client Components"]
                SW["Service Worker / Cache"]
                LS["localStorage & Cookie"]
            end

            subgraph ServerLayer ["Server Side: App Router Node.js runtime"]
                SRV["Next.js Server: Port 8080"]
                API["API Route Handlers / Server Actions"]
                SRV --- API
            end
        end
    end

    subgraph PortainerHost ["CAMT Portainer / Host Machine"]
        HOST_PORT["Mapped Host Port: 10980:8080"]
        HOST_PORT --- SRV
    end

    subgraph DatabaseLayer ["Backend Service Layer: Supabase / PostgreSQL"]
        DB[("Supabase / Postgres Database")]
    end

    subgraph External ["External Services"]
        YT["YouTube Vertical Video Player"]
        LN["LINE In-App Browser & Share"]
    end

    SPA -->|1. Request Page / Navigation| SRV
    SRV -->|2. Render Client Components / Server-side HTML| SPA
    SPA -->|3. Play Video| YT
    SPA -->|4. Share Links| LN
    SPA -->|5. Call API /api/... or Server Actions| API
    API -->|6. Query & Update Data via Supabase API| DB
    SPA -.->|Read/Write State| LS
    SPA -.->|Offline Mode Support| SW
```

---

## 2. Component Detail

### 2.1 Client Layer (Next.js App Router Client Components)
สถาปัตยกรรมฝั่งผู้ใช้เน้นความมีน้ำหนักเบาและตอบสนองได้รวดเร็ว (Mobile-First):
- **Next.js Client Components (TypeScript):** ส่วนติดต่อผู้ใช้ พัฒนาด้วย React ภายใต้ Next.js App Router ซึ่งจะทำ Code-Splitting และ Server-Side Rendering (SSR) / Static Site Generation (SSG) อัตโนมัติ เพื่อรีดประสิทธิภาพในการดาวน์โหลดครั้งแรกบนเครือข่ายมือถือ 3G
- **UI & Styling Stack:** **Tailwind CSS v4** + design tokens/text styles ใน `src/app/globals.css` (ตาม [07-typography](../wiki/design/07-typography.md)) และคอมโพเนนต์ที่เขียนเองในโปรเจกต์ (`Button3D`, `GamePopupShell`, `GameSolutionCard` ฯลฯ) ไอคอนจาก `lucide-react` — **ไม่ได้ใช้ shadcn/ui / Radix** (เคยอยู่ในแผน)
- **Form & Data Validation:** **React Hook Form** ใช้ในฟอร์มกรอกชื่อเล่น (`NameEntryPopup`, หน้ากระดานคะแนน, หน้าใบประกาศ) — หน้า onboarding (ยินยอม/อายุ/สถานที่) เป็นปุ่ม/dropdown ธรรมดา; **Zod** schemas อยู่ที่ `src/lib/validations.ts` ใช้ตรวจข้อมูลที่ API (เช่น `/api/leaderboard`) และใน service ฝั่ง client
- **Progressive Web App (PWA):** `@ducanh2912/next-pwa` (ตั้งค่าใน `next.config.ts`) precache static assets และ runtime cache หน้า/RSC แบบ NetworkFirst ส่วนไฟล์เสียง `/audio/*` แบบ CacheFirst (64 ไฟล์ / 30 วัน) — `/admin`, `/api/admin` และ `/supabase` เป็น NetworkOnly (ไม่แคชข้อมูลเจ้าหน้าที่) ดูหัวข้อ 6
- **Hybrid Persistence Store:** ผสมผสานการใช้ `localStorage` และ Cookie (`SameSite=Lax`, `Max-Age` 1 ปี) ในการรักษาสถานะ `session_id`, `age_range` และความคืบหน้าของบทเรียน (`src/services/progressService.ts`) ป้องกันการสูญหายของข้อมูลจากการเคลียร์แคชโดยอัตโนมัติบน LINE In-App Browser
- **Edge Proxy (`src/proxy.ts`):** ทำงานก่อนทุกหน้า — ตั้งคุกกี้โหมด (`naplab_ml_app_mode`) จาก `/?code=…`, คุกกี้ cohort และ staff, ส่งผู้ที่ยังไม่ผ่าน onboarding ไป `/consent`, ส่ง `/pretest` ไปแบบประเมินก่อนเรียนในโหมดวิจัย และ guard `/admin` (ยังไม่ล็อกอิน → `/admin/login`) — ไม่วิ่งกับ `/api/*` และไฟล์ static

### 2.2 Backend & Server API Layer (Next.js API Route Handlers)
- **TypeScript Backend:** Next.js รันสภาวะแวดล้อม Node.js หลังบ้านเพื่อทำ API Service ในตัวโดยไม่ต้องมี Backend Service แยกต่างหาก 
- **Next.js Route Handlers:** REST API แยกไฟล์ตาม path ใต้ `src/app/api/` (ตรวจ 2026-12-09):
  * ผู้เล่น (ผ่าน `dataApi.ts` → Supabase API):
    * `sessions` `POST` — บันทึกอายุ/consent/พื้นที่ที่เลือก + `app_mode`, `cohort_code`
    * `page-views` `POST` — ประวัติการเข้าหน้าจอและ duration
    * `action-logs` `POST` event log, `GET` สรุปเชิงวิเคราะห์ — ดู [03-data-schema.md § Analytics API](./03-data-schema.md#analytics-api-get-apiaction-logs)
    * `lesson-progress` `POST` — ดาว/ความคืบหน้า (RPC `upsert_lesson_progress`)
    * `self-assessment` `POST` / `GET` — แบบประเมินก่อน/หลังเรียนโหมดวิจัย (RPC `save_self_assessment_submission`) ดู [10](./10-research-pre-post-backend.md)
    * `game-results` `POST` (จำกัดความถี่ในโปรเซส), `leaderboard` `GET`, `leaderboard/games` `GET` — กระดานคะแนน ดู [08](./08-leaderboard-add-game.md)
    * `quiz-questions` `GET`, `quiz-attempts` `POST`, `quiz-answers` `POST` — pretest/posttest แบบเลือกตอบ (กลุ่มทดสอบโหมดปกติ)
    * `staff/unlock` `POST` — ตรวจ PIN `STAFF_MODE_PIN` เปิดสวิตช์โหมดสำหรับเจ้าหน้าที่
    * `health` `GET`
  * เจ้าหน้าที่: `admin/export` `POST` (ตรวจ Supabase Auth session แล้วเรียก Edge Function `ml_functions`), `admin/monitor` `GET`, `admin/db-workload` `GET`, `analytics/export` `GET` (ต้องมี `ANALYTICS_EXPORT_KEY`) — ดู [12](./12-data-export-page.md)
- **Supabase proxy (`src/app/supabase/[...path]/route.ts`):** ส่งต่อเฉพาะ `auth/v1/` และ `rest/v1/` ไป Supabase (`SUPABASE_INTERNAL_URL` / `SUPABASE_URL`) ให้หน้า `/admin` ใช้ Supabase Auth ผ่านโดเมนเว็บเดียวกัน
- **ไม่ใช้ Server Actions** — ทุกการเขียนข้อมูลผ่าน Route Handlers ข้างต้น

### 2.3 Backend Service Layer (Postgres / Supabase)
- **Database (PostgreSQL บน Supabase cloud หรือ self-host) — ใช้จริง:** route ของผู้เล่นเขียน/อ่านผ่าน PostgREST + RPC ด้วย `SUPABASE_SERVICE_ROLE_KEY` (`src/lib/dataApi.ts`: `insertRow`, `upsertRow`, `selectRows`, `callRpc`, `ensureSession`) — `src/lib/database.ts` (`pg` Pool, parameterized query) เหลือใช้เฉพาะ API เจ้าหน้าที่และสคริปต์ใน `scripts/`; DDL อยู่ที่ [`docs/supabase-schema.sql`](../supabase-schema.sql)
- **Authentication — เฉพาะเจ้าหน้าที่:** ผู้เล่นเป็น no-login/นิรนามผ่าน client-generated session UUID (`progressService`); หน้า `/admin/*` ใช้ **Supabase Auth** (`@supabase/ssr`, proxy refresh session) — API ของผู้เล่นไม่มี auth guard แต่ตารางเปิด RLS ไม่มี policy จึงเขียนได้ผ่านเซิร์ฟเวอร์ (service role) เท่านั้น (ดู [US-SEC-01](../agile/user-stories/archives/US-SEC-01.md))
- **Storage — ยังไม่ต่อ (แผน):** ตั้งใจใช้เก็บภาพใบประกาศ แต่ปัจจุบัน `CertificateScreen` แชร์เป็นลิงก์ข้อความ LINE ยังไม่ได้ generate/อัปโหลดรูป
- **Real-time — ยังไม่ใช้ (แผน):** ตั้งใจใช้ซิงก์สถิติ Facilitator Dashboard ในอนาคต

### 2.4 External Integration
- **YouTube IFrame API:** ฝังตัวเล่นวิดีโอแนวตั้ง (9:16) ในหน้าแอปพลิเคชัน และดักจับความก้าวหน้าการรับชมเพื่อระบุว่าดูวิดีโอจบเรียบร้อยแล้วหรือไม่
- **LINE In-App Browser:** สภาพแวดล้อมที่ออกแบบมารองรับการแสดงผลของ WebView LINE

### 2.5 Container & Deployment Architecture (Docker & Portainer)
- **Multi-stage Build Strategy (`docker/Dockerfile`):**
  1. `dependencies` (Base: `node:24-alpine`): ติดตั้ง npm packages สำหรับการ build ด้วย `--legacy-peer-deps`
  2. `build`: ทำการ build bundle (`npm run build`) โดยกำหนด `ARG BUILD_DATABASE_URL=postgresql://build:build@localhost:5432/build` เป็น placeholder ป้องกันไม่ให้ Next.js ถอนตัวเนื่องจากไม่มีค่า database ในขั้นตอนดึง metadata
  3. `runner`: สร้างคอนเทนเนอร์ขนาดเล็กสุด คัดลอกเฉพาะ `.next`, `public`, `node_modules`, `package.json` แล้วรัน `npm run start` บนพอร์ต `8080`
- **Dynamic Runtime Environment Control:**
  - รองรับตัวแปรผ่าน Environment Variables ของ Portainer (`docker/docker-compose.portainer.yml`): `APP_MODE`, `RESEARCH_ACCESS_CODE`, `STAFF_MODE_PIN`, `SUPABASE_URL`, `SUPABASE_INTERNAL_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (ห้ามขึ้นต้น `NEXT_PUBLIC_`), `DATABASE_URL` (เฉพาะส่วนเจ้าหน้าที่), `ANALYTICS_EXPORT_KEY`, `ENABLE_DEV_HUB`, `NEXT_PUBLIC_ENABLE_DEV_HUB`
  - หน้า `/dev/games` อ่านค่า `ENABLE_DEV_HUB` ฝั่งเซิร์ฟเวอร์แบบ dynamic (`force-dynamic`) ทำให้สามารถเปิด/ปิดการเข้าถึง Tool หน้างาน Production ได้จาก Portainer dashboard ทันทีโดยไม่ต้อง Rebuild Docker Image
- **Deployment Topology Options:**
  - **Local Development / Container Test (`docker/docker-compose.yml`):** แมปพอร์ต `8080:8080` และมีทางเลือกสปินอัป Postgres 15 local container พร้อม mount DDL script `docs/supabase-schema.sql`
  - **CAMT Production Stack (`docker/docker-compose.portainer.yml`):** สปินอัปเฉพาะ web container `ageconnect-ml-318` จาก Docker Hub image (`naplabstudio/media-literacy:latest`) แมปพอร์ตโฮสต์ `10980:8080` ต่อตรงไปยัง Supabase Cloud Database

---

## 3. Data Flow & Subsystems

### 3.1 การไหลของข้อมูลการสร้าง Session (Onboarding Flow)
การสร้างผู้ใช้งานและยืนยันตำแหน่งภายใต้กฎหมายคุ้มครองข้อมูลส่วนบุคคล (PDPA) มีขั้นตอนการสื่อสารข้อมูลดังนี้:

```mermaid
sequenceDiagram
    autonumber
    actor Elder as ผู้สูงอายุ
    participant Browser as Client Browser (LINE)
    participant API as Next.js Server API
    participant DB as Supabase

    Elder->>Browser: แตะลิงก์เข้าสู่หน้าเว็บครั้งแรก
    Browser->>API: ส่ง HTTP Get Request เพื่อขอหน้าเว็บ
    API-->>Browser: ตอบกลับหน้า HTML และ JS Client Components
    Browser->>Browser: ตรวจสอบความยินยอม (Consent Page)
    Note over Browser: ผู้ใช้ยืนยันอายุ และเลือกจังหวัด/อำเภอ/ตำบลเอง
    Elder->>Browser: ยินยอมและยืนยันข้อมูล
    Browser->>API: เรียก API บันทึกเซสชัน POST /api/sessions (อายุ, พื้นที่ที่เลือก)
    API->>DB: บันทึกข้อมูลลงตาราง sessions
    DB-->>API: ยืนยันสำเร็จ
    API-->>Browser: ส่งกลับ session_id และบันทึกลง Cookie / LocalStorage
    Browser->>Elder: โหมดวิจัย → แบบประเมินก่อนเรียน (/self-assessment/pre) · โหมดปกติ → หน้าเลือกโหมด (/lessons) (กลุ่มทดสอบ → /pretest)
```

### 3.2 ระบบประมวลผลพฤติกรรมการใช้งาน (Asynchronous Event Logging)
เพื่อความเร็วในการแสดงผลฝั่ง Client ทุกการส่งสถิติพฤติกรรมผู้ใช้จะไม่บล็อกการทำกิจกรรมบนจอภาพ:

1. **ดักจับพฤติกรรม (Client-side Listeners):** ระบบตรวจจับการกดปุ่ม (เช่น ปุ่มเล่นเสียงอ่าน, ปุ่มข้าม, ปุ่มแชร์ดาว)
2. **คิวส่งข้อมูล (Async Queue):** `loggingService.logEvent(...)` ส่ง POST แบบไม่รอผลลัพธ์ — ส่งไม่สำเร็จเก็บคิวใน `localStorage` แล้วส่งใหม่เมื่อเกิด event `online` (ไม่ได้ทำผ่าน Service Worker)
3. **จัดเก็บ (DB Insertion):** REST API `/api/action-logs` รับข้อมูล แล้วบันทึกเข้าตาราง `action_logs` ผ่าน Supabase API

### 3.3 การไหลของข้อมูลการทำ Pre-test / Post-test (Pretest/Posttest Flow)
> **หมายเหตุ (2026-12-09):** แผนภาพนี้คือ pretest/posttest แบบเลือกตอบ (`/pretest`, `/posttest`, `QuizScreen`) ซึ่งตอนนี้ใช้เฉพาะกลุ่มทดสอบในโหมดปกติ — **โหมดวิจัยใช้แบบประเมินตนเอง** (`/self-assessment/{pre,post}` → คิว `selfAssessmentService.submit()` → `POST /api/self-assessment` → RPC `save_self_assessment_submission` ลงตาราง `self_assessment_*`) ดูลำดับเต็มที่ [10 — Research Pre/Post Backend](./10-research-pre-post-backend.md)

ระบบข้อสอบก่อนเรียนและหลังเรียน (แบบเลือกตอบ) จะดึงข้อมูลโครงสร้างข้อสอบและส่งผลคะแนนคืนแบบสองทิศทางดังนี้:

```mermaid
sequenceDiagram
    autonumber
    actor Elder as ผู้สูงอายุ
    participant Browser as Client Browser (LINE)
    participant API as Next.js Server API
    participant DB as Supabase

    Browser->>API: ดึงรายการข้อสอบและตัวเลือก GET /api/quiz-questions?type=pretest|posttest
    API->>DB: ดึงตาราง quiz_questions + quiz_options
    DB-->>API: ส่งข้อมูลข้อสอบและเฉลยกลับ
    API-->>Browser: ส่งข้อสอบและตัวเลือกให้ Client
    Browser->>Browser: แสดงผลข้อสอบทีละข้อ
    Elder->>Browser: เลือกตอบคำถามจนครบทุกข้อ
    Browser->>Browser: คำนวณคะแนนรวมฝั่ง Client
    Browser->>API: บันทึกรอบการสอบ POST /api/quiz-attempts (session_id, test_type, score)
    API->>DB: เพิ่มข้อมูลลงตาราง quiz_attempts
    DB-->>API: ส่งกลับ attempt_id ล่าสุด
    API-->>Browser: ส่งกลับ attempt_id
    Browser->>API: ส่งรายละเอียดคำตอบ POST /api/quiz-answers (attempt_id, answers)
    API->>DB: บันทึกข้อมูลคำตอบรายข้อลงตาราง quiz_answers
    DB-->>API: บันทึกเสร็จสมบูรณ์
    API-->>Browser: ยืนยันผลลัพธ์
    Browser->>Browser: นำทางเข้าสู่หน้าจอถัดไป (หน้าเลือกบทเรียน / หน้าใบประกาศ)
```

### 3.4 ระบบจัดเก็บ Log การเข้าใช้งานหน้าเว็บ (User Access Logging Flow)
เพื่อวัดอัตราผู้ใช้ถอนตัว (Drop-off Rate) และปริมาณการเข้าใช้งานหน้าเว็บแต่ละส่วน:
1. **การเข้าหน้าเว็บ (Page Entry):** ทันทีที่มีการนำทางหน้าจอใหม่ใน Next.js App Router, ระบบ Client จะทำการบันทึก Page URL และประทับเวลาเริ่มต้น จากนั้นทำการส่ง Asynchronous POST ไปยัง `/api/page-views` เพื่อบันทึกเป็นแถวข้อมูลเริ่มต้น
2. **การออกหน้าเว็บ (Page Exit / Page Transition):** เมื่อผู้ใช้กดเปลี่ยนหน้าหรือปิดหน้าต่างเบราว์เซอร์, Client จะดักจับ Event การเปลี่ยน route หรือ unload เพื่อจับเวลาที่อยู่บนหน้านั้น และส่งคำร้อง POST ไปยัง `/api/page-views` เพื่ออัปเดตช่องข้อมูลเวลาใช้งานสะสม (`duration_seconds`)
3. **การประมวลผลออฟไลน์:** หากไม่มีสัญญาณเน็ต ข้อมูล Log การเข้าใช้จะสะสมใน Queue ของ LocalStorage เช่นเดียวกับระบบพฤติกรรม และพร้อมอัปโหลดซิงก์เมื่อกลับมาเชื่อมต่อเครือข่ายสำเร็จ

---

## 4. Security & Compliance (PDPA)

สถาปัตยกรรมด้านความปลอดภัยนี้ถูกออกแบบขึ้นเพื่อปกป้องผู้เล่นสูงวัยและปฏิบัติตามกฎหมาย:
1. **การปฏิเสธการระบุตัวตน (Anonymity by Default):** แอปพลิเคชันไม่มีช่องทางการป้อนข้อมูลชื่อจริง นามสกุลจริง เบอร์โทรศัพท์ หรือเลขประจำตัวใด ๆ
2. **สิทธิ์ในการระบุพื้นที่ (Consent-Based Location):** ผู้เรียนเลือกจังหวัด/อำเภอ/ตำบลเองจากรายการ ระบบไม่ขอสิทธิ์ GPS และไม่เก็บพิกัดละติจูด/ลองจิจูดจากเบราว์เซอร์ ระบบไม่เก็บ IP ดิบเข้าฐานข้อมูลใด ๆ
3. **การป้องกันฐานข้อมูล (Server-managed Security):** การเขียนข้อมูลทั้งหมดต้องวิ่งผ่าน REST API ของระบบหลังบ้าน ไม่ได้เปิดสิทธิ์ให้ Client คิวรีฐานข้อมูลโดยตรง — ตารางเปิด RLS โดยไม่มี policy (anon key อ่าน/เขียนไม่ได้) เซิร์ฟเวอร์ใช้ service role key ที่ไม่ส่งไปเบราว์เซอร์
4. **ชื่อเล่นบนกระดานคะแนน:** ผู้เล่นพิมพ์ชื่อเล่นเองโดยสมัครใจเมื่อเลือกเก็บคะแนน (ไม่บังคับ) — โหมดวิจัยไม่ถามเก็บคะแนน
5. **ข้อมูลเจ้าหน้าที่:** ดาวน์โหลดข้อมูลได้เฉพาะผู้ที่ล็อกอิน Supabase Auth ที่ `/admin`; Service Worker ไม่แคช `/admin`, `/api/admin`, `/supabase`

---

## 5. Testing Strategy (แนวทางการทดสอบระบบ)

การทดสอบแบ่งตามเฟรมเวิร์ก (รายชื่อไฟล์ตรวจ 2026-12-09):

### 5.1 Unit / Integration (Vitest — `npm test`, `src/tests/unit/`)
- **ตรรกะสายบทเรียนและโหมด:** `flow.test.ts`, `appMode.test.ts`, `videos.test.ts`
- **ตรรกะเกม:** `g13Game.test.ts`, `g20PanToss.test.ts`, `match-ring.test.ts`, `seededRandom.test.ts`, `gameViewport.test.ts`, `logic.test.ts`
- **ข้อมูล/API:** `supabase-api.test.ts` (route ที่เรียก `dataApi`), `self-assessment-api.test.ts`, `self-assessment-service.test.ts`, `self-assessment-scripts.test.ts`, `api-client-session-order.test.ts`, `database.test.ts`, `leaderboard-player.test.ts`, `local-leaderboard.test.ts`
- **เจ้าหน้าที่:** `data-export.test.ts`, `analytics-export.test.ts`, `admin-monitor.test.ts`, `admin-db-workload.test.ts`, `staff-admin-script.test.ts`
- **UI guard:** `typography-guard.test.ts` (อ่าน JSX tree ห้ามขนาดตัวอักษรนอก text styles), `typography.test.ts`, `thaiWordJoin.test.ts`, `audio.test.ts`

### 5.2 End-to-End (Playwright — `npm run test:e2e`, `src/tests/e2e/`)
- `journey.spec.ts` — เส้นทางผู้เล่นตั้งแต่หน้าแรก/consent จนเล่นเกม รวม guard ของ proxy
- `self-assessment.spec.ts` — แบบประเมินก่อน/หลังเรียนโหมดวิจัย (ลำดับข้อคงที่, กันทำซ้ำ)
- `fun-game-over-flow.spec.ts`, `fun-game-leaderboard.spec.ts` — จบเกมสนุก → เก็บคะแนน/ไม่เก็บ → กระดานคะแนน (รวมโหมดวิจัยที่ไม่ถาม)
- `fun-game-viewport.spec.ts` — เกมสนุกย่อตามจอเล็ก/จอเตี้ยใน LINE
- `typography.spec.ts` — ทุกหน้าแรก/ลงทะเบียน + ทุกเกมใน dev hub ใช้ Noto และขนาดอยู่ในชุด style
- `audio.spec.ts`, `floating-menu.spec.ts`

> ยังไม่มี E2E สำหรับโหมดออฟไลน์/Service Worker และหน้าใบประกาศ (เคยอยู่ในแผน)

---

## 6. PWA & Offline-First Strategy (กลยุทธ์การทำ PWA และระบบทำงานออฟไลน์)

> อัปเดต 2026-12-09: หัวข้อนี้เขียนใหม่ให้ตรงสิ่งที่ทำจริง — ชื่อหัวข้อคงเดิมเพื่อไม่ให้ลิงก์เก่าเสีย

ระบบทำงานออนไลน์เป็นหลัก — ส่วนที่ช่วยเมื่อเน็ตไม่เสถียรมีดังนี้:

### 6.1 Service Worker (`@ducanh2912/next-pwa`, ตั้งค่าใน `next.config.ts`)
- **Precache:** JS chunks, CSS และ static assets ที่ build ได้ (ยกเว้น `public/audio/`)
- **Runtime cache:**
  - หน้าและ RSC payload (`pages`, `pages-rsc`, `pages-rsc-prefetch`) แบบ **NetworkFirst** หมดอายุ 24 ชม. พร้อม plugin กัน "no-response" เมื่อออฟไลน์
  - ไฟล์เสียง `/audio/*.{mp3,wav,ogg}` แบบ **CacheFirst** (64 ไฟล์ / 30 วัน) — ไฟล์เสียงที่ปล่อยแล้วห้ามแก้ใต้ชื่อเดิม (ดู [11](./11-audio-system.md))
  - `/admin`, `/api/admin`, `/supabase` แบบ **NetworkOnly** (ไม่แคชข้อมูลเจ้าหน้าที่)
  - `/api/*` ของผู้เล่นไม่แคช
- LINE WebView บน iOS/Android ปัจจุบันรัน Service Worker ได้ ข้อจำกัดคือไม่มีปุ่ม "เพิ่มลงหน้าจอโฮม" (A2HS)

### 6.2 คิวข้อมูลเมื่อส่งไม่สำเร็จ
- **Event log:** `loggingService` เก็บ log ที่ส่งไม่ได้ใน `localStorage` และส่งใหม่เมื่อเกิด event `online`
- **แบบประเมินโหมดวิจัย:** `selfAssessmentService.submit()` เป็นคิวที่ไม่ทิ้งข้อมูล (ห้ามยิง API ตรงจากหน้า UI) ดู [10](./10-research-pre-post-backend.md)
- **ความคืบหน้า/ดาว:** เก็บในเครื่องเสมอ (Hybrid localStorage + Cookie) ส่งขึ้นเซิร์ฟเวอร์ไม่สำเร็จก็ยังเล่นต่อได้
- **กระดานคะแนน:** มีปุ่มลองใหม่เมื่อส่งคะแนนไม่สำเร็จ

### 6.3 ยังไม่ได้ทำ (เคยอยู่ในแผน v1)
- คิวออฟไลน์บน IndexedDB, แถบ/Toast แจ้ง "กำลังทำงานออฟไลน์", แคชคำถาม pretest/posttest ไว้ทำต่อแบบออฟไลน์, Phaser — ไม่มีในโค้ด

---

## Related Documents
- System Design: [System Design](./01-system-design.md)
- Data Schema: [Data Schema](./03-data-schema.md)
- Concept: [Concept & Architecture](../gdd/00-concept.md)
