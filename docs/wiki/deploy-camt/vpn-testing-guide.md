# คู่มือการทดสอบระบบบนเครือข่าย CAMT ผ่าน CMU VPN SOCKS5 Proxy

เอกสารนี้สรุปเทคนิคการทดสอบระบบที่โฮสต์อยู่บนเครือข่ายภายในของ CAMT/มช. (เช่น `https://ageconnect.camt.cmu.ac.th` และ `https://dev2.camt.cmu.ac.th`) จากเครื่องพัฒนาหรือเครื่องที่อยู่นอกเครือข่าย โดยใช้ **SOCKS5 Proxy (`127.0.0.1:1080`)** ร่วมกับ `gp-saml-gui` + `ocproxy` เพื่อไม่ให้กระทบ Routing Table หลัก, SSH หรือ Docker Networking ของเครื่อง

---

## 1. สถาปัตยกรรมและหลักการทำงาน

```text
[curl / Chrome / Playwright]
        │  socks5://127.0.0.1:1080 (รวม DNS resolution)
        ▼
[ocproxy -D 1080] ──▶ [OpenConnect ESP Tunnel (vpn-gateway.cmu.ac.th)]
                                │
                                ▼
                  [ageconnect.camt.cmu.ac.th / dev2.camt.cmu.ac.th]
```

- ใช้ **`cmu-vpn-proxy`** (`/home/debian/.local/bin/cmu-vpn-proxy`) เพื่อเปิด `gp-saml-gui` เชื่อมต่อ `vpn-gateway.cmu.ac.th` และรัน `--script-tun --script="ocproxy -D 1080"`
- **ข้อดี:** ไม่แก้ default route ของเครื่อง (SSH / Docker / Internet ปกติไม่หลุด) และเลือกส่งเฉพาะทราฟฟิกที่ชี้มา `127.0.0.1:1080` เข้า VPN เท่านั้น

---

## 2. ขั้นตอนการเปิดใช้งาน VPN Proxy

1. เปิด terminal หรือรันเป็น background daemon:
   ```bash
   cmu-vpn-proxy
   ```
   *(ระบบจะเปิดหน้าต่าง CMU / Microsoft SSO บน `DISPLAY=:20.0` หากยังไม่มี session หรือเชื่อมต่ออัตโนมัติหาก session ยังไม่หมดอายุ)*
2. ตรวจสอบว่าพอร์ต `1080` เปิดรับการเชื่อมต่อแล้ว:
   ```bash
   ss -tln | grep 1080
   ```
   ต้องเห็น `LISTEN ... 127.0.0.1:1080`

---

## 3. เทคนิคการทดสอบแต่ละเครื่องมือ

### 3.1 ทดสอบ Endpoint ด้วย `curl`

ต้องใช้ **`--socks5-hostname`** (ไม่ใช่ `--socks5` ธรรมดา) เพื่อให้ส่ง DNS lookup ผ่าน SOCKS5 proxy ด้วย:

```bash
for path in "/" "/?code=research" "/admin/login" "/admin/monitor" "/api/action-logs"; do
  echo "=== GET https://ageconnect.camt.cmu.ac.th${path} ==="
  curl -sS --max-time 15 --socks5-hostname 127.0.0.1:1080 -D - -o /dev/null \
    "https://ageconnect.camt.cmu.ac.th${path}" | head -n 15
done
```

> **หมายเหตุ:** ตั้งแต่เวอร์ชันที่ปิด endpoint สาธารณะ `GET /api/action-logs` จะตอบ `401/403` หากไม่มี monitor token (`Authorization: Bearer …`) หรือไม่ได้ล็อกอิน `/admin` — เป็นผลลัพธ์ที่ถูกต้อง ไม่ใช่ข้อผิดพลาด

### 3.2 ทดสอบแบบ Manual ด้วย Chrome (`cmu-vpn-chrome`)

ใช้สคริปต์ `cmu-vpn-chrome` ซึ่งเปิด Google Chrome ด้วยโปรไฟล์แยก (`~/.config/google-chrome-cmu-vpn`) และ `--proxy-server="socks5://127.0.0.1:1080"` เพื่อไม่ให้กระทบ Chrome โปรไฟล์หลัก:

```bash
cmu-vpn-chrome https://ageconnect.camt.cmu.ac.th/?code=research
```

### 3.3 ทดสอบอัตโนมัติด้วย Playwright

ส่งค่า `proxy: { server: "socks5://127.0.0.1:1080" }` ตอน `chromium.launch(...)`:

```js
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  proxy: { server: "socks5://127.0.0.1:1080" },
});
```

---

## 4. ข้อควรระวังในการทดสอบ Production

1. **แยกสภาพแวดล้อมให้ชัด:** หากต้องการทดสอบ Flow ที่มีการเขียนข้อมูล (`POST /api/sessions`, `POST /api/self-assessment`) โดยไม่ให้มีข้อมูลทดสอบปนในฐานข้อมูลจริง ให้ทดสอบกับ Local Full-Stack (`http://127.0.0.1:8080`) ก่อน แล้วค่อยรัน Smoke Test บน Production เท่าที่จำเป็น
2. **ตรวจสอบ Seed ของแบบประเมินก่อนทดสอบโหมดวิจัย:** โหมดวิจัยต้องมีชุดคำถามทั้ง `sa-v1` (12 ข้อสำหรับ Pre-test) และ `sa-v1-post` (15 ข้อสำหรับ Post-test) ในตาราง `public.self_assessment_items` — หากขาด `sa-v1-post` จะทำให้ `POST /api/self-assessment` (post) คืนค่า `500` สามารถเติมแบบ idempotent ได้ด้วย:
   ```bash
   node scripts/db/migrate-self-assessment.cjs
   ```
3. **อ้างอิงรายงานผลทดสอบจริง:** ดูตัวอย่างผลลัพธ์และหลักฐานการทดสอบได้ที่ [2026-12-07-research-smoke-test.md](../../agile/reports/2026-12-07-research-smoke-test.md)

## 5. ข้อมูลเซสชันของเกตเวย์ (จาก log การล็อกอินจริง 12 ธ.ค.)

| ค่า | ผล |
|:--|:--|
| วิธียืนยันตัวตน | SAML ผ่าน Microsoft SSO (`saml-auth-method = REDIRECT`) ต้องมีคนล็อกอิน |
| Idle timeout / rekey | 180 นาที / 180 นาที |
| Session authentication | หมดอายุ 30 วันหลังล็อกอิน |

ข้อควรระวัง: ไฟล์ log ของ `cmu-vpn-proxy` (`~/.local/state/cmu-vpn-proxy.log`) มีข้อมูล cookie และสิทธิ์เป็น 664 ควร `chmod 600` และไม่ส่งต่อ ดูแนวทางต่อ VPN จาก runner ได้ที่ [ci-cd-evolution.md](./ci-cd-evolution.md) หัวข้อ 7

