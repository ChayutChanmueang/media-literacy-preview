# Supabase self-hosted บน CAMT Portainer

## เป้าหมาย

นำ Supabase self-hosted ของ Media Literacy ขึ้น Portainer ผ่าน `https://dev2.camt.cmu.ac.th` โดยไม่เปิด database, Auth, REST, หรือ Studio ออก host. แอปยังเป็นทางเข้าสาธารณะเพียงจุดเดียวที่ `https://ageconnect.camt.cmu.ac.th`.

แผนนี้เป็นเช็กลิสต์สำหรับผู้ดำเนินงาน ไม่ได้เปลี่ยน Portainer หรือ deploy ระบบ

## รูปแบบสถาปัตยกรรมที่เลือก

ใช้สอง Portainer stacks

```text
CAMT reverse proxy
        |
        v
ageconnect.camt.cmu.ac.th
        |
        v
App Stack: ageconnect-ml-318
  - media-literacy
  - host port 10980 -> container port 8080
        |
        | Docker network: supabase_default
        v
Supabase Stack
  - api-gw (network aliases: kong, envoy)
  - auth
  - rest
  - meta
  - studio
  - db
```

Supabase Stack เป็นเจ้าของ database, credentials ของ Supabase, network `supabase_default`, และ volumes ของ Postgres. App Stack เป็นเจ้าของ image เว็บ, environment ของเว็บ, healthcheck, และ port 10980.

### ทางเลือกที่ไม่ใช้

รวมแอปกับ Supabase ใน stack เดียวใช้บริการเดียวกันได้ง่ายกว่า แต่ทุกครั้งที่ redeploy เว็บจะเพิ่มโอกาสเปลี่ยน configuration และ lifecycle ของฐานข้อมูลโดยไม่จำเป็น. แบบสอง stack เลี่ยง shared mutable state ระหว่าง app release กับ data plane.

### การตัดสินที่ยังต้องยืนยัน

| หัวข้อ | ค่าเริ่มต้นสำหรับแผน | เงื่อนไขก่อนดำเนินการ |
| --- | --- | --- |
| ข้อมูลเดิม | ยังไม่ cut over | เจ้าของข้อมูลเลือก `คัดลอกข้อมูลเดิม` หรือ `เริ่มฐานใหม่` |
| Image registry | Docker Hub private ผ่าน registry credential | ถ้า Portainer ยังไม่มี Docker Hub credential ให้ตั้งก่อน ไม่เปิด public ถาวร |
| Supabase Stack name | `ageconnect-supabase-318` | ยืนยันกับเจ้าหน้าที่ CAMT ว่าไม่ชนชื่อ |
| Git reference | `main` หลัง merge แผนความปลอดภัย | ไม่ deploy branch feature เป็น production |
| TLS และ reverse proxy | CAMT map domain เข้า host port 10980 | ต้องยืนยัน upstream, Host header, และ timeout กับเจ้าหน้าที่ |

## Dependency graph

```text
ML-SUPA-01  Security gate
     |
     v
ML-SUPA-02  Preflight automation
     |
     v
ML-SUPA-03  Supabase Stack
     |
     v
ML-SUPA-04  App Stack + domain
     |
     v
ML-SUPA-05  Data cutover + rollback proof
```

แต่ละ work unit ต้องจบตรวจของหน่วยนั้นก่อนเริ่มถัดไป

## สถานะที่ตรวจแล้ว

ผลตรวจใน checkout `feat/supabase-selfhost` วันที่ 2026-12-07:

- `docker compose config --quiet` ผ่าน
- Supabase compose มี 6 services และทุก service มี healthcheck
- Supabase compose ไม่ประกาศ published port ทั้ง 6 services
- network alias ของ gateway คือ `kong` และ `envoy`
- `supabase-keygen check --no-probe` ผ่านด้วย 0 error และ 1 warning
- warning เดียวคือ `RESEARCH_ACCESS_CODE` ยังใช้ค่า default `research`
- `.signing/config` ไม่ถูก track และป้องกันด้วย `.gitignore`
- `docs/wiki/deploy-camt/info.md` ไม่มี credential ของ Portainer แล้ว
- focused test `staff-admin-script.test.ts` ยังเริ่ม suite ไม่ได้จาก syntax import error จึงยังไม่เป็นเกตตรวจได้
- Portainer Git auth ผ่านจริง, stack `ageconnect-supabase-318` deploy สำเร็จ
- ยังไม่ได้พิสูจน์ TLS, CAMT reverse proxy, volume persistence, backup restore, หรือ cutover จริง

## ML-SUPA-01. ปิดช่องโหว่การจัดเก็บ credential

