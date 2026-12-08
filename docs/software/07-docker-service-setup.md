# รู้ทันสื่อ Interactive — โครงสร้างการ Setup Service ด้วย Docker

**Version:** 1.0 | **Last Updated:** 2026-10-20 | **Status:** Active | **Owner:** NAPLAB Dev Team

> เอกสารนี้อธิบายไฟล์ในโฟลเดอร์ `docker/` ว่าแต่ละไฟล์ทำหน้าที่อะไร สร้าง image อย่างไร และ service ถูกตั้งค่า/รันในแต่ละสภาพแวดล้อมอย่างไร ภาพรวมสถาปัตยกรรมดู [02 — System Architecture](./02-architecture.md) ส่วนขั้นตอนใช้ Portainer บนเครื่องแม่ข่าย CAMT ดู [docker-portainer-guide](../wiki/deploy-camt/docker-portainer-guide.md)

---

## 1. ภาพรวม

แอปเป็น Next.js 16 (App Router) ตัวเดียว ทำทั้งหน้าเว็บและ API ใน container เดียว (`web`) ไม่มี container ฐานข้อมูลหรือ reverse proxy ของตัวเอง — ฐานข้อมูลเป็น Postgres บน Supabase ที่เชื่อมผ่าน `DATABASE_URL`

```mermaid
flowchart LR
    U[Browser] -->|HTTP| W["web container<br/>node:24-alpine<br/>next start :8080"]
    W -->|"pg Pool / DATABASE_URL"| DB[(Supabase Postgres)]
```

## 2. ไฟล์ในโฟลเดอร์ `docker/`

| ไฟล์ | หน้าที่ | ใช้กับ |
|------|--------|--------|
| `Dockerfile` | Image production (multi-stage) | compose หลัก, `scripts/dev/_deploy.ps1` (build & push Docker Hub) |
| `DockerDev` | Image สำหรับทดสอบ — เหมือน production แต่เปิด Dev Game Hub ตั้งแต่ตอน build | `docker-compose.dev.yml` |
| `docker-compose.yml` | รัน service `web` บนเครื่อง dev/ทดสอบ (build จากซอร์ส) | `scripts/dev/_deploy.ps1` เมนู up/down |
| `docker-compose.dev.yml` | รัน service `web` จาก `DockerDev` | ทดสอบฟีเจอร์ dev |
| `docker-compose.portainer.yml` | Stack สำหรับ Portainer — ดึง image สำเร็จรูปจาก Docker Hub ไม่ build | เครื่องแม่ข่าย CAMT |
| `Dockerfile.dockerignore`, `DockerDev.dockerignore` | รายการที่ไม่ส่งเข้า build context (`node_modules`, `.git`, `.env*`, `docs`, `.claude` ฯลฯ) | BuildKit เลือกไฟล์ `<ชื่อ Dockerfile>.dockerignore` ให้อัตโนมัติ |
| `nginx.conf` | ⚠️ ตกค้างจากยุค SPA (Vite) — **ไม่มี Dockerfile/compose ใดอ้างถึง** และอ้าง volume ที่ไม่มีอยู่แล้ว ไม่ต้องใช้ | — |

## 3. โครงสร้าง Image (multi-stage)

ทั้ง `Dockerfile` และ `DockerDev` ใช้ 3 stage บน `node:24-alpine`:

```mermaid
flowchart LR
    A["dependencies<br/>npm install --legacy-peer-deps"] --> B["build<br/>COPY . + npm run build"] --> C["runner<br/>คัดลอกเฉพาะที่ใช้รัน"]
```

| Stage | สิ่งที่ทำ | หมายเหตุ |
|-------|----------|----------|
| `dependencies` | คัดลอก `package*.json` แล้วติดตั้งไลบรารี | แยก stage เพื่อใช้ layer cache เมื่อ dependencies ไม่เปลี่ยน |
| `build` | คัดลอกซอร์ส ตั้ง `NODE_ENV=production` แล้ว `npm run build` (`next build --webpack`) | ใช้ `BUILD_DATABASE_URL` (ค่า placeholder) เป็น `DATABASE_URL` ชั่วคราว เพราะโมดูล API ตรวจค่านี้ตอน Next.js เก็บ metadata ของ route — ไม่เชื่อมต่อจริงและไม่ถูกคัดลอกไป runner |
| `runner` | คัดลอก `package.json`, `package-lock.json`, `public`, `.next`, `node_modules` จาก `build` แล้วรัน `npm run start` (`next start`) | ฟัง `PORT=8080`, `EXPOSE 8080`, มี `HEALTHCHECK` ทุก 30 วิ ด้วย `wget --spider http://localhost:8080/` |

