# AGENTS.md — รู้ทันสื่อ Interactive (NAPLAB Media Literacy)

คำแนะนำสำหรับ AI agent ที่เข้ามาช่วยงานในโปรเจกต์นี้ อ่านไฟล์นี้ก่อนเริ่มงานทุกครั้ง

## โปรเจกต์คืออะไร

Web App เชิงโต้ตอบ (SPA, mobile-first, no-login) สอนทักษะรู้เท่าทันสื่อ/สแกม/AI ให้ผู้สูงอายุ เข้าถึงผ่านลิงก์ที่แชร์ใน LINE — ดูคลิป → เล่นเกม → รับดาว วนไปทีละบท จุดหมายแรกคืองานอบรมเชียงใหม่ 6–7 ส.ค. 2569 (deadline แข็ง ห้ามเลื่อน)

**เอกสารหลักที่ควรอ่านก่อนแก้โค้ด/วางแผนงาน:** [docs/index.md](./docs/index.md) เป็นสารบัญรวม ลิงก์ไปทุกที่

## Tech Stack

- **Next.js 16 (App Router)** + React 19 (function components + hooks เท่านั้น, ไม่มี class component) + **TypeScript**
- Backend อยู่ในโปรเจกต์เดียวกัน: **Next.js Route Handlers** ใต้ `src/app/api/**/route.ts` เรียก Supabase API ทาง HTTPS ด้วย service role (`src/lib/dataApi.ts`) — ฝั่ง client เรียกผ่าน `src/services/apiClient.ts` ไม่เปิด `pg` Pool ดู [13](./docs/software/13-supabase-api-instead-of-pooler.md)
- ตารางเปิด RLS แต่ไม่มี policy ดังนั้น anon เขียนไม่ได้ คีย์ service role ห้ามขึ้นเว็บ หน้า `/admin` ใช้ Supabase Auth ผู้เล่นยังไม่ล็อกอิน สคริปต์ผู้ดูแลยังใช้ `DATABASE_URL` ยังไม่ใช้ Realtime
- Deploy: Docker Container (บนระบบ Portainer เครื่องแม่ข่าย CAMT) โดยคนสั่งจากเครื่องด้วย `npm run deploy:camt` — GitLab CI (runner `selfhosted`) ทำแค่ type check กับ build image เข้า GitLab Container Registry **ไม่มี job deploy** และไม่ใช้ Docker Hub ([คู่มือ](./docs/wiki/deploy-camt/docker-portainer-guide.md)); หรือ Vercel
- Lint: `npm run lint` = **eslint** (`eslint.config.mjs` + `eslint-config-next`) — `.oxlintrc.json` เป็นของเก่าที่ยังค้าง ไม่ได้ใช้จริง
- Test: `npm test` = **Vitest** (unit, `src/tests/unit/`) | `npm run test:e2e` = **Playwright** (E2E, `src/tests/e2e/`)
- Dev commands: `npm run dev`, `npm run build`, `npm start`

โปรเจกต์เป็น TypeScript (`npx tsc --noEmit` ผ่านสะอาด) — ไฟล์เก่าบางส่วน (เกม/บางหน้าจอ) ยังเป็น `.jsx` ปนกับ `.tsx`/`.ts` ได้

## สถาปัตยกรรมโค้ด

