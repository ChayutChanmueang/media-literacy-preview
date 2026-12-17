# คู่มือตั้งค่า Key / Environment Variables สำหรับ Deploy ขึ้น CAMT Portainer

ไฟล์นี้สรุปตำแหน่งที่ต้องนำ Key และตัวแปรแต่ละชุดไปใส่ (ห้าม commit ค่าจริงลง Git เด็ดขาด)

---

## 1. ใส่ใน GitLab (`Settings → CI/CD → Variables`)

> ⚠️ **หัวข้อ 1 และ 3 เลิกใช้แล้ว** — CI ปัจจุบัน build image เข้า GitLab Registry ด้วยตัวแปรที่ GitLab ให้มาเอง ไม่ deploy และไม่ต้องตั้งตัวแปรใด ดู [image จาก GitLab CI](./docker-portainer-guide.md#image-จาก-gitlab-ci)

ใช้สำหรับให้ GitLab CI build Docker image และสั่ง Portainer (`https://dev2.camt.cmu.ac.th/`) อัปเดต Stack อัตโนมัติ (วิธี B)

| Key | ตัวอย่างค่า | Masked | Protected | Expand | หมายเหตุ |
| --- | --- | :---: | :---: | :---: | --- |
| `PORTAINER_URL` | `https://dev2.camt.cmu.ac.th` | - | - | - | URL ของ Portainer |
| `PORTAINER_API_KEY` | `ptr_xxxxxxxxxxxx` | ✅ | ✅ | ❌ | Access Token จาก Portainer (`My account → Access tokens`) |
| `PORTAINER_STACK_ID` | `12` | - | - | - | เลข Stack ID จาก URL หน้า Stack production ใน Portainer |
| `DOCKERHUB_USERNAME` | `naplabstudio` | - | - | - | *(ไม่บังคับ)* Username Docker Hub |
| `DOCKERHUB_TOKEN` | `dckr_pat_xxxx` | ✅ | ✅ | ❌ | *(ไม่บังคับ)* Access Token Docker Hub |
| `DOCKERHUB_REPO` | `naplabstudio/media-literacy` | - | - | - | ชื่อ repository บน Docker Hub |

> หมายเหตุ: pipeline รันเฉพาะ MR ที่เข้า `main`, การ push เข้า `main` และ tag `vX.Y.Z` — branch `development` และ branch อื่นไม่รัน pipeline และไม่ deploy อัตโนมัติ ถ้าต้องการอัปเดตเครื่อง dev ให้กด redeploy ใน Portainer เอง

---

## 2. ใส่ใน Portainer (`Stacks → เลือก Stack → Environment variables`)

สามารถกรอกทีละบรรทัด หรือกดปุ่ม **Load variables from .env file** แล้วอัปโหลดไฟล์ `.env.portainer` (ไฟล์นี้อยู่ใน `.gitignore` แล้ว ไม่ถูก commit ขึ้น Git)

| ตัวแปร | ตัวอย่างค่าบน CAMT Self-hosted | หมายเหตุ |
| --- | --- | --- |
| `DOCKERHUB_IMAGE` | `naplabstudio/media-literacy:latest` | image ที่ดึงมา deploy |
| `APP_MODE` | `normal` | ใช้ `/?code=research` สำหรับรอบวิจัย |
| `RESEARCH_ACCESS_CODE` | `research` | รหัสในลิงก์ `/?code=...` ของสาย `research`; `/?code=elderly_research_v1` ใช้ได้เสมอ ไม่ต้องตั้งค่า |
| `STAFF_MODE_PIN` | *(ตั้ง PIN ยาว 6+ หลัก)* | สำหรับปลดล็อกปุ่มสลับโหมดเจ้าหน้าที่ |
| `SUPABASE_URL` | `http://kong:8000` | URL ภายใน Docker network `supabase_default` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://your-supabase-domain` | URL ภายนอกของ Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJ...` | anon key ของโปรเจกต์ |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` | **ลับ** ห้ามขึ้นต้นด้วย `NEXT_PUBLIC_` |
| `DATABASE_URL` | `postgres://postgres:PASSWORD@db:5432/postgres` | ต่อ Postgres ภายใน Docker network |
| `ANALYTICS_EXPORT_KEY` | *(random secret ยาว 32+ ตัว)* | คีย์สำหรับ `GET /api/analytics/export` |

---

## 3. การตั้งค่า Docker Hub Visibility (`Public` vs `Private`)

- **แนะนำ `Public`:** หาก Portainer (`dev2.camt.cmu.ac.th`) ไม่ได้ผูก Docker Hub Registry ไว้ ให้ตั้ง repository `naplabstudio/media-literacy` บน Docker Hub เป็น **`Public`** เพื่อให้ Portainer pull image ได้ทันที (ใน image ไม่มี secret เพราะค่าความลับทั้งหมดอยู่ใน Portainer Stack Env)
- **กรณีใช้ `Private`:** ต้องเพิ่มบัญชี Docker Hub ใน Portainer ก่อนที่ **Registries → Add registry → Docker Hub** (ใส่ `DOCKERHUB_USERNAME` + `DOCKERHUB_TOKEN`) มิฉะนั้น Portainer จะ pull image ไม่ผ่าน
