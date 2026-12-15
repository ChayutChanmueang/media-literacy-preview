---
type: wiki-article
title: ML — พัฒนาการของ CI/CD ตั้งแต่เริ่มโครงการถึงปัจจุบัน
description: สรุปการศึกษาและการปรับเปลี่ยน pipeline build/deploy ของรู้ทันสื่อ Interactive เหตุผลของแต่ละรอบ และรูปแบบที่ใช้อยู่
resource: https://gitlab.com/camtcmu/naplab/Group_ML/media-literacy
tags: [media-literacy, ci-cd, gitlab, docker, portainer, camt]
timestamp: 2026-12-13T00:10:00+07:00
---

# พัฒนาการของ CI/CD — รู้ทันสื่อ Interactive

**ปัจจุบัน:** GitLab CI ตรวจ type และ build image บน runner ของทีม คนเป็นผู้สั่ง deploy ขึ้น CAMT จากเครื่องตัวเอง ไม่มี job deploy

วิธีใช้งานทีละขั้นอยู่ใน [docker-portainer-guide.md](./docker-portainer-guide.md) หน้านี้เล่าว่ามาถึงรูปแบบนี้ได้อย่างไร

## 1. สรุปแต่ละช่วง

| ช่วง (2026) | รูปแบบ | ใคร build | ใคร deploy | ที่เก็บ image |
|:--|:--|:--|:--|:--|
| ก.ค. – ก.ย. | สคริปต์และ compose สำหรับ Portainer ยังไม่มี CI | เครื่องคน | คน | Docker Hub |
| 5 ต.ค. | GitLab CI เต็มรูป | CI | dev อัตโนมัติ, production กดเอง (webhook) | GitLab Registry และ Docker Hub |
| 6 พ.ย. | ตัดเหลือ build และ deploy | CI | CI เรียก Portainer webhook | GitLab Registry |
| 6–7 ธ.ค. | deploy ผ่าน Portainer API | CI | อัตโนมัติเมื่อเข้า `main` | Docker Hub |
| 10 ธ.ค. | ปิด CI ใช้ local pipeline | เครื่องคน | คน | ไม่มี registry |
| **12 ธ.ค. (ปัจจุบัน)** | CI build, คน deploy | CI บน runner `selfhosted` | คน | GitLab Registry |

## 2. รายละเอียดและเหตุผล

### 2.1 ช่วงเริ่มต้น (ก.ค. – ก.ย.)

- ทำ `Dockerfile` แบบหลายขั้น และ compose สำหรับวางใน Portainer ของ CAMT
- สถาปัตยกรรมเปลี่ยนจาก Supabase มาเป็น Express แล้วย้ายเป็น Next.js ไฟล์ Docker ปรับตาม
- เอกสารช่วงนั้นระบุว่าระบบ deploy บน Vercel และเตรียมยื่นขอเครื่องแม่ข่ายกับโดเมนของ CAMT
- 18 ก.ย. เพิ่ม image สำหรับโหมดพัฒนา (`DockerDev`)

### 2.2 GitLab CI ครั้งแรก (5 ต.ค.)

- ตรวจ type และ build ทุก MR กับ branch ส่วน lint และ unit test ตั้งให้ล้มได้โดยไม่ขวาง
- `main` build image จริง `development` build image สำหรับ dev
- มี job SonarQube และ Playwright แบบกดเอง

### 2.3 ลดให้เหลือเท่าที่ใช้ (6 พ.ย.)

- ตัด lint, typecheck, unit test, e2e และ SonarQube ออก ให้รันในเครื่องก่อน push
- เหลือ `build` และ `deploy`

### 2.4 deploy อัตโนมัติ (6–7 ธ.ค.)

- เพิ่มการสั่ง redeploy ผ่าน Portainer REST API เป็นทางสำรองของ webhook
- เพิ่ม `/api/health` ที่บอก commit ที่รันอยู่
- pipeline รันเฉพาะงานที่เกี่ยวกับ `main` และ deploy production เอง

### 2.5 ปิด CI ย้ายมา local pipeline (10 ธ.ค.)

