# รู้ทันสื่อ Interactive — ข้อกำหนดระบบระบุตัวตนและเซสชัน (Session & Identifier Specification)

**Version:** 1.3 | **Last Updated:** 2026-12-21 (ตรวจกับ `src/services/progressService.ts`, `src/lib/appMode.ts`, `src/proxy.ts`) | **Status:** Active | **Owner:** NAPLAB Dev Team

> **เปลี่ยนจาก v1.0:** เพิ่มโหมดแอป/รหัสกลุ่ม (cohort) ที่ผูกกับเซสชัน (ข้อ 3.1), สถานะความคืบหน้าที่เก็บในเครื่อง (ข้อ 3.2), แถว session ที่ log สร้างไว้ก่อน consent (ข้อ 4) และข้อมูลอุปกรณ์ด้วย UAParser.js ที่ทำแล้ว (ข้อ 6) — ข้อ 2.2 และ 5 ยังเป็นข้อเสนอ ไม่ได้ทำ

> เอกสารนี้ให้ข้อมูลเชิงลึกและข้อกำหนดทางสถาปัตยกรรมเกี่ยวกับระบบเซสชัน (Session ID) การสร้าง การจัดเก็บ และความทนทานต่อการล้างแคชของเบราว์เซอร์ รวมถึงแนวทางแก้ไขปัญหาการใช้งานข้ามเบราว์เซอร์ในอนาคต

---

## 1. หลักการออกแบบระบบเซสชัน (Session Design Principles)

เนื่องจากกลุ่มเป้าหมายหลักของแอปพลิเคชันคือผู้สูงอายุ ระบบจึงถูกออกแบบตามหลักการ **"ไม่ต้องระบุตัวตนที่แท้จริง (No Authentication)"** เพื่อขจัดขั้นตอนการลงทะเบียนด้วยรหัสผ่านหรือเบอร์โทรศัพท์ที่ซับซ้อน:
- **Pseudo-anonymous Identifier:** ระบบใช้ **Session ID** ที่สุ่มขึ้นมาทำหน้าที่เป็นกุญแจหลัก (Primary Key) ในการบันทึกประวัติการสะสมดาวและการทำข้อสอบ
- **Context-driven Identity:** ข้อมูลเซสชันจะผูกร่วมกับข้อมูลบริบท ได้แก่ **ช่วงอายุ (Age Group)** และ **พื้นที่จัดกิจกรรม (Location: จังหวัด, อำเภอ, ตำบล)** เพื่อใช้ในการรายงานสถิติของ NAPLAB

---

## 2. อัลกอริทึมการสร้าง Session ID (ID Generation Algorithm)

รหัส Session ID จะใช้มาตรฐาน **UUID v4 (RFC 4122)** ซึ่งสุ่มเลขฐานสิบหกขนาด 128 บิต (แสดงผล 36 ตัวอักษรรวมเครื่องหมายขีด) เพื่อให้มั่นใจว่าจะไม่มีการชนกันของไอดีในฐานข้อมูล
การสร้างจะทำงานผ่านฟังก์ชัน `generateUUID()` ในบริการ [progressService.ts](../../src/services/progressService.ts) โดยมีตรรกะแบบ Hybrid เพื่อความเข้ากันได้ของอุปกรณ์:

```typescript
function generateUUID() {
  // 1. ตรรกะหลัก: เรียกใช้งาน Web Crypto API ในเบราว์เซอร์รุ่นใหม่ (ปลอดภัยและมีความสุ่มสูงที่สุด)
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  
  // 2. ตรรกะสำรอง (Fallback): หากใช้อุปกรณ์มือถือผู้สูงอายุรุ่นเก่าที่ Web Crypto API ไม่พร้อมใช้งาน
  // จะทำการสุ่มแบบ Pseudo-random ตามหน้ากากฟอร์แมตของ UUID v4
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
```

### 2.2 แนวคิดการทำ Hybrid Session ID (Timestamp + Fingerprint + Math.random) [Proposed — ไม่ได้ทำ]

> โค้ดจริงยังใช้ UUID v4 ตามข้อ 2 และไม่เก็บ fingerprint/IP/GPS (ขัดกับหลัก data minimization ใน [03](./03-data-schema.md)) — ข้อนี้คงไว้เป็นแนวคิดเท่านั้น

