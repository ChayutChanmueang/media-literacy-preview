# รู้ทันสื่อ Interactive — System Design

**Version:** 2.0 | **Last Updated:** 2026-12-09 (ตรวจกับโค้ด `development` แอปเวอร์ชัน `0.31.2`)
**สถานะ:** 🟢 ใช้งานจริง — Next.js 16 (App Router) + React 19 + TypeScript, ข้อมูลอยู่บน Supabase (Postgres) ที่เว็บเรียกผ่าน Supabase API ด้วย service role, deploy เป็น Docker Container (Portainer CAMT) หรือ Vercel

> **เปลี่ยนจาก v1.7 (2026-07-31):** เว็บเลิกต่อ Postgres ตรงด้วย `pg` แล้วเรียก Supabase API ทาง HTTPS ([13](./13-supabase-api-instead-of-pooler.md)) · มีโหมดวิจัย (แบบประเมินก่อน/หลังเรียนแทน pretest/posttest แบบเลือกตอบ) และสายเนื้อเรื่องแบบลำดับสเตป ([09](./09-research-pre-post-data-collection.md), [10](./10-research-pre-post-backend.md)) · กระดานคะแนนเกมสนุก ([08](./08-leaderboard-add-game.md)) · ระบบเสียงกลาง ([11](./11-audio-system.md)) · หน้าเจ้าหน้าที่ `/admin` (Supabase Auth) สำหรับดาวน์โหลดข้อมูลและดูสถานะ ([12](./12-data-export-page.md)) · ตัด shadcn/ui, Phaser และ Server Actions ออกจากคำอธิบาย เพราะไม่ได้ใช้จริง

## Subsystem Breakdown

```mermaid
flowchart LR
    subgraph Container ["Docker Container (node:24-alpine, port 8080) หรือ Vercel"]
        subgraph NextJS ["Next.js 16 + TypeScript (โปรเจกต์เดียว)"]
            PX["proxy.ts — คุกกี้โหมด/cohort/staff, guard หน้า onboarding, guard /admin"]
            subgraph Client ["Client (App Router pages + components)"]
                LP["Landing & Consent"]
                SA["Self-assessment ก่อน/หลังเรียน (โหมดวิจัย)"]
                QZ["Pretest/Posttest แบบเลือกตอบ (เฉพาะกลุ่มทดสอบ โหมดปกติ)"]
                LS["หน้าเลือกโหมด/สาย/หมวดหมู่ (/lessons)"]
                VP["Video Player"]
                GM["Game Module (G-games + GameShell/popups)"]
                LB["Leaderboard เกมสนุก"]
                AU["Audio System (Howler)"]
                FM["Facilitator Mode"]
                DH["Dev Game Hub"]
                AD["Admin: data export / monitor"]
            end
            subgraph Server ["Route Handlers (src/app/api/**)"]
                API["REST API — dataApi.ts (service role)"]
                ADM["Admin/analytics API — pg (DATABASE_URL)"]
                SBP["/supabase/* proxy — auth/v1, rest/v1"]
            end
        end
    end
    subgraph Supabase ["Supabase (cloud หรือ self-host)"]
        REST["PostgREST + RPC"]
        AUTH["GoTrue Auth (เฉพาะเจ้าหน้าที่)"]
        PG[("Postgres")]
        EF["Edge Function ml_functions (export)"]
    end
    YT["YouTube"]
    LN["LINE share"]

    LP --> API
    SA --> API
    QZ --> API
    GM --> API
    LB --> API
    VP --> YT
    AD --> SBP
    AD --> ADM
    API --> REST
    REST --> PG
    ADM --> PG
    SBP --> AUTH
    SBP --> REST
    AD -.-> EF
    LP -.-> LN
```