### ความต่างระหว่าง `Dockerfile` และ `DockerDev`

| หัวข้อ | `Dockerfile` | `DockerDev` |
|--------|-------------|-------------|
| `ENABLE_DEV_HUB` / `NEXT_PUBLIC_ENABLE_DEV_HUB` | ไม่ตั้ง (ปิด) | `true` ทั้งตอน build และ runtime |
| `HOSTNAME` | ไม่ตั้ง | `0.0.0.0` |
| คำสั่งรัน | `next start` | `next start` (ไม่ใช้ `next dev`) |

เหตุผลที่ `DockerDev` ไม่ใช้ `next dev`: Next.js 16 บล็อก Host ที่ไม่ใช่ localhost ทำให้เข้าผ่าน IP/โดเมนของเครื่องแม่ข่ายไม่ได้ จึงใช้ production build ที่เปิด Dev Hub แทน เพราะตัวแปร `NEXT_PUBLIC_*` ถูกฝังตอน compile ต้องตั้งตอน build

## 4. Compose Services

ทุกไฟล์มี service เดียว ต่างกันที่ที่มาของ image และพอร์ต

| หัวข้อ | `docker-compose.yml` | `docker-compose.dev.yml` | `docker-compose.portainer.yml` |
|--------|----------------------|--------------------------|--------------------------------|
| ชื่อ service / container | `web` / `media-literacy-web` | `web` / `media-literacy-web-dev` | `media-literacy` / `ageconnect-ml-318` |
| ที่มา image | build `docker/Dockerfile` (context = root repo) | build `docker/DockerDev` | `${DOCKERHUB_IMAGE:-naplabstudio/media-literacy:latest}` |
| พอร์ต (host:container) | `8080:8080` | `8080:8080` | `10980:8080` |
| `APP_MODE` | `${APP_MODE:-normal}` | — (ใช้ค่าเริ่มต้นของแอป) | `${APP_MODE:-normal}` |
| `ENABLE_DEV_HUB` | `${…:-false}` | `${…:-true}` | `${…:-false}` |
| Supabase public keys | ส่งผ่าน env | ส่งผ่าน env | ไม่ส่ง |
| Healthcheck | ใช้ของ image | ใช้ของ image | กำหนดเองใน compose (`wget -qO-`, 30s/3s/retry 3) |
| `restart` | `unless-stopped` | `unless-stopped` | `unless-stopped` |

หมายเหตุ: บล็อก `db` (postgres:15-alpine + `docs/supabase-schema.sql` เป็น init script) ถูก comment ไว้ในไฟล์ compose หลักและ Portainer — เปิดใช้เฉพาะเมื่อต้องการฐานข้อมูลในเครื่องแทน Supabase

## 5. ตัวแปรสภาพแวดล้อม

ตัวอย่างทั้งหมดอยู่ใน `.env.example` (คัดลอกเป็น `.env`/`.env.local` — **ห้าม commit ค่าจริง**) compose อ่านค่าจากไฟล์ `.env` ที่ root หรือ env ของ shell/Portainer

| ตัวแปร | ใช้ที่ | ความหมาย |
|--------|--------|----------|
| `DATABASE_URL` | runtime (server) | Connection string ของ Postgres/Supabase (ใช้ pooler พอร์ต 6543) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | build/runtime | ค่า public ของ Supabase |
| `APP_MODE` | runtime | `normal` (เลือกโหมดเนื้อเรื่อง/อิสระ ไม่มี pre/post-test) หรือ `research` (มี pre/post-test) — เปลี่ยนแล้ว restart ไม่ต้อง rebuild |
| `ENABLE_DEV_HUB` | runtime | เปิดหน้า `/dev/games` (อ่านฝั่ง server จึงไม่ต้อง rebuild) |
| `NEXT_PUBLIC_ENABLE_DEV_HUB` | build (+ runtime เป็นชื่อเดิม) | ชื่อเดิมของตัวเลือกเดียวกัน ยังรองรับเพื่อ compat กับ Portainer ที่ตั้งไว้แล้ว |
| `DOCKERHUB_IMAGE`, `HOST_PORT` | Portainer | ชื่อ image และพอร์ตภายนอก |
| `BUILD_DATABASE_URL` | build-arg | placeholder สำหรับขั้น build เท่านั้น |