เป็นแนวคิดในการแก้ปัญหาเมื่อข้อมูลแคชสูญหายหรือกรณีสลับใช้งานเบราว์เซอร์อื่นบนอุปกรณ์เดิม โดยออกแบบโครงสร้าง Session ID ให้ประกอบด้วย 3 ส่วนสำคัญ เพื่อช่วยให้ระบบหลังบ้านสามารถจับคู่ความสัมพันธ์ของเซสชัน (Fuzzy Match / Correlation) ที่มาจากเครื่องเดียวกันได้โดยไม่ต้องยืนยันตัวตน:

```typescript
function generateHybridSessionId() {
  // 1. Timestamp (แปลงฐาน 36) - ป้องกันการซ้ำกันเชิงเวลาที่รันไปข้างหน้าเสมอ
  const timestamp = Date.now().toString(36);
  
  // 2. Pseudo-random (แปลงฐาน 36) - ป้องกันการชนกันในกรณีมีผู้ใช้อุปกรณ์เหมือนกันกดพร้อมกันในเสี้ยววินาที
  const randomVal = Math.random().toString(36).substring(2, 9);
  
  // 3. Simple Browser Fingerprint Hash - ดึงค่าจำเพาะที่ไม่เปลี่ยนตามเบราว์เซอร์มากนัก
  let fingerprintRaw = "";
  if (typeof window !== "undefined") {
    fingerprintRaw = [
      screen.width,                   // ความกว้างหน้าจอที่แท้จริง
      screen.height,                  // ความสูงหน้าจอที่แท้จริง
      new Date().getTimezoneOffset(),   // เขตเวลา (Timezone)
      navigator.language              // ภาษาของระบบปฏิบัติการ
    ].join("|");
  }
  
  // แปลงข้อมูลจำเพาะดิบให้เป็นข้อความ Hash ขนาดสั้นด้วยฟังก์ชันอย่างง่าย (DJB2)
  let hash = 5381;
  for (let i = 0; i < fingerprintRaw.length; i++) {
    hash = (hash * 33) ^ fingerprintRaw.charCodeAt(i);
  }
  const fingerprintHash = (hash >>> 0).toString(36);
  
  // ประกอบรวมรหัสในรูปแบบ: [เวลา]-[ลายนิ้วมือเครื่อง]-[ค่าสุ่ม]
  return `${timestamp}-${fingerprintHash}-${randomVal}`;
}
```

**ประโยชน์เชิงการนำไปประยุกต์ใช้:**
1. **การทำงานร่วมกันสูง (Maximum Compatibility):** ไม่ต้องพึ่งพา Web Crypto API ทำให้เบราว์เซอร์เก่าแค่ไหนก็รันผ่านได้อย่างปลอดภัย 100%
2. **การจับคู่เชิงความสัมพันธ์ (Server-side Correlation):** แม้ผู้เรียนจะล้างแคชหรือสลับไปเข้าใช้ผ่านเบราว์เซอร์ตัวอื่นจนระบบสุ่มสร้าง Session ID ขึ้นมาใหม่ แต่ทีมงาน NAPLAB สามารถวิเคราะห์ประวัติในตารางสถิติโดยกรองจากแฮชลายนิ้วมือตรงส่วนกลาง (`fingerprintHash`) ร่วมกับบริบทของสถานที่ (GPS / IP) และข้อมูลอายุที่ตรงกัน เพื่อระบุเบื้องต้นว่ามาจาก **"อุปกรณ์เครื่องเดียวกัน"** ช่วยจัดเก็บสถิติให้สะอาดมากขึ้น

---

---

## 3. กลยุทธ์การจัดเก็บข้อมูลฝั่งไคลเอนต์ (Client-Side Storage Strategy)

โทรศัพท์ของผู้สูงอายุส่วนใหญ่มักเข้าใช้งานแอปพลิเคชันผ่านห้องแชท LINE ซึ่งจะเปิดเว็บด้วย **LINE In-App Browser (WebView)** ซึ่งเบราว์เซอร์ประเภทนี้มีพฤติกรรมการล้างข้อมูลใน LocalStorage หรือ Cookies เป็นบางส่วนเมื่อปิดแอปพลิเคชันหรือไม่มีความเคลื่อนไหวนานๆ

ระบบจึงใช้สถาปัตยกรรมจัดเก็บข้อมูลแบบ **"คู่สำรองข้ามระบบ" (Hybrid LocalStorage & Cookie Backup)** ดังแผนภาพนี้:

```mermaid
graph TD
    A[เริ่มโหลดแอปพลิเคชัน] --> B{เช็คข้อมูลใน LocalStorage?}
    B -->|พบข้อมูล| C[ดึงประวัติมาใช้งาน]
    B -->|ไม่พบ| D{เช็คข้อมูลใน Cookies?}
    
    D -->|พบข้อมูล| E[กู้ข้อมูลลง LocalStorage + ใช้ประวัติเดิม]
    D -->|ไม่พบ| F[สร้าง Session ID ใหม่ด้วย UUID v4]
    
    C --> G[ตรวจสอบการเชื่อมข้อมูลให้ตรงกันทั้งสองฝั่ง]
    E --> G
    F --> H[บันทึกลง LocalStorage & Cookies พร้อมกัน]
```

### ข้อกำหนดการเก็บ Cookie
- **Max-Age:** ตั้งเวลาหมดอายุยาวนานสูงสุด **365 วัน** (`COOKIE_MAX_AGE_DAYS`) เพื่อให้อุปกรณ์จำเซสชันได้ข้ามปี
- **SameSite:** กำหนดเป็น `Lax` เพื่อให้คุกกี้ทำงานได้อย่างถูกต้องเมื่อลิงก์ถูกกดและเปิดขึ้นจากภายในห้องแชท LINE
- **คีย์ที่ใช้ (ทั้ง localStorage และ Cookie):** `naplab_ml_session` (session: `sessionId`, `consentGiven`, `ageGroup`, `location`, `isTestingGroup`, `deviceMetadata`) และ `naplab_ml_progress` (ความคืบหน้า ข้อ 3.2)

### 3.1 โหมดแอปและรหัสกลุ่ม (เพิ่ม 2026-12)
คุกกี้ต่อไปนี้ตั้งโดย `src/proxy.ts` (ไม่ใช่ `progressService`) และ **ปุ่มรีเซ็ตของผู้เล่นไม่ลบ**:

| คุกกี้ | ค่า | ตั้งเมื่อ |
|---|---|---|
| `naplab_ml_app_mode` | `normal` / `research` | เปิดลิงก์ `/?code=<RESEARCH_ACCESS_CODE>`, `/?code=elderly_research_v1`, `/?code=research_v2` หรือ `/?code=normal` (อายุ 8 ชั่วโมง) หรือเจ้าหน้าที่สลับโหมดใน drawer — ถ้าไม่มีคุกกี้ใช้ env `APP_MODE` ของ deployment |
| `naplab_ml_cohort_code` | รหัสของลิงก์ในตัวสะกดเดียว ไม่ขึ้นกับตัวพิมพ์ในลิงก์ | ใช้แยกสายวิจัย (ข้อ 3.1.1) และข้อมูลแต่ละรอบอบรม |
| `naplab_ml_staff_mode` (HttpOnly) | flag | `?staff=1` หรือ PIN (`POST /api/staff/unlock`) — ปลดสวิตช์โหมดใน drawer |
| `naplab_ml_dev_app_mode` | `normal` / `research` | สวิตช์ dev (เฉพาะ dev build / `NEXT_PUBLIC_ENABLE_DEV_HUB=true`) |

ค่า `app_mode` และ `cohort_code` ถูกบันทึกลง `sessions` ทุกครั้งที่สร้างแถว (ข้อ 4) — ลำดับการตัดสินโหมดอยู่ที่ `getServerAppMode()` ใน `src/lib/appMode.ts`: คุกกี้ dev → คุกกี้โหมด → env `APP_MODE`

#### 3.1.1 สายวิจัยสามสาย (US-CF-60, US-CF-61, US-CF-69)

ทุกสายเป็น `app_mode = research` แยกด้วย `cohort_code`: `elderly_research_v1` คือสายผู้สูงอายุ, `research_v2` คือสาย `research` ที่ใช้หน้าแบบประเมินข้อละหน้า 5 ตัวเลือกและมีปุ่มขนาดตัวอักษร ค่าอื่นหรือไม่มีค่าคือสาย `research` (เหมือน 0.32.5) อ่านสายได้จาก `progressService.getResearchTrack()` (client) หรือ `getSessionModeFromCookies()` (server)