Dependencies:

- [ ] ไม่มี

Files:

- `.gitignore`
- `docs/wiki/deploy-camt/info.md`
- `docs/wiki/deploy-camt/docker-portainer-guide.md`
- `docs/wiki/deploy-camt/gitlab-ci-variables.md`
- `docs/changelog.md`

One change:

- [x] ลบ credential และ password จาก working tree ของ repository
- [ ] เก็บ credential ใหม่ใน Portainer หรือ password manager ที่ทีมอนุมัติ
- [x] เพิ่ม `/.signing/` ใน `.gitignore` แทนการพึ่ง `.git/info/exclude`
- [ ] เปลี่ยนรหัสผ่าน Portainer ที่เคย expose และ revoke access token ที่เกี่ยวข้อง
- [x] ตรวจว่าเอกสารระบุชื่อตัวแปรและขั้นตอนเท่านั้น ไม่ระบุค่า secret

Visible result:

- [x] `info.md` เปิดดูได้โดยไม่มี username/password จริง
- [x] clone ใหม่ไม่ได้เห็น `.signing/` เป็น untracked file หลังใส่ไฟล์ env
- [ ] credential เก่าล็อกอินไม่ได้

Verification:

- Unit: `git grep` และตรวจ password table ผ่านโดยไม่พบ credential ในไฟล์ที่ track
- Live: ยังไม่รัน. ต้องล็อกอิน Portainer ด้วย credential ใหม่และยกเลิก session เก่า
- Perf: n/a. งานนี้เป็น security gate
- Review: รอเจ้าของ Portainer ยืนยันการหมุน credential ก่อนเริ่ม ML-SUPA-02

Repository verification วันที่ 2026-12-07:

- `.signing/` มี `git check-ignore` rule จาก `.gitignore`
- Git track `.signing` จำนวน 0 ไฟล์
- `git status` ไม่แสดงไฟล์ภายใต้ `.signing`
- Password table ที่ track อยู่ในเอกสารจำนวน 0 รายการ

## ML-SUPA-02. สร้าง preflight ที่ตรวจได้ซ้ำ

Dependencies:

- [ ] ML-SUPA-01

Files:

- `scripts/supabase-keygen/index.mjs`
- `scripts/supabase-keygen/README.md`
- `docker/supabase-selfhost/docker-compose.yml`
- `src/tests/unit/staff-admin-script.test.ts`
- focused tests ใน `src/tests/unit/`
- `docs/wiki/deploy-camt/supabase-single-entry-setup.md`

One change:

- [ ] ทำให้ `RESEARCH_ACCESS_CODE` และ `STAFF_MODE_PIN` ที่เป็น default ทำให้ check ล้มเหลว
- [ ] เพิ่มคำสั่ง preflight ที่ตรวจ compose config, network name, alias, volumes, healthcheck, และ zero published ports
- [ ] แก้ import test ของ `staff-admin-script.test.ts` ให้ Vitest รัน suite ได้ก่อนใช้เป็นเกต deploy
- [ ] พิมพ์ค่า env แบบ mask เท่านั้น

Visible result:

- [ ] preflight exit 0 สำหรับ env ที่ครบ
- [ ] preflight exit 1 สำหรับ placeholder, secret default, published Supabase port, หรือ network name ผิด

Verification:

- Unit: รัน focused tests สำหรับ `supabase-keygen` และ `staff-admin`
- Unit: รัน `npx tsc --noEmit`
- Live: รัน preflight กับไฟล์ `.env.camt-supa-stack` จริงโดยไม่พิมพ์ค่า
- Perf: preflight ต้องจบภายใน 10 วินาทีบนเครื่องพัฒนา
- Review: owner ตรวจรายการ env ที่ preflight บังคับและรายการที่ตั้งใจไม่ตรวจ

## ML-SUPA-03. Deploy Supabase Stack ใน Portainer

Dependencies:

- [ ] ML-SUPA-02
- [ ] ML-SUPA-01
- [ ] CAMT อนุมัติ Git repository access และพื้นที่เก็บ volumes
- [ ] ยืนยันว่าจะใช้ fresh database หรือ restore ข้อมูลเดิม

Files:

- `docker/supabase-selfhost/docker-compose.yml`
- `docker/supabase-selfhost/Dockerfile`
- `docker/supabase-selfhost/volumes/`
- `docs/wiki/deploy-camt/supabase-single-entry-setup.md`
- ไม่มีการแก้ runtime code ใน unit นี้

One change:

- [x] สร้าง Supabase Stack จาก Repository mode
- [x] ใช้ compose path `docker/supabase-selfhost/docker-compose.yml`
- [ ] ใช้ reference `main` หลัง merge ML-SUPA-01 และ ML-SUPA-02
- [x] ใช้ reference `refs/heads/feat/supabase-selfhost` ช่วงทดสอบหลังผู้ใช้ยืนยัน
- [x] อัปโหลด `.env.camt-supa-stack` ใน Portainer
- [ ] deploy `db` ก่อน และรอ `ageconnect-ml-db` healthy ก่อน service อื่น
- [x] deploy ทุก service แล้วรอจน `db` และ service อื่น healthy

Visible result:

- [x] `db`, `auth`, `rest`, `api-gw`, `meta`, `studio` เป็น healthy
- [x] Docker API ไม่พบ published port จาก Supabase services
- [x] `http://kong:8000/auth/v1/health` ตอบ `200 OK` จากภายใน network
- [x] Supabase services ไม่มี host port ให้ public host เรียก Gateway ตรง
- [ ] anon signup ตอบ 422 `signup_disabled`
- [ ] anon read และ anon write ของตาราง public ถูก RLS ปฏิเสธ

Verification:

- Unit: compose preflight และ local full-stack ผ่าน 6/6 healthy, gateway `200 OK`
- Live: Auth health และ REST `quiz_questions` ผ่าน `200 OK` บน Portainer
- Live: ยังไม่ได้รัน denied write และ signup-disabled บน Portainer
- Live: export `pg_dump`, ตรวจ `pg_restore --list`, restore ลง scratch volume, และเทียบ row counts ก่อนลบ scratch volume
- Perf: health endpoint 20 ครั้งต้องไม่มี 5xx และ p95 ไม่เกิน `max(2 วินาที, 2 เท่าของ baseline เดิม)`
- Review: database owner อนุมัติ backup, restore, RLS, และแผนเก็บ retention ก่อน app ชี้มา stack นี้

ผลตรวจ Portainer วันที่ 2026-12-07:

- Stack name: `ageconnect-supabase-318`
- Stack ID: `114`
- Git reference: `refs/heads/feat/supabase-selfhost`
- DB image: `naplabstudio/media-literacy-supabase-db:0.1.0`
- Envoy image: `naplabstudio/media-literacy-supabase-envoy:0.1.0`
- service จำนวน 6 ตัว healthy
- Supabase published ports จำนวน 0
- REST และ Auth health ผ่าน gateway ด้วย `200 OK`
- database มี `sessions`, `action_logs`, `quiz_questions` และ schema `auth`, `public`, `storage`, `graphql_public`
- ยังไม่พิสูจน์ backup, restore, RLS, signup-disabled, performance, TLS หรือ domain cutover

Accepted execution deviation:

- ผู้ใช้ยืนยันให้ deploy stack ก่อน ML-SUPA-01 และ ML-SUPA-02 ปิดเพื่อพิสูจน์ Portainer runtime
- Stack ทดสอบใช้ feature branch แทน `main`
- App Stack ยังไม่ถูกเปลี่ยนหรือเชื่อมไป Supabase ใหม่

## ML-SUPA-04. เชื่อม App Stack และโดเมน

Dependencies:

- [ ] ML-SUPA-03
- [ ] ML-SUPA-02
- [ ] image tag ที่ immutable และ registry credential ใน Portainer

Files:

- `docker/docker-compose.portainer.yml`
- `.gitlab-ci.yml`
- `docs/wiki/deploy-camt/gitlab-ci-variables.md`
- `docs/wiki/deploy-camt/docker-portainer-guide.md`
- `.env.camt-supa-salf` เก็บนอก Git

One change:

- [ ] build image จาก commit ที่รวม Next.js rewrites แล้ว
- [ ] deploy tag แบบ `<commit-sha>` ไม่ใช้ `latest` สำหรับ cutover
- [ ] อัปเดต App Stack ด้วย `.env.camt-supa-salf`
- [ ] ตั้ง `SUPABASE_INTERNAL_URL` และ `SUPABASE_URL` เป็น `http://kong:8000`
- [ ] ตั้ง `NEXT_PUBLIC_SUPABASE_URL` เป็น `https://ageconnect.camt.cmu.ac.th/supabase`
- [ ] ให้ CAMT reverse proxy ส่งโดเมนเข้า host port 10980

Visible result:

- [ ] `https://ageconnect.camt.cmu.ac.th/api/health` ตอบ 200 พร้อม image build metadata
- [ ] `/` และ `/?code=<research-code>` เปิดได้
- [ ] `/supabase/auth/v1/health` ตอบผ่านโดเมนเดียว
- [ ] `/supabase/rest/v1/...` ทำงานโดยใช้ anon key
- [ ] `/supabase/project/default` ตอบ 404
- [ ] `/admin/login` เปิดเมื่อตั้งค่า admin ครบและไม่ expose service role ไป client