- เขียน [`camt-direct-deploy.cjs`](../../../scripts/deploy/camt-direct-deploy.cjs): build ในเครื่อง ส่ง image ผ่าน Portainer API แล้วรอจน `/api/health` ตอบ commit ใหม่ รองรับการย้อนกลับ
- เหตุผลตาม commit: การ merge เข้า `main` ต้องไม่ deploy ซ้ำอีกรอบ, Docker Hub ของโครงการปิดแล้ว และ CAMT เคยดึง image จาก Docker Hub ไม่ได้
- ตั้งกติกา image ติด tag ตามเวอร์ชัน และไม่ build ทับเวอร์ชันเดิมจาก commit อื่น

### 2.6 ศึกษา web_naplab แล้วปรับใช้ (12 ธ.ค.)

ศึกษา pipeline บน branch `development` ของ `web_naplab` พบว่า CI ทำแค่ตรวจ type, build image เข้า GitLab Registry และสแกนช่องโหว่ บน runner ของทีม ส่วน job deploy ถูกลบไปแล้วเพราะ runner ของ gitlab.com เข้าเครื่องในวง LAN ไม่ได้

| หัวข้อ | web_naplab | media-literacy |
|:--|:--|:--|
| CI | typecheck, build, scan (Trivy) | typecheck, build |
| runner | `selfhosted` | `selfhosted` (ของกลุ่ม `naplab`) |
| ปลายทาง | เซิร์ฟเวอร์ใน LAN ผ่าน SSH | CAMT ผ่าน Portainer API |
| ทางส่ง image | เซิร์ฟเวอร์ดึงจาก Registry | เครื่องคนดึงจาก Registry แล้วอัปโหลดให้ CAMT |
| token | `.secrets/config/.env.registry` | `.secrets/config/.env.registry` (แบบเดียวกัน) |
| ผู้ deploy | คน | คน |

สิ่งที่เปลี่ยนในโปรเจกต์นี้

- [`.gitlab-ci.yml`](../../../.gitlab-ci.yml): `test:typecheck` และ `build:image` บน `main` อัตโนมัติ, `audit` กด build เอง
- สคริปต์ deploy เพิ่ม `--from-registry` และ `--build-only --tag` CI กับเครื่องคนจึง build ด้วยคำสั่งชุดเดียวกัน
- สคริปต์ปฏิเสธ image ที่ไม่ได้ build จาก commit ที่ checkout อยู่
- Portainer API key อยู่ในเครื่องคน ไม่ต้องใส่ใน GitLab

## 3. รูปแบบที่ใช้อยู่

1. พัฒนาบน `audit` ปรับเลขเวอร์ชันใน `package.json` เมื่อจะออกรุ่น
2. merge เข้า `main` แล้ว push
3. CI ตรวจ type และ build image ติด tag เป็น commit 7 ตัว
4. บนเครื่องที่จะ deploy อยู่ที่ commit เดียวกัน

```bash
npm run deploy:camt -- --from-registry          # dry run
npm run deploy:camt -- --from-registry --apply  # deploy
```

ทางเดิมที่ build ในเครื่อง (`npm run deploy:camt -- --apply`) ยังใช้ได้ เมื่อ CI หรือ Registry ใช้ไม่ได้

## 4. ผลการตรวจสอบวันที่ 12 ธ.ค.

- CI บน runner ผ่านทั้งบน `audit` และ `main`
- ดึง image ด้วย deploy token ได้ และไม่มี login ค้างหลังจบ
- `docker save` แล้ว `docker load` กลับ image ยังระบุ commit ถูกต้อง และเปิดรันในเครื่องตอบ `/api/health` ได้
- deploy `0.32.3` (`6545111`) ขึ้น CAMT ด้วย image จาก Registry สำเร็จ เป็นครั้งแรกของรูปแบบนี้ `/api/health` ของระบบจริงตอบ `0.32.3` และหน้าแรกตอบ 200 ย้อนกลับได้ด้วย `rollback --tag 0.32.2`

## 5. บทเรียน

- ให้การ merge กับการ deploy เป็นคนละการตัดสินใจ ระบบมีผู้ใช้จริงและมีกิจกรรมวิจัยภาคสนาม
- image ต้องบอกได้ว่ามาจาก commit ไหน (`/api/health` และ label `org.opencontainers.image.revision`)
- pipeline ที่พึ่งบริการภายนอกต้องมีทางสำรอง กรณี Docker Hub ทำให้ต้องมีทางส่ง image ผ่าน Portainer
- ก่อนยกแบบจากโปรเจกต์อื่น อ่านว่ามันทำอะไรจริง pipeline ของ `web_naplab` ไม่ได้ deploy ให้อย่างที่เข้าใจกันตอนแรก