### 1. Landing, Consent & Session
- หน้าแรก (`/`) → ยินยอม + เลือกช่วงอายุ (`/consent`) → เลือกจังหวัด/อำเภอ/ตำบลเองจาก dropdown (`/consent/location`, ไม่ใช้ GPS) — **ไม่มีระบบ login สำหรับผู้เล่น**
- session id (UUID) สร้างฝั่ง client เก็บแบบ Hybrid ใน `localStorage` + Cookie 1 ปี ผ่าน `src/services/progressService.ts` เพราะ LINE in-app browser ชอบล้าง storage — ส่งขึ้น `POST /api/sessions` (เก็บ `app_mode` และ `cohort_code` ด้วย ดู [03](./03-data-schema.md))
- `src/proxy.ts` เป็นด่านแรกของทุก request: อ่าน/ตั้งคุกกี้โหมด (`naplab_ml_app_mode`), cohort (`naplab_ml_cohort_code`) และ staff (`naplab_ml_staff_mode`), ส่งผู้ที่ยังไม่ผ่าน onboarding กลับ `/consent`, และพาไปแบบประเมินก่อนเรียนในโหมดวิจัย

### 2. โหมดของแอป (`src/lib/appMode.ts`)
- **โหมดปกติ (`normal`, ค่าเริ่มต้น):** ผู้เล่นเลือกเองในหน้า `/lessons` — สายเนื้อเรื่อง "รู้ทันสื่อ รู้ทันเอไอ", สาย "รู้ทันภัยหลอกลวงออนไลน์" หรือโหมดอิสระ (หมวดเกมเพื่อการเรียนรู้ / เกมสนุก ฝึกสมอง / วิดีโอ)
- **โหมดวิจัย (`research`):** มีแบบประเมินตนเองก่อน/หลังเรียน และเข้าสายวิจัยอัตโนมัติ (ไม่มีคลิปในเครื่อง ไม่ถามเก็บคะแนนเกมสนุก) — เปิดได้สามทาง: env `APP_MODE=research` ทั้ง deployment, ลิงก์ `/?code=<RESEARCH_ACCESS_CODE>` หรือ `/?code=elderly_research_v1` (ตั้งคุกกี้โหมด + `cohort_code`; สองลิงก์เป็นคนละสาย ดู [06 §3.1.1](./06-session-specification.md)), หรือสวิตช์ใน drawer สำหรับเจ้าหน้าที่ (`?staff=1` / PIN `STAFF_MODE_PIN` ผ่าน `POST /api/staff/unlock`)

### 3. Lesson Sequence Engine (`src/lib/flow.ts`)
- 1 สเตป = 1 route: `/lessons/<id>/{video,game,section,score,leaderboard}`
- สาย 4 แบบ: `FLOW_SEQUENCE` (คลิป → เกม ใช้ id เดียวกัน: topic-1 → topic-6 → topic-3), `SCAM_FLOW_STEPS` (ละครสั้น + G16/G15/G17/G19), `RESEARCH_FLOW_STEPS` (`/?code=research`: การ์ดหัวข้อ + G16/G3/G15/G1/G6/G13) และ `ELDERLY_FLOW_STEPS` (`/?code=elderly_research_v1`: เหมือนกันแต่ไม่มี G13, โจทย์คงที่ใน `src/lib/researchGames.ts`) — ลำดับเต็มอยู่ใน [GDD 01-mechanics](../gdd/01-mechanics.md) หัวข้อ "สายการเล่นที่ใช้งานจริง"
- จุด resume คิดจากดาวที่บันทึกไว้ (`firstIncompleteFlowLesson`, `firstIncompleteResearchStep`, `researchResumeTarget`); ความคืบหน้าเก็บในเครื่องและส่ง `POST /api/lesson-progress`

### 4. Video Player
- YouTube IFrame API (คลิปแนวตั้ง) จับ event เล่น/จบ ใน `VideoScreen.jsx` — ข้อมูลคลิปอยู่ที่ `src/data/videos.json` (`src/lib/videos.ts`) — โหมดอิสระมีหมวด "วิดีโอ" แยก