Verification:

- Unit: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`
- Unit: Docker image build ผ่านจาก repository root
- Live: POST session, POST action log, login admin, และ export endpoint ด้วยบัญชี staff
- Live: ทดสอบ PWA จาก mobile viewport และ LINE in-app browser target ที่ทีมใช้จริง
- Perf: เก็บ p50, p95, 5xx rate ของ `/api/health`, หน้า landing, session POST, และ action-log POST. Fail เมื่อ p95 เกิน `max(2 วินาที, 2 เท่าของ baseline เดิม)` หรือมี 5xx ใน 50 requests
- Review: เจ้าของแอปอนุมัติ smoke test ก่อนเปิด domain ให้ผู้ใช้

## ML-SUPA-05. Cut over ข้อมูลและพิสูจน์ rollback

Dependencies:

- [ ] ML-SUPA-04
- [ ] เจ้าของข้อมูลเลือก `คัดลอกข้อมูลเดิม` หรือ `เริ่มฐานใหม่`
- [ ] backup ของ source database ที่ restore ได้

Files:

- `scripts/` สำหรับ migration และ export
- `docs/supabase-schema.sql`
- `docs/wiki/deploy-camt/supabase-single-entry-setup.md`
- `docs/agile/reports/` สำหรับหลักฐาน cutover
- `docs/changelog.md`

One change:

- [ ] ถ้าคัดลอกข้อมูลเดิม ให้ทำ source freeze สั้น ๆ, dump, restore, และ validate counts/checksums
- [ ] ถ้าเริ่มฐานใหม่ ให้บันทึกวันที่ตัดข้อมูลและเก็บ source เดิมแบบ read-only ตาม retention
- [ ] สร้าง staff user หลัง signup ถูกปิด
- [ ] เปลี่ยน App Stack จาก source เดิมเป็น Supabase self-hosted ด้วย image tag ที่คงที่
- [ ] เก็บ stack file และ env ชุดเดิมสำหรับ rollback

Visible result:

- [ ] row counts และ checksum ของตารางสำคัญตรงตามเกณฑ์ cutover
- [ ] ผู้ใช้ใหม่สร้าง session และ action log ได้ใน database ใหม่
- [ ] staff export อ่านข้อมูลใหม่ได้
- [ ] rollback ไป source เดิมทำได้จาก tag และ env ชุดเดิมโดยไม่แก้ image

Verification:

- Unit: migration test บน scratch database
- Live: cutover smoke 10 sessions ตาม cohort แยกกับข้อมูลจริง
- Live: restart database container และยืนยันข้อมูลคงอยู่
- Live: redeploy App Stack และยืนยัน Supabase volume ไม่ถูกลบ
- Perf: session และ action-log write ไม่มี 5xx; p95 ไม่เกินเกณฑ์ ML-SUPA-04
- Review: product owner อนุมัติ source-of-truth ใหม่และแผน rollback ก่อนลบหรือ archive source เดิม

## Rollback rules

หยุด cutover และกลับไป env ชุดเดิมทันทีเมื่อ:

- Supabase service ใด ๆ healthcheck ไม่ผ่านเกิน 10 นาที
- auth หรือ REST มี 5xx ต่อเนื่อง
- RLS ปฏิเสธ request น้อยกว่าที่คาดและข้อมูล public ถูกเปิด
- source และ target row counts ไม่ตรงหลัง freeze
- smoke test เขียน session หรือ action log ไม่สำเร็จ
- TLS หรือ reverse proxy ส่ง request ไป destination ผิด

Rollback ต้องทำดังนี้:

1. เปลี่ยน App Stack กลับ image tag และ env ชุดเดิม
2. ตรวจ `GET /api/health`, landing page, และ action-log write
3. หยุด cutover และเก็บ logs พร้อม database dump ไว้ตรวจ
4. ไม่ลบ Supabase volumes ระหว่าง rollback

## จุดที่ยังไม่พิสูจน์

- access จริงไปยัง Portainer API และสิทธิ์แก้ stacks
- CAMT reverse proxy ไป host port 10980
- Docker registry authentication ใน Portainer
- backup และ restore ของฐานข้อมูลจริง
- migration plan จาก Supabase source เดิม
- TLS certificate และ public routing
- volume persistence หลัง restart/redeploy
- runtime smoke test ผ่าน Next.js rewrite ไป `http://kong:8000`
- mobile/LINE flow กับโดเมน CAMT