- **session ผูกกับสายที่เริ่ม:** session ที่สร้างในสายผู้สูงอายุหรือ `research_v2` มี `researchTrack` ของสายนั้นใน `naplab_ml_session` (สาย `research` ไม่มีค่านี้)
- **เปิดอีกลิงก์:** `keepSessionOnItsTrack()` ล้าง session และความคืบหน้าเดิมจากเครื่อง แล้วเริ่มใหม่ ผู้ใช้ต้องลงทะเบียนอีกครั้ง คิวแบบประเมินที่ยังไม่ส่งไม่ถูกล้าง โหมดปกติ → สายผู้สูงอายุหรือ `research_v2` ก็เริ่มใหม่เช่นกัน ส่วนโหมดปกติ → `research` ใช้ session เดิมต่อเหมือน 0.32.5
- **คุกกี้โหมดหมดอายุหรือหาย:** server อ่านสายจาก session แทน จึงไม่หลุดไปโหมดของ deployment; ถ้าคุกกี้ session หายด้วยแต่ localStorage ยังอยู่ client เขียนคุกกี้คืนแล้วโหลดหน้าใหม่หนึ่งครั้ง (ใช้กับสายผู้สูงอายุและ `research_v2` ที่ยังไม่หมดอายุ 8 ชั่วโมง; สาย `research` ไม่มีกลไกนี้ เหมือน 0.32.5)
- **เปิดสองแท็บคนละลิงก์:** แท็บที่ session ไม่ตรงสายโหลดใหม่เมื่อผู้ใช้กลับมาที่แท็บ
- **หน้าแรกมีรหัสใน URL เสมอ (US-CF-71):** เมื่อแสดง `/` ในโหมดวิจัยที่มี cohort `AppLayout` เติม `?code=<cohort>` ด้วย `history.replaceState` (เช่น หลังจบคอร์ส หัวเว็บ หรือเมนู "หน้าแรก") รีเฟรชแล้วจึงอยู่เวอร์ชันเดิม — ไม่ต่ออายุ 8 ชั่วโมง เพราะ `modeExpiresAt` ตั้งครั้งเดียวตอนสร้าง session
- **ครบ 8 ชั่วโมงแล้ว (US-CF-72):** กฎอยู่ที่ `src/lib/researchExpiry.ts` ใช้ร่วมกันทั้ง proxy (คุกกี้) และ `progressService` (localStorage)
  - แบบประเมินที่ตอบค้างไว้ (มีร่างของ session นั้น) ทำต่อจนส่งได้ ใน session ชุดคำถาม และสายเดิม รวมหน้าขอบคุณและหน้าจบคอร์สหลังส่งแบบหลังเรียน ไม่จำกัดเวลา
  - หน้าผู้เรียนอื่นทั้งหมดไป `/session-expired` ("หมดเวลาแล้ว กรุณาเปิดลิงก์หรือสแกน QR อีกครั้ง") โดยยังไม่ล้าง session
  - session ถูกล้างเมื่อเปิดหน้าแรก (→ โหมดปกติ) หรือเปิดลิงก์ `?code=` (→ เริ่มใหม่ ร่างที่ยังไม่ส่งไม่ถูกใช้ต่อ)
  - โหมดปกติเปิด `/self-assessment/*` ไม่ได้ (ไป `/lessons`) คำตอบจึงไม่ถูกบันทึกเป็น `app_mode=normal`
- **ลิงก์ `?code=` ชนะสวิตช์ dev (US-CF-70):** เปิดลิงก์ `?code=` ใด ๆ ลบ `naplab_ml_dev_app_mode` (dev build เท่านั้น อายุ 1 ปี มาก่อนคุกกี้โหมด) เดิมลิงก์วิจัยเปิดเป็นโหมดปกติหลังเคยกดสวิตช์เป็นปกติ

#### 3.1.2 การจัดการโหมดจากลิงก์และอายุ 8 ชั่วโมง

ระบบจัดการคำสั่งที่ `src/proxy.ts` และจัดเก็บเวลาใน session ที่ `src/services/progressService.ts`

##### คำสั่งผ่านลิงก์

ใช้พารามิเตอร์ `code` ทุกโหมด เพื่อให้ผู้สร้าง QR และผู้แจกจ่ายลิงก์ใช้รูปแบบเดียวกัน:

| ลิงก์ | ผลที่คาดหวัง |
|---|---|
| `/?code=research` | เข้าโหมดวิจัยสายเดิม |
| `/?code=elderly_research_v1` | เข้าโหมดวิจัยผู้สูงอายุ |
| `/?code=normal` | ล้าง session และโหมดวิจัยเดิม แล้วเข้าโหมดปกติ |
| `/?code=public` | ชื่อสำรองของ `normal` ในช่วงเปลี่ยนผ่าน |
| ค่า `code` อื่น | ไม่เปลี่ยนโหมดที่ใช้อยู่ |

กำหนด `normal` เป็นชื่อหลักในเอกสาร QR และสื่อประชาสัมพันธ์ รองรับ `public` เฉพาะเพื่อความเข้ากันได้กับลิงก์เดิม ระบบต้องลบพารามิเตอร์ `code` ออกจาก URL หลังจัดการสำเร็จ เพื่อกัน refresh ล้าง session ใหม่ซ้ำ

##### แยกการรีเซ็ตกับการออกโหมด

| การทำงาน | ความคืบหน้าในเครื่อง | คุกกี้สายวิจัย | โหมดหลังทำงาน |
|---|---|---|---|
| รีเซ็ตข้อมูล | ล้าง `naplab_ml_session` และ `naplab_ml_progress` | เก็บ `cohort_code` เดิม | เริ่มใหม่ในสายเดิม |
| ออกโหมดวิจัย | ล้าง session และ progress | ลบ `cohort_code` ตั้ง `app_mode=normal` | โหมดปกติ |
| เปิด `?code=normal` | เหมือนออกโหมดวิจัย | ตั้ง `app_mode=normal` ลบ `cohort_code` | โหมดปกติ |
| เปิดลิงก์วิจัยใหม่ | ล้าง session หากสายไม่ตรง | ตั้งรหัสสายใหม่ | โหมดวิจัยใหม่ |

ข้อมูลที่ส่งเข้าฐานข้อมูลแล้วต้องไม่ถูกลบ การล้างข้อมูลในเครื่องจะสร้าง session ใหม่เท่านั้น

##### อายุโหมดวิจัย 8 ชั่วโมง

กำหนดค่า `RESEARCH_MODE_MAX_AGE_SECONDS = 8 * 60 * 60` ให้กับ `naplab_ml_app_mode` และ `naplab_ml_cohort_code` ของสายวิจัย

เพิ่ม `modeExpiresAt` ลงใน `naplab_ml_session` เมื่อเข้า `/?code=<research-code>`:

```ts
interface SessionModeExpiry {
  appMode: "normal" | "research";
  researchTrack?: ResearchTrack;
  modeExpiresAt?: number;
}
```

ในโหมดวิจัย ให้ `modeExpiresAt` มีค่าเป็นเวลาที่รับลิงก์บวก 8 ชั่วโมง:

```ts
const RESEARCH_MODE_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const modeExpiresAt = Date.now() + RESEARCH_MODE_MAX_AGE_MS;
```

การอ่าน session ต้องยึดลำดับต่อไปนี้:

1. ถ้ามี `?code=` ให้ใช้คำสั่งจากลิงก์ก่อน cookie และ session เดิม
2. ถ้าเป็น `normal` หรือ `public` ให้ล้างสายวิจัยและเริ่มโหมดปกติ
3. ถ้าเป็นรหัสวิจัย ให้สร้าง session ใหม่ตามลิงก์และตั้งเวลาหมดอายุ 8 ชั่วโมง
4. ถ้าไม่มี `?code=` และโหมดวิจัยยังไม่หมดเวลา ให้ใช้ session เดิมต่อ
5. ถ้าโหมดวิจัยหมดอายุ ให้ไม่กู้ `app_mode` หรือ `cohort_code` จาก `naplab_ml_session`
6. หลังหมดอายุ ให้ส่งไปหน้าแรกของโหมดปกติหรือแสดงข้อความให้เปิดลิงก์วิจัยใหม่

ห้ามลดอายุเฉพาะ cookie เพราะ `keepSessionOnItsTrack()` ปัจจุบันอาจกู้สายวิจัยจาก session อายุ 365 วันกลับมา การเปลี่ยนคุกกี้และการกู้คืนต้องเป็นงานเดียวกัน

##### ขอบเขตที่ไม่เปลี่ยน

- โหมดปกติยังเก็บ `naplab_ml_session` และ `naplab_ml_progress` ได้สูงสุด 365 วัน
- ลิงก์วิจัยยังทำงานต่อได้ระหว่างกิจกรรมภายใน 8 ชั่วโมง รวมการ refresh
- คิวแบบประเมินที่ยังส่งไม่สำเร็จไม่ถูกล้างเมื่อเริ่ม session ใหม่
- คำตอบที่มี `is_dev_skip = true` ยังต้องถูกตัดออกจากรายงานและ export