### 5. Game Module
- แต่ละเกมเป็น component แยกตามรหัส G-number ใน `src/components/` โหลดแบบ dynamic (`ssr: false`) ใน `src/app/lessons/[id]/game/page.tsx` — รายการเกม สถานะ และสายที่แต่ละเกมอยู่ ดู [GDD 01-mechanics](../gdd/01-mechanics.md)
- ส่วนร่วม: `GameIntro`, `GameAnswerButton`, `GameSolutionCard`, `GameStageHeader`, `Button3D` (มี auto-advance), `StagePopup`, `GamePopupShell`; จบเกมเพื่อการเรียนรู้ → `LearningScorePopup` ทับหน้าเกม, จบเกมสนุก → `GameResultPopup` → popup เก็บคะแนน/กรอกชื่อ/กระดานคะแนน
- เนื้อหาโจทย์ส่วนใหญ่เป็น JSON ใน `src/data/` (บางเกมเก่า เช่น G1/G2/G6 ยังอยู่ในไฟล์ component) — แก้เนื้อหาแล้วต้อง build ใหม่
- เกมแอ็กชันวาดบน `<canvas>` เอง (ไม่มี Phaser) และย่อตามจอด้วย `useStageScale` (`src/lib/useStageScale.ts`, `src/lib/gameViewport.ts`)
- ดาวที่บันทึกเป็น 3 ดวงเสมอ (`TEMP_AWARDED_STARS` ใน `src/lib/gameScore.ts`) — ตั้งใจ เพื่อให้กำลังใจผู้สูงอายุ (ตัดสินใจ 2026-12-09)

### 6. Leaderboard (เกมสนุก)
- G13, G18, G19, G20/G20K — โปรไฟล์ผู้เล่น (ชื่อเล่น) เก็บในเครื่อง, คะแนนส่ง `POST /api/game-results` (จำกัดความถี่ในโปรเซส Next.js), อ่านกระดานด้วย `GET /api/leaderboard` และรายชื่อเกม `GET /api/leaderboard/games`
- รันบน localhost กระดานเก็บในเบราว์เซอร์ (`localLeaderboardService`) ไม่ยิงฐานข้อมูล — วิธีเพิ่มเกมเข้ากระดานอยู่ที่ [08](./08-leaderboard-add-game.md)

### 7. Audio System
- เสียงทุกชนิดผ่าน `src/lib/audio/` (Howler.js, ช่อง BGM/SFX, เสียงอ่าน TTS ด้วย `speak()` ของเบราว์เซอร์) — ห้ามเรียก `new Audio()` / `speechSynthesis` ตรงในคอมโพเนนต์ ดู [11](./11-audio-system.md)

### 8. Self-assessment (โหมดวิจัย) และ Pretest/Posttest เดิม
- **Self-assessment:** `/self-assessment/{pre,post}` (intro → questions → complete) ข้อคำถามจาก `src/data/self-assessment-items.json` เรียงลำดับคงที่ ส่งคำตอบผ่านคิว `selfAssessmentService.submit()` ไป `POST /api/self-assessment` (RPC `save_self_assessment_submission`) — สเปกอยู่ที่ [09](./09-research-pre-post-data-collection.md) และ [10](./10-research-pre-post-backend.md)
- **Pretest/Posttest แบบเลือกตอบ (`/pretest`, `/posttest`, `QuizScreen`):** ยังอยู่ ใช้เฉพาะกลุ่มทดสอบในโหมดปกติ (`isTestingGroup`) — โหมดวิจัย proxy ส่ง `/pretest` ไปแบบประเมินก่อนเรียนแทน; ข้อมูลอยู่ในตาราง `quiz_*`

### 9. Facilitator Mode & Dev Game Hub
- `/facilitator` และ `/facilitator/[id]` — layout สำหรับจอใหญ่/ผู้นำกิจกรรม ไม่มีระบบสิทธิ์
- `/dev/games` — เล่นทุกเกมแยกเดี่ยวเพื่อ QA เปิดใน `npm run dev` หรือเมื่อ `ENABLE_DEV_HUB=true` (อ่านแบบ dynamic ไม่ต้อง rebuild)