> `docker-compose.yml` ส่งค่า `DATABASE_URL` ต่อให้ container ดังนั้นต้องตั้งก่อนรัน ไม่เช่นนั้นจะเป็นค่าว่าง

## 6. วิธีใช้งาน

รันคำสั่งจาก root ของ repo (compose ใช้ `context: ..`)

```powershell
# production-like บนเครื่องตัวเอง (พอร์ต 8080)
docker compose -f docker/docker-compose.yml up -d --build
docker compose -f docker/docker-compose.yml logs -f
docker compose -f docker/docker-compose.yml down

# ทดสอบพร้อม Dev Game Hub
docker compose -f docker/docker-compose.dev.yml up -d --build

# build image ตรง ๆ
docker build -f docker/Dockerfile -t media-literacy:latest .
```

สคริปต์ `scripts/dev/_deploy.ps1` มีเมนูครอบคำสั่งข้างต้น รวมถึงข้อ 9 "Build & Push Docker Image to Docker Hub" (login → `docker build -f docker/Dockerfile` → push)

## 7. Flow การ Deploy ขึ้นเครื่องแม่ข่าย (CAMT)

```mermaid
flowchart LR
    Dev[Developer] -->|"scripts/dev/_deploy.ps1 ข้อ 9<br/>build + push"| Hub[(Docker Hub<br/>naplabstudio/media-literacy)]
    Hub -->|pull| P["Portainer Stack<br/>docker-compose.portainer.yml"]
    P --> C["container ageconnect-ml-318<br/>host :10980 → :8080"]
    C --> DB[(Supabase)]
```

1. build และ push image ไป Docker Hub
2. ใน Portainer สร้าง/อัปเดต Stack จาก `docker-compose.portainer.yml` แล้วตั้ง env (`DATABASE_URL`, `APP_MODE` ฯลฯ) ที่ **Stacks → Environment variables** — ห้ามใส่ secret ลงไฟล์
3. กด Pull and redeploy — ตัวแปรฝั่ง runtime (`APP_MODE`, `ENABLE_DEV_HUB`) เปลี่ยนได้โดย restart ไม่ต้อง rebuild image

## 8. ข้อควรระวัง

- **ตัวแปร `NEXT_PUBLIC_*` ที่ถูกฝังตอน build** เปลี่ยนที่ runtime ไม่ได้ผลกับโค้ดฝั่ง client ถ้าต้องการให้ client เห็นต้อง rebuild (ยกเว้น Dev Hub ที่ฝั่ง server อ่านตอน runtime)
- `Dockerfile` ติดตั้งด้วย `npm install --legacy-peer-deps` (ไม่ใช่ `npm ci`) ผล build จึงอาจต่างเล็กน้อยตามเวอร์ชัน dependency ที่ resolve ได้
- `runner` คัดลอก `node_modules` ทั้งก้อน (รวม devDependencies) ทำให้ image ใหญ่กว่าที่ควร — ปรับเป็น Next.js `output: "standalone"` ได้ในอนาคต
- `docker-compose.yml` ไม่มี `NEXT_PUBLIC_*` เป็น build-arg ค่าเหล่านี้จึงไม่ถูกฝังตอน build ผ่าน compose
- `Dockerfile.dockerignore` ตัด `docs` ออกจาก context จึงใช้ `docs/supabase-schema.sql` เป็น init script ของ container `db` ภายใน image ไม่ได้ (ใช้ได้เฉพาะ bind mount ตามที่ comment ไว้ใน compose)
- `docker-compose.dev.yml` และ `docker-compose.yml` ใช้ `container_name` และพอร์ต `8080` ซ้ำกัน — รันพร้อมกันไม่ได้