- ไม่มี `src/App.jsx` แล้ว — flow คุมด้วย **Next.js App Router** (1 step = 1 route) + `src/components/AppLayout.tsx` (header / progress bar / สลับธีม / ปุ่มขนาดฟอนต์ / reset) ลำดับ step: `/` (landing) → `/consent` → `/pretest` → `/lessons` → `/lessons/[id]/{video,game,summary}` → `/posttest` → `/certificate` โดยความคืบหน้าเก็บผ่าน `progressService`
- `src/services/progressService.js` — persistence แบบ Hybrid (localStorage + Cookie, 1 ปี) เพราะ LINE in-app browser ชอบล้าง cache กะทันหัน **ห้ามเปลี่ยนไปใช้ localStorage อย่างเดียว**
- `src/services/loggingService.js` — ส่ง event log แบบ async ไม่บล็อก UI, มี offline queue fallback ผ่าน `localStorage` ถ้าเซิร์ฟเวอร์ล่ม/เน็ตหลุด — ทุก action สำคัญ (ข้ามคลิป, เปิดคำถาม, ตอบ, จบเกม) ต้องยิง `loggingService.logEvent(...)`
- `src/components/GameShell.jsx` — เชลล์กลางของทุกมินิเกม (progress dots, ปุ่มเสียงอ่าน, การ์ดเฉลย) — เกมใหม่ควรคุยกับ `GameShell` ผ่าน props `onFinish(stars)` และ `logEvent`, ไม่ต้อง reinvent การ layout เอง
- แต่ละมินิเกมเป็น component แยก ตามรหัส G-number: `G1FactCheck`, `G2ScamSpotter`, `G3AIOrNot`, `G5DigitalShield`, `G6LineSimulation` — ก่อนเพิ่มเกมใหม่ ให้ดู [docs/gdd/01-mechanics.md](./docs/gdd/01-mechanics.md) และ design doc เฉพาะเกม (`docs/gdd/design-g*.md`) ก่อนเสมอ ห้ามเดาสเปกเอง
- Leaderboard: ก่อนเพิ่ม/ย้ายเกมเข้ากระดานคะแนน อ่าน [docs/software/08-leaderboard-add-game.md](./docs/software/08-leaderboard-add-game.md) — มีหลายจุดที่ยังเขียนเช็ค G13 ตรงๆ การเพิ่มแค่ config/ปุ่มเลือกเกมไม่พอ
- **โหมดวิจัยมีสามสาย** (`src/lib/researchTrack.ts`, US-CF-60/61/69): `/?code=research` ต้องคงเหมือน 0.32.5, `/?code=elderly_research_v1` คือสายที่ปรับตั้งแต่ 2026-12-15, `/?code=research_v2` คือ `research` + หน้าแบบประเมินข้อละหน้า 5 ตัวเลือก + ปุ่มขนาดตัวอักษร — ก่อนแก้พฤติกรรมของโหมดวิจัยให้ระบุสาย และเช็กด้วย `progressService.getResearchTrack()` ไม่ใช่ `getAppMode()`; ออกจากโหมดวิจัยด้วย `/?code=normal` และสายวิจัยหมดอายุใน 8 ชั่วโมง ([06 §3.1.2](./docs/software/06-session-specification.md)); ลิงก์ `?code=` ชนะสวิตช์โหมด dev (US-CF-70, `proxy.ts`); หน้าแรกในโหมดวิจัยถูกเติม `?code=` ใน URL เอง (US-CF-71, `AppLayout`)
- แบบทดสอบก่อน/หลังเรียน (self-assessment โหมดวิจัย): คำตอบต้องส่งผ่าน `selfAssessmentService.submit()` (คิวที่ไม่ทิ้งข้อมูล) ห้ามยิง API ตรงหรือ await ในหน้า UI — backend/สัญญา API และสิ่งที่หน้าจอต้องต่ออยู่ที่ [docs/software/10-research-pre-post-backend.md](./docs/software/10-research-pre-post-backend.md)
- **เสียงทุกชนิดผ่านระบบเสียงกลาง `src/lib/audio/` เท่านั้น** (Howler.js + wrapper, ช่อง BGM/SFX, crossfade ตาม route) — ห้าม `import "howler"` / `new Audio()` / `new AudioContext()` / เรียก `speechSynthesis` ตรงในคอมโพเนนต์: เล่น SFX ด้วย `audio.playSfx(key)` (ลงทะเบียนไฟล์ใน `audioCatalog.ts` ที่เดียว, preload ด้วย `usePreloadSfx`), อ่านออกเสียงด้วย `speak()`/`cancelSpeech()` จาก `speech.ts` (หรี่ BGM ให้เอง); ไฟล์เสียงที่ปล่อยแล้วห้ามแก้ใต้ชื่อเดิม (แคช immutable) ให้ตั้งชื่อใหม่ `-v2` — ดู [docs/software/11](./docs/software/11-audio-system.md)
- ธีม / Design tokens ทั้งหมดอยู่ที่ `src/app/globals.css` (ไม่ใช่ `src/App.css` หรือ `src/index.css` — สองไฟล์นั้นไม่มีแล้วหลัง migrate) โหลดผ่าน `src/app/layout.tsx`