### 10. Data Collection & Analytics
- **Event log:** `loggingService.logEvent(...)` ส่งแบบ async ไม่บล็อก UI ไป `POST /api/action-logs` (ตาราง `action_logs`) — ส่งไม่สำเร็จเก็บคิวใน `localStorage` แล้วส่งใหม่เมื่อเกิด event `online`
- **Page views:** `POST /api/page-views` (ตาราง `page_views`) บันทึกหน้า + referrer + ระยะเวลา
- **ตารางข้อมูลการเล่น:** [13 — Gameplay Log Table](./13-gameplay-log-table.md) · ตารางทั้งหมด + PDPA: [03 — Data Schema](./03-data-schema.md)
- **เจ้าหน้าที่:** `/admin` ล็อกอินด้วย Supabase Auth (proxy ส่งคนที่ไม่ได้ล็อกอินไป `/admin/login`) — `/admin/data-export` ดาวน์โหลดข้อมูลวิจัย/การใช้งาน (`POST /api/admin/export` → Edge Function `ml_functions`), `/admin/monitor` และ `/admin/db-workload` ดูสถานะระบบ ([12](./12-data-export-page.md)); `GET /api/analytics/export` ต้องใช้คีย์ `ANALYTICS_EXPORT_KEY`

### 11. Data Access Layer
- Route handler ของผู้เล่นเรียก Supabase API (PostgREST + RPC) ทาง HTTPS ด้วย `SUPABASE_SERVICE_ROLE_KEY` ผ่าน `src/lib/dataApi.ts` — ตารางเปิด RLS แต่ไม่มี policy ดังนั้น anon key เขียน/อ่านตารางไม่ได้ และคีย์ service role ห้ามอยู่ในตัวแปร `NEXT_PUBLIC_*`
- `src/lib/database.ts` (`pg` + `DATABASE_URL`) เหลือใช้เฉพาะ API ฝั่งเจ้าหน้าที่ (monitor, db-workload, analytics export) และสคริปต์ผู้ดูแลใน `scripts/`
- `/supabase/[...path]` เป็น proxy ไป Supabase (`auth/v1/`, `rest/v1/` เท่านั้น) ให้หน้า `/admin` ใช้ Supabase Auth ผ่านโดเมนเว็บเดียวกัน

### 12. Deployment & Container
- `docker/Dockerfile` multi-stage (`dependencies` → `build` → `runner`) บน `node:24-alpine`, `npm run start` พอร์ต `8080`, `HEALTHCHECK` ด้วย `wget`; build ใช้ `BUILD_DATABASE_URL` placeholder
- `docker/docker-compose.portainer.yml` (CAMT): image `naplabstudio/media-literacy:latest` พอร์ต `10980:8080` — env ตอน runtime: `APP_MODE`, `RESEARCH_ACCESS_CODE`, `STAFF_MODE_PIN`, `SUPABASE_URL` / `SUPABASE_INTERNAL_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` (เฉพาะส่วนเจ้าหน้าที่), `ANALYTICS_EXPORT_KEY`, `ENABLE_DEV_HUB` / `NEXT_PUBLIC_ENABLE_DEV_HUB` — รายละเอียด [07](./07-docker-service-setup.md) และ [docs/wiki/deploy-camt/](../wiki/deploy-camt/README.md)
- PWA ด้วย `@ducanh2912/next-pwa` (precache static assets; ไฟล์เสียงใน `public/audio/` ไม่ precache แต่ runtime cache)

## Non-Functional Requirements