### 3.2 สถานะความคืบหน้าในเครื่อง (`naplab_ml_progress`)
- `stars` (ดาวต่อ lesson id — ใช้หา resume point), `currentStep`, `currentLessonId`
- `learningMode`: `flow` (สายเนื้อเรื่อง/วิจัย) หรือ `manual` (โหมดอิสระ)
- `flowTrack`: `media-ai` (หรือไม่มีค่า) / `online-scam` / `research` / `elderly_research_v1` / `research_v2` — สายที่กำลังเล่น ([04](./04-application-flow.md), `src/lib/flow.ts`)
- `selfAssessment`: คำตอบแบบประเมินก่อน/หลังเรียนต่อ phase (โหมดวิจัย, `{ pre?: {...}, post?: {...} }`) — สถานะ "ทำแล้ว" ที่ใช้กันทำซ้ำอยู่ใน `selfAssessmentService` ([10](./10-research-pre-post-backend.md))

---

## 4. โฟลว์การซิงค์ข้อมูลหลังบ้าน (Backend Synchronization Flow)

1. **ก่อนยินยอม:** `progressService.saveSession()` เขียน localStorage + Cookie แต่ยังไม่ส่ง `POST /api/sessions` — อย่างไรก็ตาม **log/page view/คะแนนที่ส่งมาก่อน consent จะสร้างแถว `sessions` ให้อัตโนมัติ** ด้วย `ensureSession()` (`src/lib/dataApi.ts`, ใช้ใน `/api/action-logs`, `/api/page-views`, `/api/game-results`) เป็น `age_range = 'unknown'`, `location_consent = false` พร้อม `app_mode` / `cohort_code` จากคุกกี้ (upsert แบบ ignore duplicates ไม่ทับแถวเดิม) — เพื่อให้ FK ของ log ไม่พัง
2. **Onboarding Complete (ยินยอมข้อมูลแล้ว):** เมื่อ `consentGiven` และ `ageGroup` มีค่า `saveSession` ส่ง `apiClient.saveSession(session, { appMode, cohortCode })` → `POST /api/sessions` ซึ่ง upsert แถวเดิมด้วยอายุ พื้นที่ (อำเภอ/ตำบล) ข้อมูลอุปกรณ์ และโหมด — ส่งไม่สำเร็จจะไม่บล็อกผู้เล่น (ข้อมูลยังอยู่ในเครื่อง)
3. **Database Schema Connection:** ตาราง `sessions` เป็น parent ของ `page_views`, `action_logs`, `lesson_progress`, `quiz_attempts` และ `self_assessment_submissions` ผ่าน `session_id` — ส่วน `player_info` (กระดานคะแนน) ผูกกับ `player_uuid` ในเครื่อง ไม่ใช่ `session_id` ([03](./03-data-schema.md))
4. **การเรียกฐานข้อมูล:** route ทั้งหมดเรียก Supabase API ด้วย service role (`src/lib/dataApi.ts`) ไม่ใช่ `pg` ตรง ([13](./13-supabase-api-instead-of-pooler.md))

---

## 5. แนวทางแก้ไขการสลับเบราว์เซอร์ในอนาคต (Cross-Browser Handoff Alternatives)

เนื่องจากระบบความปลอดภัยของระบบปฏิบัติการ (Android/iOS) มีนโยบายจำกัดการเข้าถึงข้อมูลข้ามเบราว์เซอร์อย่างเข้มงวด (เช่น การเปิดลิงก์บน Chrome จะไม่สามารถเข้าถึงฐานแคชของ LINE In-App Browser ได้) หากต้องการรักษาข้อมูลผู้ใช้และไม่บังคับลงชื่อเข้าใช้ มีทางเลือกและข้อจำกัดในการพัฒนาในอนาคตดังนี้:

### ทางเลือกที่ 1: การแนบ Session ID ผ่านพารามิเตอร์ URL (URL Parameter Handoff) — แนะนำมากที่สุด
- **หลักการทำงาน:** ในหน้าแอปพลิเคชันจะมีปุ่มพิเศษ เช่น "เปิดผ่านเบราว์เซอร์หลัก (Chrome/Safari)" ซึ่งปุ่มนี้จะเรียกใช้งานคำสั่งแชร์หรือนำทางโดยผูกไอดีไปด้วย เช่น `https://domain.com/?sess=1234-5678-abcd`
- **การกู้ข้อมูล:** เมื่อเบราว์เซอร์ปลายทางเปิดลิงก์ดังกล่าวขึ้นมา จะมีสคริปต์ตรวจพบคีย์ `sess` ใน URL แล้วทำการคัดลอก Session ID นั้นไปเขียนลง LocalStorage และ Cookie ของตนเองโดยอัตโนมัติ
- **ข้อดี:** ความแม่นยำสูง (100%), ดำเนินการได้อย่างรวดเร็ว, ไม่ส่งผลกระทบต่อความเป็นส่วนตัวของผู้ใช้คนอื่น

### ทางเลือกที่ 2: ระบบกู้คืนด้วยรหัสสั้น (PIN Code Transfer)
- **หลักการทำงาน:** แสดงรหัสตัวเลข 4 หรือ 5 หลัก (เช่น `7892`) บนหน้าจอหลักของผู้เล่น 
- **การกู้ข้อมูล:** หากผู้เรียนทำกิจกรรมต่อบนเบราว์เซอร์อื่นแล้วพบว่าข้อมูลหาย สามารถไปที่เมนู "กู้ประวัติการเรียน" และกรอกรหัสตัวเลขนั้นเพื่อดึงประวัติเดิมมาสวมรอย
- **ข้อดี:** ใช้งานข้ามเครื่องหรือข้ามอุปกรณ์ได้ง่าย (เช่น ทำบนโทรศัพท์แล้วย้ายไปทำต่อบนแท็บเล็ต)

### ทางเลือกที่ 3: ระบบตรวจจับลายนิ้วมือเบราว์เซอร์ข้ามค่าย (Cross-Browser Fingerprinting)
- **หลักการทำงาน:** ใช้ลักษณะจำเพาะของเครื่อง เช่น ความเร็ว CPU, ขนาดของหน้าจอ, และระบบประมวลผลกราฟิกเพื่อเจนไอดี
- **ข้อจำกัด:** **ไม่แนะนำ** เนื่องจาก Safari และ Chrome จะแสดงค่าตัวแปรจำเพาะด้านกราฟิกและ User-Agent ที่ต่างกันอย่างมาก ทำให้ยากในการจับคู่ให้ตรงกันข้ามค่ายเบราว์เซอร์

### ทางเลือกที่ 4: การจับกลุ่มผ่านที่อยู่ไอพีและพิกัด (IP & GPS Clustering)
- **หลักการทำงาน:** เครื่องที่เข้าใช้ใหม่ในพิกัด GPS เดียวกันและ IP เครือข่ายเดียวกันในจังหวะเดียวกัน จะถูกจับรวมกับเซสชันเดิม
- **ข้อจำกัดและความเสี่ยง:** **ห้ามใช้ในโครงการนี้** เนื่องจากจัดกิจกรรมเวิร์กช็อปร่วมกับชุมชนผู้สูงอายุ ซึ่งผู้เข้าร่วมงานจำนวนมาก (50-100 คน) จะนั่งอบรมร่วมกันในสถานที่เดียวกัน ใช้สัญญาณ Wi-Fi หรือเครือข่ายมือถือเดียวกัน และได้พิกัดพิกัด GPS ใกล้เคียงกัน ส่งผลให้ระบบอาจรวบรวมประวัติของหลายคนเข้าไปยังไอดีเดียวกันโดยไม่ได้ตั้งใจ

## 6. การบันทึกข้อมูลรายละเอียดอุปกรณ์ด้วย UAParser.js (Device Logging — ทำแล้ว)

> **สถานะ (2026-12-09):** ทำแล้ว — `ua-parser-js` อยู่ใน dependencies, `progressService.getDeviceMetadata()` เก็บข้อมูลอุปกรณ์ลง `session.deviceMetadata` ตอนสร้างเซสชัน (และเติมให้เซสชันเก่าที่ยังไม่มี) แล้วส่งขึ้นคอลัมน์ `sessions.device_metadata` (JSONB); `action_logs.payload` มี `userAgent` / `screenSize` ทุก event — **ไม่ได้ใช้ข้อมูลนี้จับคู่เซสชันข้ามเบราว์เซอร์** (ข้อ 6.3 ข้อ 2 และการใช้ GPS ยังเป็นแค่แนวคิด; ระบบไม่เก็บ GPS แล้ว) โค้ดด้านล่างเป็นแนวคิดตั้งต้น ฟิลด์จริงดูที่ `getDeviceMetadata()`

