# รายงานผลการทดสอบ Smoke Test ระบบวิจัย (`?code=research`) — Production & Local

- **วันที่ทดสอบ:** 2026-12-07
- **เวอร์ชันแอป:** `0.31.2` (`APP_MODE=research` via `?code=research`)
- **สภาพแวดล้อม Production:** `https://ageconnect.camt.cmu.ac.th/?code=research` (ทดสอบผ่าน `cmu-vpn-proxy` `socks5://127.0.0.1:1080` + Supabase Cloud)
- **สภาพแวดล้อม Local Full-Stack:** `http://127.0.0.1:8080/?code=research` (`ml-local-verify` + `supabase-db`)
- **Viewport:** `390x844` (`th-TH`, Playwright Headless Chromium)

---

## 1. สรุปผลการทดสอบ (Production)

| รายการ | ผลลัพธ์ |
| :--- | :--- |
| จำนวนเคสที่ทดสอบ | **15 / 15 ผ่านทั้งหมด** |
| HTTP Errors (`>= 400`) | **0 รายการ** (หลังแก้ไข seed `sa-v1-post`) |
| Production Session ID | `6c499c28-023e-4388-a30c-487a78f09a70` |
| `app_mode` / `cohort_code` | `research` / `research` |
| Pre-test (`sa-v1`) | บันทึกครบ **12 ข้อ** (`596b3df6-6ab6-4ab1-a985-e0e98a735ff8`) |
| Post-test (`sa-v1-post`) | บันทึกครบ **15 ข้อ** (`c9ec8786-4f94-4b77-9cf8-b741519ec87b`) |
| `action_logs` | บันทึก **60 แถว** (19 ประเภทเหตุการณ์) |

### ประเด็นที่พบและแก้ไขระหว่างทดสอบ Production

- **ปัญหาที่พบ (รอบแรก):** Case 7 (`POST /api/self-assessment` สำหรับ `phase=post`, `item_set=sa-v1-post`) คืนค่า `HTTP 500` บน Production เนื่องจากใน Supabase Cloud มีเฉพาะชุดคำถาม `sa-v1` (12 ข้อ) ยังไม่มีชุด `sa-v1-post` (15 ข้อ) ในตาราง `public.self_assessment_items`
- **การแก้ไข:** รัน `node scripts/migrate-self-assessment.cjs` (แบบ idempotent) เพื่อเติมชุด `sa-v1-post` ลง Supabase Cloud จนครบ (`sa-v1 = 12`, `sa-v1-post = 15`) แล้วรันทดสอบซ้ำจนผ่านครบ **15 / 15**

---

## 2. รายละเอียดผลการทดสอบรายเคส (Production)