## Design Tokens & Accessibility (ข้อบังคับ ไม่ใช่ทางเลือก)

**Typography หลักของโครงการ:** [docs/wiki/design/07-typography.md](./docs/wiki/design/07-typography.md) — ฟอนต์เดียว Noto Looped Thai (`notoLoopedThai` จาก `src/lib/fonts.ts`) และ text styles Display/H1–H3/Body/Button/Caption/Small Text ตาม Figma; **ขนาด/น้ำหนักตัวอักษรให้ยึดไฟล์นั้นเป็นหลัก ถ้าขัดกับกติกาด้านล่างให้ใช้ไฟล์นั้น** Mali ใช้ได้เฉพาะข้อความ stage popup (`src/components/StagePopup.tsx`) เท่านั้น, คงสีข้อความเดิม (ไม่ใช้สีจาก Figma)

- **วิธีเดียวที่ถูกในการตั้งตัวอักษร:** utility `text-display` / `text-h1` / `text-h2` / `text-h3` / `text-body-lg` / `text-body` / `text-button` / `text-caption` / `text-small` (ตั้งขนาด + line height + น้ำหนักในตัว **ห้ามเติม `font-*` / `leading-*` บน element เดียวกัน**) — ในเกมที่ย่อตามจอใช้ `gp-type-<style>` แทน; ฟอนต์ได้จาก `<html>` อยู่แล้ว **ไม่ต้องใส่ `notoLoopedThai.className`**
- **ห้าม** `text-[Npx]`, `text-[clamp(…)]`, `gp-text-N`, `text-sm`/`text-xl`/… และ `style={{ fontSize }}` — ยกเว้น emoji/ไอคอน, ตัวเลขคะแนนใหญ่, ของตกแต่งในภาพจำลองแอป ให้ใส่ `data-type-exempt="<เหตุผล>"` บน element นั้น (ลูกทั้งหมดได้รับข้อยกเว้นด้วย)
- ตรวจด้วย `src/tests/unit/typography-guard.test.ts` (Vitest, อ่าน JSX tree) และ `src/tests/e2e/typography.spec.ts` (Playwright: ทุกหน้าแรก/ลงทะเบียน + ทุกเกมใน dev hub ต้องเป็น Noto และขนาดอยู่ในชุด style) — ไฟล์นอกขอบเขต (dev, facilitator, คอมโพเนนต์ที่ไม่ได้ใช้, ต้นแบบ GP, G12, **G14 ยังเป็น legacy**) ระบุไว้ใน guard test
- **การตัดคำขึ้นบรรทัดใหม่ (ภาษาไทย):** เบราว์เซอร์ตัดบรรทัดตามพจนานุกรม ICU ที่แยกคำประสมจริงหลายคำ (ผู้ | อื่น, ตัว | เอง, ส่ง | ต่อ) — `ThaiWordJoiner` (mount ใน `src/app/layout.tsx`) ใส่ U+2060 WORD JOINER ที่มองไม่เห็นในคำจาก `src/data/thai-no-break-words.json` และติดคำสั้นหลังเว้นวรรค (ที่, และ, ของ…) ไว้กับคำถัดไปจนต้นวลียาว ≥ 4 ตัวอักษร (`MIN_LEAD`) ให้ข้อความที่แสดงบนจอทุกหน้า (ไม่แตะ string ต้นฉบับ/TTS/ข้อมูลที่บันทึก; ปิดเองใต้ Playwright) — **เพิ่ม/แก้ข้อความไทยแล้วให้รัน `node scripts/content/build-thai-no-break-words.mjs <words_th.txt>`** (วิธีหาไฟล์พจนานุกรมอยู่หัวสคริปต์) คำเฉพาะของแอปที่พจนานุกรมไม่มีให้เพิ่มใน `EXTRA_WORDS` ในสคริปต์; ห้ามพิมพ์ U+2060 ลงใน string ตรง ๆ