## 6. งานที่ยังค้าง

- ตั้ง cleanup policy ของ GitLab Registry `main` สะสม image ทุกครั้งที่ push
- unit test ล้ม 41 ข้อใน 6 ไฟล์ (พบ 12 ธ.ค. ล้มอยู่ก่อนการแก้ pipeline) และ CI ไม่ได้รัน unit test
- ยังไม่มีการสแกนช่องโหว่ของ image แบบที่ `web_naplab` มี
- [gitlab-ci-variables.md](./gitlab-ci-variables.md) หัวข้อ 1 และ 3 เลิกใช้แล้ว ควรเขียนใหม่

## 7. ทางทำให้ CI deploy ขึ้น CAMT ได้ (กำลังประเมิน)

**ข้อสรุปปัจจุบัน:** deploy จาก CI ยังทำไม่ได้ เพราะ runner `selfhosted` (CT 119) ต่อ CAMT แล้ว timeout (ทดสอบ 12 ธ.ค.) ส่วนรูปแบบ "ให้ CAMT ดึง image เองจาก registry กลาง" เลิกแล้ว เพราะต้องเดินทางสองทอดและเสียเวลา deploy ไป-กลับ (ทีมจึงเลิกใช้ Docker Hub และอัปโหลดเข้า Portainer API ตรง ๆ) การเปลี่ยนไปใช้ GitLab Registry ก็ยังเป็นสองทอดเหมือนเดิม

ทางที่ทำให้ CI ถึง Portainer ได้ ต้องย้าย runner ไปอยู่ในวงที่เข้าถึงได้:

| ทาง | หลักการ | อุปสรรค |
|:--|:--|:--|
| 1. runner ภายในวง CAMT | runner เชื่อมออก gitlab.com ทาง HTTPS เท่านั้น | CAMT ต้องอนุญาต |
| 2. เปิดเครือข่ายถาวร | site-to-site หรืออนุญาต IP ขาออก | IT มช./CAMT อนุมัติ |
| 3. runner ต่อ CMU VPN เอง (ทางหลักที่เลือก) | `openconnect` + `ocproxy` แบบ split tunnel | ล็อกอิน SSO ต้องมีคน — ใช้ได้ถ้า auth cookie ต่อซ้ำได้ |

**ผลตรวจ CMU VPN (12 ธ.ค.):** `vpn-gateway.cmu.ac.th` (GlobalProtect) บังคับ SAML (`saml-auth-method = REDIRECT`); log ของการล็อกอินจริงรายงาน idle timeout 180 นาที, rekey 180 นาที และ session authentication หมดอายุ 30 วัน ยังไม่ได้พิสูจน์ว่าต่อซ้ำด้วย cookie ได้ ทดสอบด้วย `scripts/vpn/cmu-vpn-cookie-test.sh` ใน repo `naplab-ai-assistant` (ต้องรันบนเครื่องที่มีหน้าจอตอนอยู่ที่คณะ) ถ้าผ่าน จะตั้ง runner แยก (tag `camt`, เฉพาะ `main` ที่ protected) และเพิ่ม job `deploy:camt` เริ่มเป็นกดเองก่อน ถ้าไม่ผ่านให้ขอทาง 1 หรือ 2

ภาพรวมของแนวทางข้ามโปรเจค: [CI/CD Deployment Playbook](../../../../../Wiki/playbook/ci-cd-deployment-playbook.md)

## ความเชื่อมโยง

- [docker-portainer-guide.md](./docker-portainer-guide.md) — ขั้นตอน build, deploy และย้อนกลับ
- [supabase-single-entry-setup.md](./supabase-single-entry-setup.md) — stack Supabase บน CAMT
- [changelog](../../changelog.md) — บันทึกการเปลี่ยนแปลงรายเวอร์ชัน

---

**อัปเดตล่าสุด:** 2026-12-12
**แหล่งข้อมูล:** ประวัติ git, `docs/changelog.md`, และ `docs/deployment/ci-image-pipeline.md` ของ `web_naplab`