| Case | ขั้นตอน | เส้นทาง / Endpoint | ผลลัพธ์ | หลักฐานภาพหน้าจอ |
| :--- | :--- | :--- | :--- | :--- |
| **Case 1** | Router Guard (ยังไม่ยินยอม) | `/lessons` → `/consent` | ✅ ผ่าน | [prod-case-01-router-guard.png](./assets/2026-12-07-research-smoke-test/prod-case-01-router-guard.png) |
| **Case 2** | Landing โหมดวิจัย | `/?code=research` | ✅ ผ่าน (`0.31.2 (research)`) | [prod-case-02-landing-research.png](./assets/2026-12-07-research-smoke-test/prod-case-02-landing-research.png) |
| **Case 3a** | เลือกช่วงอายุ | `/consent` (`60 ถึง 69`) | ✅ ผ่าน | [prod-case-03a-consent-age.png](./assets/2026-12-07-research-smoke-test/prod-case-03a-consent-age.png) |
| **Case 3b** | เลือกที่อยู่ + PDPA + สร้าง Session | `/consent/location` → `POST /api/sessions` | ✅ ผ่าน (`200`) | [prod-case-03b-consent-location.png](./assets/2026-12-07-research-smoke-test/prod-case-03b-consent-location.png) |
| **Case 4a** | หน้าเริ่มแบบประเมินก่อนเรียน | `/self-assessment/pre` | ✅ ผ่าน | [prod-case-04a-pretest-intro.png](./assets/2026-12-07-research-smoke-test/prod-case-04a-pretest-intro.png) |
| **Case 4b** | ตอบแบบประเมินก่อนเรียน 12 ข้อ | `/self-assessment/pre/questions` → `POST /api/self-assessment` | ✅ ผ่าน (`201`) | [prod-case-04b-pretest-questions.png](./assets/2026-12-07-research-smoke-test/prod-case-04b-pretest-questions.png) |
| **Case 4c** | หน้าเสร็จสิ้นแบบประเมินก่อนเรียน | `/self-assessment/pre/complete` | ✅ ผ่าน | [prod-case-04c-pretest-complete.png](./assets/2026-12-07-research-smoke-test/prod-case-04c-pretest-complete.png) |
| **Case 5** | Duplicate Pre-test Guard | `/self-assessment/pre/questions` → redirect | ✅ ผ่าน | [prod-case-05-duplicate-pretest-guard.png](./assets/2026-12-07-research-smoke-test/prod-case-05-duplicate-pretest-guard.png) |
| **Case 6a** | การ์ดหัวข้อ 1 (`section-media-ai`) | `/lessons/section-media-ai/section` | ✅ ผ่าน | [prod-case-06a-section-media-ai.png](./assets/2026-12-07-research-smoke-test/prod-case-06a-section-media-ai.png) |
| **Case 6b** | เกมคิดก่อนโพสต์ (`g16`) | `/lessons/g16/game` | ✅ ผ่าน | [prod-case-06b-game-g16.png](./assets/2026-12-07-research-smoke-test/prod-case-06b-game-g16.png) |
| **Case 6c** | เกมเอไอหรือของจริง (`topic-3`) | `/lessons/topic-3/game` | ✅ ผ่าน | [prod-case-06c-game-topic-3.png](./assets/2026-12-07-research-smoke-test/prod-case-06c-game-topic-3.png) |
| **Case 6d** | เกมลองถาม AI (`g15`) | `/lessons/g15/game` | ✅ ผ่าน | [prod-case-06d-game-g15.png](./assets/2026-12-07-research-smoke-test/prod-case-06d-game-g15.png) |
| **Case 6e** | การ์ดหัวข้อ 2 (`section-online-scam`) | `/lessons/section-online-scam/section` | ✅ ผ่าน | [prod-case-06e-section-online-scam.png](./assets/2026-12-07-research-smoke-test/prod-case-06e-section-online-scam.png) |
| **Case 6f** | เกมจริงหรือมั่ว (`topic-1`) | `/lessons/topic-1/game` | ✅ ผ่าน | [prod-case-06f-game-topic-1.png](./assets/2026-12-07-research-smoke-test/prod-case-06f-game-topic-1.png) |
| **Case 6g** | เกมจำลองแชทไลน์ (`topic-6`) | `/lessons/topic-6/game` | ✅ ผ่าน | [prod-case-06g-game-topic-6.png](./assets/2026-12-07-research-smoke-test/prod-case-06g-game-topic-6.png) |
| **Case 6h** | เกมต่อไอติม (`flow-g13`) | `/lessons/flow-g13/game` | ✅ ผ่าน | [prod-case-06h-game-flow-g13.png](./assets/2026-12-07-research-smoke-test/prod-case-06h-game-flow-g13.png) |
| **Case 7a** | หน้าเริ่มแบบประเมินหลังเรียน | `/self-assessment/post` | ✅ ผ่าน | [prod-case-07a-posttest-intro.png](./assets/2026-12-07-research-smoke-test/prod-case-07a-posttest-intro.png) |
| **Case 7b** | ตอบแบบประเมินหลังเรียน 15 ข้อ | `/self-assessment/post/questions` → `POST /api/self-assessment` | ✅ ผ่าน (`201`) | [prod-case-07b-posttest-questions.png](./assets/2026-12-07-research-smoke-test/prod-case-07b-posttest-questions.png) |
| **Case 7c** | หน้าเสร็จสิ้นแบบประเมินหลังเรียน | `/self-assessment/post/complete` | ✅ ผ่าน | [prod-case-07c-posttest-complete.png](./assets/2026-12-07-research-smoke-test/prod-case-07c-posttest-complete.png) |
| **Case 8** | หน้าจบหลักสูตร | `/lessons/complete` | ✅ ผ่าน | [prod-case-08-course-complete.png](./assets/2026-12-07-research-smoke-test/prod-case-08-course-complete.png) |

---

## 3. ผลตรวจสอบข้อมูลใน Supabase Cloud

ตรวจสอบจาก `session_id = 6c499c28-023e-4388-a30c-487a78f09a70`:

- **`public.sessions`**: 1 แถว (`age_range=60-69`, `role=elder`, `location_consent=true`, `selected_district=เมืองเชียงใหม่`, `selected_sub_district=ศรีภูมิ`, `app_mode=research`, `cohort_code=research`)
- **`public.self_assessment_submissions`**: 2 แถว (`pre` `sa-v1` และ `post` `sa-v1-post`, `is_dev_skip=false`, `app_version=0.31.2`)
- **`public.self_assessment_answers`**: `pre = 12 แถว`, `post = 15 แถว`
- **`public.action_logs`**: `60 แถว` ครอบคลุม `19` ประเภทเหตุการณ์