Token หลักอยู่ที่ `src/app/globals.css` (`--primary: #0d9488`) รองรับ dark mode ผ่าน `prefers-color-scheme` และสลับธีมรายจังหวัดผ่าน attribute `data-theme` (teal / purple / orange / green)

กติกาจาก [docs/gdd/03-art-direction.md](./docs/gdd/03-art-direction.md) ที่ห้ามละเมิดเวลาแก้ UI:

- ขนาดตัวอักษรตาม [07-typography.md](./docs/wiki/design/07-typography.md) (Body 20px, Button 20px, Caption 18px ฯลฯ) | Contrast ≥ 4.5:1 | Touch target ≥ 48×48px
- **อย่าย่อตัวหนังสือเองต่ำกว่า style ที่กำหนด** — ทุกข้อความต้องเลือกใช้ style ใด style หนึ่งใน 07-typography.md (ข้อความเนื้อหา/label/caption อย่างน้อยระดับ Caption 18px; Small Text 12px ใช้เฉพาะที่ระบุ) ห้ามตั้งขนาดนอกตารางหรือใช้ `clamp()` ที่ทำให้ได้ขนาดต่ำกว่า style ที่ตั้งใจใช้
  - ข้อยกเว้นเดียว: ตัวคูณขนาดตัวอักษรของสายวิจัยผู้สูงอายุ (`src/lib/textFit.ts`, 50–130% ค่าเริ่มต้น 90%, US-CF-64) เพื่อชดเชยการซูมของมือถือ — ขนาดในโค้ดยังต้องตั้งตาม style เดิม
