# 🐳 คู่มือ Build Docker image + Deploy ผ่าน Portainer (CAMT)

**สถานะ:** ใช้งานจริง · deploy โดยคนจากเครื่องด้วย [local pipeline](#deploy-จากเครื่องตัวเองเข้า-camt-local-pipeline) เท่านั้น · GitLab CI [build image ให้](#image-จาก-gitlab-ci) แต่ไม่ deploy · ไม่ใช้ Docker Hub (ตั้งแต่ 2026-12-10)

ไฟล์ที่เกี่ยวข้องอยู่ใต้โฟลเดอร์ [`docker/`](../../../docker/) ที่ root ของ repo:

| ไฟล์ | หน้าที่ |
| --- | --- |
| [`docker/Dockerfile`](../../../docker/Dockerfile) | Multi-stage build: `npm run build` ด้วย Node 24 แล้วรันตัวรันไทม์ Node.js สำหรับ Express API Backend |
| [`docker/nginx.conf`](../../../docker/nginx.conf) | (สิทธิ์สำรอง/ไม่ได้ใช้) ไฟล์คอนฟิก Nginx เดิม |
| [`docker/Dockerfile.dockerignore`](../../../docker/Dockerfile.dockerignore) | กันไม่ให้ `node_modules`, `.env*`, `docs/` หลุดเข้า build context — ตั้งชื่อตามธรรมเนียม BuildKit (`<Dockerfile>.dockerignore`) เพราะ Dockerfile ไม่ได้อยู่ที่ root เหมือน `.dockerignore` ปกติ |
| [`docker/docker-compose.portainer.yml`](../../../docker/docker-compose.portainer.yml) | Stack file ใช้วางใน Portainer — สำหรับรัน Web App คู่กับ PostgreSQL |

> ⚠️ **Build context ต้องเป็น root ของ repo เสมอ** (ไม่ใช่โฟลเดอร์ `docker/`) เพราะ Dockerfile ต้อง `COPY` ทั้ง `package.json` และ `src/` ที่อยู่ที่ root — ใช้ `-f docker/Dockerfile` ระบุตำแหน่ง Dockerfile แต่ยังส่ง `.` (root) เป็น context เหมือนเดิม (ดูคำสั่งเต็มด้านล่าง)

---

## 1. หลักการสำคัญที่ต้องเข้าใจก่อน

- โปรเจกต์เปลี่ยนมาใช้ **Node.js Express backend** (`server.js`) ในการเสิร์ฟไฟล์และรัน API ดังนั้นความต้องการหลักของรันไทม์คือต้องเชื่อมต่อกับ **PostgreSQL Database** เพื่อเก็บข้อมูล Log ต่างๆ
- ในไฟล์ `docker-compose.portainer.yml` ได้ทำการผนวกคอนเทนเนอร์ฐานข้อมูล `db` (Postgres 15) เข้ามาอยู่ใน Stack เดียวกัน ทำให้ Portainer สามารถสปินอัปทั้งเว็บแอปพลิเคชันและฐานข้อมูลร่วมกันได้ทันที
- คอนเทนเนอร์ฐานข้อมูลจะมีการ Mount ตัวสคริปต์ [supabase-schema.sql](../../supabase-schema.sql) ในโฟลเดอร์ `/docker-entrypoint-initdb.d/` ซึ่งช่วยสร้าง Schema และตารางเริ่มต้นให้เองโดยอัตโนมัติ (จะรองรับเฉพาะการ deploy แบบดึงข้อมูลผ่าน Git Repository บน Portainer เท่านั้น)

---

## 2. Build image ในเครื่อง

```bash
# รันจาก root ของ repo (context = .) แต่ชี้ -f ไปที่ Dockerfile ใน docker/
docker build \
  -f docker/Dockerfile \
  -t naplabstudio/media-literacy:latest \
  .
```

แทน `naplabstudio` ด้วยชื่อบัญชี Docker Hub ของคุณ (กรณีต้องการเปลี่ยน)

ทดสอบก่อน push (ต้องระบุ DATABASE_URL ของฐานข้อมูลทดสอบด้วย):

```bash
docker run --rm -p 8080:8080 -e DATABASE_URL="postgresql://user:password@host.docker.internal:5432/dbname" naplabstudio/media-literacy:latest
# เปิด http://localhost:8080 เช็คว่าแอปโหลดและใช้งานได้ปกติ
```

---

## 3. Registry

GitLab Container Registry ของโปรเจกต์ (`registry.gitlab.com/camtcmu/naplab/group_ml/media-literacy`) เก็บ image ที่ CI build ติด tag = commit 7 ตัว — บัญชี `naplabstudio` บน Docker Hub ปิดแล้ว (2026-12-10) ชื่อ `naplabstudio/media-literacy:<version>` เป็นแค่ชื่อ image บนเซิร์ฟเวอร์ CAMT
ตอน deploy สคริปต์สั่งให้ CAMT ดึง image จาก registry เองผ่าน Portainer API (ผ่าน VPN ไปแค่คำสั่งเล็ก ๆ) ถ้า CAMT ดึงไม่ได้ สคริปต์จะถอยไปดึงลงเครื่องคนสั่งแล้วอัปโหลดขึ้นแทน **ห้าม prune image ที่ stack ใช้อยู่ และห้ามกด Re-pull image** ใน Portainer

---

## 4. Deploy ผ่าน Portainer

1. เข้าระบบ Portainer ของเครื่องแม่ข่าย CAMT ที่ **[https://dev2.camt.cmu.ac.th/](https://dev2.camt.cmu.ac.th/)**
2. เลือก **Use internal authentication** แล้วใช้บัญชีที่เจ้าของระบบจัดสรร
   ห้ามเก็บ username หรือ password ใน Git ให้เก็บใน password manager ที่ทีมอนุมัติ
3. เข้าไปที่ **Primary** → **Stacks** → **Add stack**
4. ตั้งชื่อ stack: `ageconnect-ml-318`
5. เลือกวิธีใส่ compose file แบบใดแบบหนึ่ง:
   - **Repository** (แนะนำ): ชี้ไปที่ Git Repository นี้ + path `docker/docker-compose.portainer.yml` เพื่อให้ตัว DB สามารถเข้าถึงสคริปต์สร้างตาราง `supabase-schema.sql` ในโปรเจกต์ได้ผ่าน Volume mount
   - **Web editor**: วางเนื้อหาไฟล์ [`docker/docker-compose.portainer.yml`](../../../docker/docker-compose.portainer.yml) ตรงๆ (แต่ต้องรันสคริปต์ DDL เพื่อสร้างตารางในฐานข้อมูลเองในภายหลัง เนื่องจากไม่สามารถดึงไฟล์สคริปต์มาทำ volume mount ได้)
6. เลื่อนลงมาที่ **Environment variables** (คนละส่วนกับตัว compose file) แล้วระบุค่าความต้องการของโปรเจกต์:

   | Name | Value | Description |
   | --- | --- | --- |
   | `DOCKERHUB_IMAGE` | `naplabstudio/media-literacy:0.32.2` | ชื่อ image บนเซิร์ฟเวอร์ (สคริปต์ deploy เปลี่ยนค่านี้ให้) |
   | `HOST_PORT` | `10980` (หรือตามพอร์ตภายใน `109XX` ที่จัดสรร) | พอร์ตภายในเครื่องโฮสต์ (Internal Host Port) |
   | `DATABASE_URL` | `postgres://<user>:<รหัสผ่าน>@<host>:6543/postgres?pgbouncer=true` (ค่าจริงขอจากผู้ดูแลระบบ — **ห้ามเขียนค่าจริงลงเอกสาร**) | สคริปต์ผู้ดูแลเท่านั้น — โปรเซสเว็บไม่เปิดสายนี้แล้ว ([docs/software/13](../../software/13-supabase-api-instead-of-pooler.md)) |
   | `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | URL ของ Supabase เครื่องนี้ / publishable หรือ anon key | ใช้ล็อกอินเจ้าหน้าที่และเรียก API — ต้องคู่กับ `SUPABASE_SERVICE_ROLE_KEY` ถึงจะเปิด `/admin` ([docs/software/12](../../software/12-data-export-page.md)) |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key ของ Supabase เครื่องนี้ | เว็บใช้เรียก API เพื่อบันทึกข้อมูลและเปิด `/admin` — ห้ามใส่ในตัวแปรที่เบราว์เซอร์อ่านได้ ([docs/software/13](../../software/13-supabase-api-instead-of-pooler.md)) |
   | `ENABLE_DEV_HUB` | `false` (ตั้ง `true` เฉพาะตอน QA/demo) | เปิดหน้ารวมเกม `/dev/games` — อ่านตอน runtime ไม่ต้อง rebuild image ⚠️ ห้ามเปิดบนเครื่องที่ผู้สูงอายุใช้จริงหน้างาน |

   > 💡 **เงื่อนไขข้อกำหนดเรื่องพอร์ตของ CAMT:**
   > - **พอร์ตออกสู่ภายนอก (External Port):** `10980`
   > - **พอร์ตภายในเครื่องโฮสต์ (Internal Host Port):** `109XX` (โดย `XX` อยู่ในช่วง `00` - `99` เช่น `10980`)

   **ห้ามระบุรหัสผ่าน/ชื่อผู้ใช้งานลงในตัวไฟล์ yaml โดยตรง** — ให้กรอกผ่านกล่องนี้หรือไฟล์ `.env` ที่อัปโหลดแยกเท่านั้นเพื่อความปลอดภัย
7. กด **Deploy the stack**
8. ตรวจสอบว่าสถานะของ container ทุกตัวใน Stack เปลี่ยนเป็น `healthy` จากนั้นเปิดทดสอบหน้าเว็บผ่านพอร์ตที่ระบุ

---

## 5. ตรวจสอบว่า volume กันข้อมูลหายจริง

ตัวฐานข้อมูลจะเก็บไฟล์ไว้ใน Volume `postgres_data` เพื่อความปลอดภัยของข้อมูลแม้ถูก redeploy:

```bash
# ดู volume ที่ Portainer/Docker สร้างให้ (ชื่อจะมี prefix ชื่อ stack นำหน้า เช่น media-literacy_postgres_data)
docker volume ls | grep postgres_data

# ลองปิดแล้วเปิด Container ใหม่ (ผ่าน Portainer: Stacks > ageconnect-ml-318 > Stop > Start)
# จากนั้นเช็คว่าข้อมูล session หรือ log เก่ายังอยู่ในฐานข้อมูล
```

ถ้า container ถูกลบ/redeploy แล้วข้อมูลเดิมหายไป แสดงว่า volume ไม่ได้ทำงานตามปกติ — ให้ตรวจสอบการกำหนด volume ในหน้าจัดการ Stack ของ Portainer หรือตรวจสอบสิทธิ์การเขียนไฟล์ของ Docker daemon บนเครื่องโฮสต์

---

## 6. อัปเดตเวอร์ชันใหม่

ปรับเลขเวอร์ชันใน `package.json` (`npm version X.Y.Z --no-git-tag-version`) → commit → รัน local pipeline ด้านล่าง

---

## 7. งานที่ยังไม่ได้ทำ (ต้องกลับมาทำหลังคำขอ CAMT อนุมัติ)

- [x] ยืนยันชื่อ Docker Hub namespace จริง (ใช้ชื่อบัญชี `naplabstudio` ในคู่มือและ `docker/docker-compose.portainer.yml` เรียบร้อยแล้ว)
- [x] **แก้ `package-lock.json` ให้ sync กับ `package.json` แล้ว** — (ดำเนินการเรียบร้อยแล้วโดยการรัน `npm install` บนเครื่อง dev และบันทึกข้อมูลใน lockfile สำเร็จ)
- [ ] ยืนยันพอร์ต/reverse proxy ฝั่ง CAMT ว่าจะ map เข้า container พอร์ต 8080 ยังไง (Portainer เอง หรือมี proxy ชั้นนอกอีกที)
- [ ] ตัดสินใจเรื่อง spec ของ "log การเข้าใช้งานเพื่อวิเคราะห์ผลการเผยแพร่" ให้ชัดเจน (เก็บจากฐานข้อมูลผ่าน API หรือมี endpoint บันทึก log ดิบเพิ่มเติม) แล้วอัปเดตคู่มือนี้ + `AGENT.md` ให้ตรง
- [ ] เมื่อ deploy จริงสำเร็จ กลับมาอัปเดต `AGENT.md` (หัวข้อ Deployment/Domain) และ `docs/changelog.md` ตามธรรมเนียมโปรเจกต์

---

## Deploy จากเครื่องตัวเองเข้า CAMT (local pipeline)

วิธีเดียวที่ใช้ deploy การ push หรือ merge เข้า `main` ไม่ deploy อะไร (`.gitlab-ci.yml` ไม่มี job deploy)

ต้องมี: Docker เปิดอยู่ในเครื่อง, ไฟล์ `.secrets/config/.env.gitlab-pipeline` (Portainer API key) และต่อ Portainer ได้โดยตรง

```bash
npm run deploy:camt                        # ดูว่า CAMT รันอะไรอยู่ และจะ deploy อะไร (ไม่เปลี่ยนอะไร)
npm run deploy:camt -- --apply             # type check -> build -> ส่งขึ้น CAMT -> redeploy -> รอจนเว็บตอบเวอร์ชันใหม่
npm run deploy:camt -- --build-only        # ตรวจและ build ในเครื่องอย่างเดียว
npm run deploy:camt -- --from-registry     # dry run โดยใช้ image ที่ CI build จาก commit นี้
npm run deploy:camt -- --from-registry --apply
```

- ต้อง commit ก่อน สคริปต์ไม่ deploy โค้ดที่ยังไม่ commit
- image ได้ tag ตามเวอร์ชันใน `package.json` และสคริปต์ตั้ง `DOCKERHUB_IMAGE` ของ stack ให้ตรง
- **เวอร์ชันถูกล็อก:** ถ้ามี image เวอร์ชันนั้นจาก commit อื่นอยู่แล้ว สคริปต์จะไม่ทับ ต้องปรับเลขเวอร์ชันก่อน
- สคริปต์ไม่รัน unit test ให้ รัน `npx vitest run` เองก่อน
- ถ้าใช้ VPN proxy แทนการต่อตรง ให้เรียก `node scripts/deploy/camt-direct-deploy.cjs` (ไม่ใส่ `--no-proxy`)

### เครือข่าย: ทำไม CI deploy เข้า CAMT ไม่ได้

ทดสอบ 2026-12-12 จาก runner (CT 119) และจากเครื่องนอก มช.: `dev2.camt.cmu.ac.th` และ `ageconnect.camt.cmu.ac.th` แปลงชื่อได้ IP `202.28.25.35` แต่ **connection timeout** (ถูก firewall ปิดสำหรับนอกเครือข่าย มช.) ส่วน `registry.gitlab.com` ตอบปกติ ผ่าน CMU VPN (`cmu-vpn-proxy`, SOCKS5 `127.0.0.1:1080`) เข้าถึง CAMT ได้ (HTTP 200)

- CI ทำได้แค่ build + สแกน + push image เข้า Registry
- การ deploy ทำจากเครื่องที่เปิด VPN เท่านั้น runner ต่อ VPN เองไม่ได้เพราะ VPN ใช้ SSO ที่ต้องมีคนล็อกอิน
- ขั้นตอน: เปิด `cmu-vpn-proxy` (ตรวจ `ss -tln | grep 1080`) → `git checkout` commit ที่ CI build → `npm run deploy:camt -- --from-registry` (dry run) → เพิ่ม `--apply`
- `--from-registry --apply` ให้ CAMT ดึง image เอง (ไม่ต้องโหลด/อัปโหลด image ~2 GB ผ่าน VPN) ถ้าล้มเหลวจะถอยไปวิธีดาวน์โหลดแล้วอัปโหลดอัตโนมัติ บังคับวิธีเก่าด้วย `--local-pull` — การดึงฝั่งเซิร์ฟเวอร์ยังไม่ผ่านการทดสอบกับ deploy จริง ให้สังเกตผลครั้งแรก
- dry run (ไม่ใส่ `--apply`) ไม่ดึง image ลงเครื่องแล้ว เพื่อไม่ให้เปลืองแบนด์วิดท์ ใส่ `--local-pull` ถ้าต้องการให้ดาวน์โหลดมาตรวจว่า image ตรงกับ commit

### image จาก GitLab CI

ปรับตาม pipeline ของ `web_naplab` (`docs/deployment/ci-image-pipeline.md`): runner ของทีมเป็นคน build คนเป็นคน deploy

| Job | รันเมื่อ | ทำอะไร |
| --- | --- | --- |
| `test:typecheck` | push เข้า `main`, `audit` | `tsc --noEmit` |
| `build:image` | `main` อัตโนมัติ, `audit` กดเอง | build ด้วยสคริปต์ deploy ตัวเดียวกัน (`--build-only --tag`) แล้ว push เข้า Registry |
| `scan:image` | `main` | Trivy สแกน HIGH/CRITICAL (**บล็อก** `deploy:camt` ถ้าเจอ HIGH/CRITICAL ที่มี fix; ช่องโหว่ที่ยังไม่มี fix ถูกข้าม) รายงานเก็บเป็น artifact 30 วัน |

- ใช้ runner ของกลุ่ม `naplab` (tag `selfhosted`) ไม่ต้องตั้ง CI/CD variable เพิ่ม และ **ไม่ต้องใส่ Portainer API key ใน GitLab**
- สร้าง Deploy token สิทธิ์ `read_registry` (Settings → Repository → Deploy tokens) แล้วใส่ใน `.secrets/config/.env.registry` บน Shared Drive เป็น `REGISTRY_USER=` / `REGISTRY_TOKEN=` แบบเดียวกับ `web_naplab` สคริปต์ login เฉพาะตอนดึง image แล้ว logout (ห้ามเก็บ token ใน repo)
- ก่อน deploy: `git checkout` commit ที่ CI build แล้ว สคริปต์ปฏิเสธ image ที่ build จาก commit อื่น
- กฎเวอร์ชันเดิมยังใช้: ถ้า CAMT มี image เวอร์ชันนั้นจาก commit อื่นแล้ว ต้องปรับเลขเวอร์ชันใน `package.json` ก่อน push
- ตั้ง cleanup policy ที่ Settings → Packages and registries (image ชุดละหลายร้อย MB ถึง GB)

### ย้อนกลับ

ชี้ stack กลับไปที่ image เก่าที่ยังอยู่บนเซิร์ฟเวอร์ (tag ไม่ถูกย้าย)

```bash
node scripts/deploy/camt-direct-deploy.cjs rollback --no-proxy                              # ดูรายการ
node scripts/deploy/camt-direct-deploy.cjs rollback --tag <version> --no-proxy --apply
```

image เก่าสะสมบนเซิร์ฟเวอร์ (ราว 2 GB ต่อชุด) ลบตัวที่ไม่ใช้ใน Portainer > Images เป็นครั้งคราว