| ด้าน | ข้อกำหนด |
|------|----------|
| อุปกรณ์เป้าหมาย | Android ราคาประหยัด/รุ่นเก่า, เปิดผ่าน LINE in-app browser, portrait เท่านั้น |
| ประสิทธิภาพ | First load < 3s บน 3G; เกมโหลดแบบ dynamic; การบันทึกข้อมูลไม่บล็อกการเล่น |
| Offline | ไม่บังคับ — log ที่ส่งไม่ได้เก็บคิวใน `localStorage` และส่งใหม่เมื่อออนไลน์; คำตอบแบบประเมินเข้าคิวที่ไม่ทิ้งข้อมูล |
| ความปลอดภัยข้อมูล | ไม่เก็บชื่อจริง-เบอร์-เลขบัตร; ตำแหน่งระดับตำบลที่ผู้เรียนเลือกเอง; ชื่อเล่นบนกระดานคะแนนเป็นข้อมูลที่ผู้เล่นพิมพ์เอง; คีย์ service role อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น |
| Accessibility | text styles ตาม [07-typography](../wiki/design/07-typography.md) (Body 20px), contrast ≥ 4.5:1, touch target ≥ 48px, ไม่มีจับเวลากดดัน/หน้าจอแพ้ — กติกาเต็มใน `AGENTS.md` |
| ภาษา | ไทยเท่านั้น |
| Installability | PWA เป็น bonus — LINE in-app browser ไม่รองรับ install prompt ([หมายเหตุ PWA](../gdd/00-concept.md#หมายเหตุเรื่อง-pwa)) |

## Open Decisions

- [x] Core Framework: **Next.js 16 (App Router) + React 19 + TypeScript** — frontend + Route Handlers ในโปรเจกต์เดียว (บางไฟล์เก่ายังเป็น `.jsx`)
- [x] UI & Styling: **Tailwind CSS v4** + design tokens ใน `src/app/globals.css` + คอมโพเนนต์ของโปรเจกต์เอง (ไม่ใช้ shadcn/ui), ไอคอน `lucide-react`
- [x] Form & Validation: **React Hook Form** (กรอกชื่อเล่นกระดานคะแนน, ใบประกาศ) + **Zod** (`src/lib/validations.ts`, ตรวจข้อมูลที่ API)
- [x] Database: **Supabase (Postgres)** เรียกผ่าน Supabase API ด้วย service role — Auth ใช้เฉพาะเจ้าหน้าที่, ยังไม่ใช้ Realtime และ Storage
- [x] Container & Deployment: **Docker multi-stage (Node 24 Alpine) + Portainer (CAMT)** หรือ **Vercel**
- [x] Testing: **Vitest** (`src/tests/unit/`) + **Playwright** (`src/tests/e2e/`)
- [x] Geolocation: **dropdown จังหวัด/อำเภอ/ตำบลที่ผู้เรียนเลือกเอง** (ไม่ใช้ GPS / GeoIP)
- [x] เสียงอ่านโจทย์: **TTS ของเบราว์เซอร์** ผ่าน `speak()` ใน `src/lib/audio/speech.ts`
- [x] เสียงประกอบ/เพลง: **Howler.js** ผ่านระบบเสียงกลาง
- [x] ดาว: **ให้ 3 ดาวทุกเกมไม่ว่าจะเล่นได้แค่ไหน** เพื่อให้กำลังใจ (2026-12-09)
- [x] ใบประกาศ: **เลิกใช้หน้า `/certificate`** ไม่ทำทางเข้า (2026-12-09)
- [x] popup ผลเกมสนุก: คงดีไซน์ปัจจุบัน (ไม่แสดงบรรทัดสถิติดีที่สุด) (2026-12-09)
- [x] G12: หยุดที่ขั้น Draft/Prototype ไม่เปิดใช้ (2026-12-09)

## Related Documents
- Architecture: [02 — Architecture](./02-architecture.md)
- Data: [03 — Data Schema](./03-data-schema.md) · [13 — Gameplay Log Table](./13-gameplay-log-table.md)
- Flow/Screens: [04 — Application Flow](./04-application-flow.md) · [05 — Screen Design](./05-screen-design.md) · [06 — Session Specification](./06-session-specification.md)
- Concept: [Concept & Architecture](../gdd/00-concept.md) · Mechanics: [Core Mechanics](../gdd/01-mechanics.md)
- Backlog: [Product Backlog](../agile/01-product-backlog.md)