- เกม GP (prototype) ใช้ระบบย่อจอเล็ก `.gp-compact` + utility `gp-*` ใน `src/app/globals.css` (เช่น `gp-h-104`, `gp-type-h3`) แทน `h-[104px]`/`text-[24px]` — ขนาดย่อตามความสูง/กว้างจอ ตัวอักษรไม่ต่ำกว่า 18px; ปุ่มกดต้องมี floor 48px เอง (`gp-tap-min-h-*` หรือ `min-h-[48px]` คู่กับ `gp-h-*`) — นอก `.gp-compact` ค่าเป็น 1 เท่าเดิม; ส่วนตกแต่งที่ไม่จำเป็น (เช่น app bar/ช่องพิมพ์จำลองของ GP3) ใส่ `gp-hide-compact` เพื่อซ่อนบนจอเล็ก
- **เกมสนุก (G13, G18–G20K) ย่อตามจอด้วยตัวคูณเดียว `s`** — `useStageScale` (`src/lib/useStageScale.ts`) ใส่ `ref` ที่ root ทุก phase (ยกเว้น `GameIntro`) แล้วตั้ง `--gp-s`/`--gp-t` แบบต่อเนื่องแทนขั้นบันได `.gp-compact`; เกม canvas วาด/คิดเป็นหน่วยเวที (px จอ ÷ `s` หรือ `fitStage`) — `s = 1` บน iPhone 12 Pro (root 388×844) และไม่เกิน 1 บนจอใหญ่ **ห้ามวาดสไปรต์เป็น px ตายตัวเทียบขนาด canvas จริง** (ต้นเหตุที่ G13 ใหญ่จนเล่นไม่ได้บนมือถือใน LINE) ดู [แผน](./docs/agile/implementation_plan/archives/fun-game-viewport-scaling-plan.md) และทดสอบด้วย `src/tests/e2e/fun-game-viewport.spec.ts`
- แถบปุ่มล่างจอ (ปุ่มไปต่อ/ปุ่มตอบ) ใช้ `pb-action-bar` (หรือ `gp-pb-action-bar` ในเกม GP) แทน `pb-[64px]` — ปกติเว้น 36px แต่ Safari บน iPhone เว้น 64px เพราะแถบ URL ของ Safari อยู่ล่างจอทับหน้าเว็บ (ตรวจจับด้วยสคริปต์ใน `src/app/layout.tsx` → `data-ios-safari` บน `<html>`)
- **ทุกหน้า/ทุก content ใหม่ต้อง scroll ได้** — ห้ามทำ layout ที่บีบเนื้อหาให้พอดีจอแบบตายตัว เพราะบนจอเตี้ย/สั้น UI จะถูกบีบจนพัง ให้ห่อด้วย pattern `overflow-y-auto` + inner `min-h-full` (จอสูงพอ = จัดกึ่งกลาง, จอเตี้ย = เลื่อนดูได้) ดูตัวอย่างที่ `src/components/GameIntro.tsx`
- ห้ามใช้สีสื่อความหมายเดี่ยว (ถูก/ผิดต้องมีไอคอน ✓ ✗ กำกับเสมอ)
- ห้ามมีการจับเวลากดดันหรือหน้าจอ "แพ้" (Game Over) — ทุกเกมต้อง positive reinforcement เท่านั้น ตอบผิด/ไม่ทัน = คำแนะนำนุ่มนวล ไม่ใช่การลงโทษ
- Portrait-first เสมอ ไม่มี layout สำหรับ landscape/desktop (ยกเว้น Facilitator Mode)
- สื่อ/ภาพ/เสียงใดๆ ที่สร้างจาก AI ต้องมี field `ai_disclosure` แสดงผลหลังหน้าเฉลยเสมอ ([นโยบาย](./docs/gdd/00-concept.md#5-นโยบายการนำเสนอเนื้อหาที่สร้างจาก-ai-⚠️))

## Agile / เอกสารโครงการ — วิธีทำงาน

โครงสร้างอยู่ใต้ `docs/agile/`:

- `01-product-backlog.md` — Backlog รวม แบ่ง Must/Should/Nice
- `02-sprint-planning.md` — Roadmap ทั้งโครงการ + Gantt + Risks
- `sprint-backlog/` — ไฟล์ราย Sprint (`sprint-0N.md`), Sprint ที่จบแล้วย้ายไป `sprint-backlog/archives/`
- `user-stories/` — 1 ไฟล์ต่อ 1 US-ID, ที่จบแล้วย้ายไป `user-stories/archives/`

**กติกาเวลาแก้เอกสารเหล่านี้ (สำคัญ เพราะเคยเจอ docs ไม่ตรงโค้ดจริงมาแล้ว):**

1. ห้าม mark `[x]` หรือ Status "Done" โดยไม่ได้ตรวจสอบจริง (เล่นเกม/รันโค้ด) ตรงกับ Acceptance Criteria ก่อน — ถ้าโค้ดมีอยู่แต่ยังไม่ได้ตรวจ ให้ใช้สถานะกลาง (เช่น "🔍 In QA") พร้อมลิงก์ไปยัง sprint ที่ตามงานอยู่ อย่าเดา
2. ทุกครั้งที่ rename/ย้ายไฟล์ sprint หรือ user-story ให้ `grep` หาลิงก์ที่ชี้ไฟล์เดิมทั่ว `docs/` แล้วแก้ให้ครบ — ลิงก์เสียเคยเกิดขึ้นจริงจากการ rename โดยไม่เช็ค
3. บันทึกการเปลี่ยนแปลงเอกสารทุกครั้งใน `docs/changelog.md` (มีรูปแบบเดิมให้ทำตาม — หัวข้อวันที่ + bullet สรุปสิ่งที่เปลี่ยน) และอัปเดต `docs/index.md` ("Current Sprint") ให้ตรงของจริง
4. Sprint/พื้นที่ทำงานปัจจุบันอาจถูกรวม/แยก/เปลี่ยนชื่อได้ตลอด (เช่นเคยมีการรวม "Sprint 01 Reboot" เข้ากับ "Sprint 03" กลายเป็น `sprint-03-polishing.md`) — ก่อนอ้างอิงไฟล์ sprint ใดๆ ให้เช็คว่ายังมีอยู่จริงด้วย `ls`/`Glob` ก่อนเสมอ อย่าเชื่อชื่อไฟล์จากบทสนทนาเก่า

## Git / การจัดการเวอร์ชัน (ข้อบังคับ)

- **ห้ามเขียนประวัติ commit ทับ/ย้อนคอมมิตเด็ดขาด** — ห้ามใช้ `git reset` (ย้อน commit), `git rebase`, `git commit --amend`, `git push --force*` เพื่อ "แก้" งานที่ commit ไปแล้ว **แม้จะยังไม่ push** เพราะทำให้ timeline แตกสาย (diverged) ทั้งที่ควรต่อกัน — **เคยเกิดจริงและสร้างปัญหามาแล้ว**
- **แก้ผิด = แก้ที่โค้ดแล้ว commit ก้อนใหม่ต่อไปข้างหน้าเสมอ** (forward fix / `git revert` ถ้าต้องยกเลิกผลของ commit เก่า) ให้ประวัติเป็นเส้นเดียวต่อเนื่อง
- **คำว่า "ย้อน" จากผู้ใช้ = ย้อน/แก้ "โค้ด" ไม่ใช่ย้อน "git commit"** เว้นแต่ผู้ใช้สั่งเรื่อง git commit ตรง ๆ และชัดเจน
- **ห้าม push / force-push เอง** เว้นแต่ผู้ใช้สั่งชัดเจน; `development` เป็น branch ที่แชร์กับทีม การเขียนทับประวัติกระทบคนอื่น
- commit เมื่อผู้ใช้สั่ง, แยก commit ตามงาน, ปิดท้ายด้วย `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`

## Deployment / Domain

- Hosting: Vercel (`media-literacy` project) — ดู `.vercel/project.json`
- โดเมนปัจจุบันอยู่ระหว่างเปลี่ยนผ่าน: เดิมวางแผนใช้ subdomain ของสถาบัน/แหล่งทุน (ดู [docs/wiki/dns-setup.md](./docs/wiki/dns-setup.md)) แต่กำลังเสนอเปลี่ยนไปโดเมนที่จำง่ายกว่า — การเปลี่ยนจริงต้อง**รอเจ้าหน้าที่ IT ฝั่งแหล่งทุนยืนยัน** (external dependency ทีม dev คุมเวลาไม่ได้) ระหว่างนี้ให้ตั้ง HTTP redirect จาก URL เดิมของคณะไปยัง URL โปรเจกต์จริงแทน (คนละกระบวนการกับการแก้ DNS)

## Deadline สำคัญที่ต้องระวังเวลาวางแผน

งานอบรม เชียงใหม่ 6–7 ส.ค. 2569 (แข็ง) → แพร่ 17–18 ส.ค. → น่าน 24–25 ส.ค. 2569 — งานที่กระทบการใช้งานจริงหน้างาน (G1–G3, G6, Accessibility, LINE browser) ห้ามเลื่อนเกินกำหนดนี้