เพื่อระบุพฤติกรรมการใช้งานและตรวจวิเคราะห์การกระจายตัวของอุปกรณ์ที่เข้าใช้ของกลุ่มเป้าหมาย (เช่น สัดส่วนผู้ใช้ iOS vs Android หรือสัดส่วนหน้าจอมือถือแต่ละรุ่นของกลุ่มผู้สูงอายุ) มีข้อเสนอแนะในการติดตั้งและจัดเก็บข้อมูลอุปกรณ์ฝั่งไคลเอนต์ดังนี้:

### 6.1 ตรรกะการรวบรวมข้อมูลฝั่ง Client
เราสามารถติดตั้งโมดูล `ua-parser-js` เพื่อใช้งานในบริการการบันทึก Log และการเชื่อมต่อเซสชัน:
1. ทำการเรียกเก็บข้อมูลระบบจำเพาะของเครื่องบนไคลเอนต์เมื่อเซสชันเริ่มต้นขึ้น:
   ```typescript
   import { UAParser } from "ua-parser-js";

   export function getDeviceMetadata() {
     const parser = new UAParser();
     const device = parser.getDevice();
     const os = parser.getOS();
     const browser = parser.getBrowser();

     return {
       device_vendor: device.vendor || "Unknown",
       device_model: device.model || "Unknown",
       device_type: device.type || "mobile",
       os_name: os.name || "Unknown",
       os_version: os.version || "Unknown",
       browser_name: browser.name || "Unknown",
       browser_version: browser.version || "Unknown",
       screen_resolution: `${window.screen.width}x${window.screen.height}`
     };
   }
   ```

### 6.2 การออกแบบส่วนเก็บข้อมูลในฐานข้อมูล (Database Schema Update)
1. **ตาราง `sessions`:** เพิ่มคอลัมน์ `device_metadata` (ประเภทข้อมูล `JSONB`) เพื่อบันทึกสเปกเครื่องทั้งหมดตั้งแต่วันที่สร้างเซสชัน
   ```sql
   ALTER TABLE sessions ADD COLUMN device_metadata JSONB DEFAULT '{}'::jsonb;
   ```
2. **ตาราง `action_logs` / `page_views`:** บันทึกข้อมูลเมทาดาต้าของอุปกรณ์เพื่อวิเคราะห์ในแง่ของระบบรักษาความปลอดภัยและการสืบหาเซสชันเครื่องเดิมข้ามเบราว์เซอร์ (Fuzzy match)

### 6.3 ประโยชน์การวิเคราะห์พฤติกรรม (Behavioral Analysis Benefits)
- **การแยกแยะพฤติกรรมการเล่น:** สามารถนำรุ่นและประเภทอุปกรณ์มาจัดกลุ่มร่วมกับ Log พฤติกรรมการเล่นเกมย่อย (เช่น ตรวจสอบว่าผู้สูงอายุที่ใช้มือถือแอนดรอยด์สเปกต่ำมีอัตราการเล่นเกมผ่านสำเร็จช้ากว่าเนื่องจากปัญหากราฟิกกระตุกหรือไม่)
- **การระบุผู้ใช้อุปกรณ์เดิม (Duplicate Identification):** ใช้ค่าประกอบของยี่ห้อ รุ่น และความละเอียดจอภาพ ร่วมกับเวลาและพิกัด GPS ในเวิร์กช็อปเพื่อระบุว่าเครื่องไหนคือเครื่องที่เคยล้างแคช/ข้อมูลเบราว์เซอร์ไป เพื่อจัดระเบียบข้อมูลสถิติ NAPLAB หลังบ้านให้สะอาดที่สุด

---

## เอกสารโค้ดและข้อมูลอ้างอิงที่เกี่ยวข้อง
- **บริการการจัดการความคืบหน้า:** [progressService.ts](../../src/services/progressService.ts)
- **พจนานุกรมตารางฐานข้อมูล:** [03-Data Schema](03-data-schema.md)
- **ระบบและ Guard ทางเดินแอปพลิเคชัน:** [04-Application Flow & Routing](04-application-flow.md)
