# CAMT runner — ให้ CI deploy เข้า CAMT (Portainer) ได้เอง

runner ติดต่อ gitlab.com เป็นขาออก จึงไม่ต้องเปิดพอร์ตเข้า CAMT และไม่ต้องใช้ VPN
build + scan ยังรันบน runner `selfhosted` (CT 119) เหมือนเดิม runner นี้รันเฉพาะ job `deploy:camt`

## ตรวจก่อนเริ่ม (ผ่านแล้ว 2026-12-13 ด้วย container ชั่วคราวใน Portainer)
- `https://registry.gitlab.com/v2/` -> 401 (ถึง registry)
- `https://gitlab.com/` -> 301 (ถึง GitLab)
- ยังไม่ได้ตรวจ: (1) `dl-cdn.alpinelinux.org` ออกได้ไหม (ต้องใช้ตอน build image), (2) `PORTAINER_URL` เรียกจาก container ได้ไหม (`/api/system/status`), (3) health URL ของเว็บเรียกจากในเครื่องได้ไหม

## ขั้นตอน (ทำครั้งเดียว)
1. **Build image** ใน Portainer: Images -> Build a new image -> Web editor วางเนื้อ `Dockerfile` ตั้งชื่อ `naplab-camt-runner:1`
2. **สร้าง runner ใน GitLab:** โปรเจค media-literacy -> Settings -> CI/CD -> Runners -> New project runner
   tag `camt` · ติ๊ก **Protected** · **ไม่ติ๊ก** Run untagged jobs -> ได้ token ขึ้นต้น `glrt-` (แสดงครั้งเดียว ห้ามส่งในแชทหรือเก็บใน git)
3. **สร้าง stack** `ageconnect-ml-runner-318` จาก `compose.yaml` (Stacks -> Add stack -> Web editor)
4. **ลงทะเบียน:** Portainer -> Containers -> `ageconnect-ml-runner-318` -> Console (command `/bin/bash`) แล้วรัน
   `gitlab-runner register --non-interactive --url https://gitlab.com --token <glrt-...> --executor shell --name camt-runner`
   จากนั้นรีสตาร์ท container ให้โหลด config
5. **ตัวแปร CI** (Settings -> CI/CD -> Variables): `CAMT_PIPELINE_ENV` ชนิด **File**, Protected, เนื้อไฟล์
   ```
   PORTAINER_URL=https://dev2.camt.cmu.ac.th   # ต้องมี extra_hosts ใน compose.yaml (ดูด้านบน) ไม่งั้น timeout จากข้างใน
   PORTAINER_API_KEY=<API key ของผู้ใช้ Portainer เฉพาะสำหรับ CI>
   PORTAINER_STACK_ID=<id ของ stack ageconnect-ml-318>
   ```
6. รัน pipeline บน `main` แล้วกด `deploy:camt` ด้วยมือหนึ่งรอบเพื่อทดสอบ (ถ้า merge นั้นแก้ไฟล์ที่เข้า image job จะรันเองอยู่แล้ว ดูหัวข้อ rules ใน `.gitlab-ci.yml`) ตรวจ `/api/health` และหน้าหลัก และจดแท็กเดิมไว้สำหรับ rollback

## ความปลอดภัย
- ไม่เมาท์ `docker.sock` และไม่ใช้ privileged: job รันใน container ของ runner เอง (shell executor) ถ้าถูกเจาะ ได้แค่ Portainer API key ที่ตั้งสิทธิ์ไว้
- สร้างผู้ใช้ Portainer เฉพาะสำหรับ CI (ไม่ใช้บัญชีแอดมิน) การจำกัดสิทธิ์ถึงระดับ stack ขึ้นกับ edition ของ Portainer — ยังไม่ได้ตรวจ
- สคริปต์แก้เฉพาะ stack ตาม `PORTAINER_STACK_ID` (เช็กชื่อ stack) และเปลี่ยนแค่ตัวแปร `DOCKERHUB_IMAGE`, `prune: false` — DB อยู่คนละ stack จึงไม่ถูกแตะ
- CAMT ดึง image เองด้วย job token (`CI_REGISTRY_USER` / `CI_REGISTRY_PASSWORD`) ซึ่งหมดอายุเมื่อ job จบ ไม่ต้องเก็บ deploy token ใน Portainer
- runner เป็น Protected + tag `camt`: รันได้เฉพาะ branch ที่ protected (`main`)

## ที่ยังไม่ได้ทดสอบ
ทั้งชุดนี้ยังไม่เคยรันจริง จุดเสี่ยง: สคริปต์ `camt-direct-deploy.cjs` ถูกเขียนสำหรับรันบนเครื่องคน (อาจเรียก `docker` ในบางโหมด ซึ่ง image นี้ไม่มี) · health check ท้ายสคริปต์เรียก URL สาธารณะจากในเครือข่าย CAMT (อาจติด hairpin NAT) · ถ้าดึง image ผ่าน Portainer ไม่ได้ สคริปต์จะ fallback ไป `--local-pull` ซึ่งจะล้ม (ตั้งใจ ไม่ให้ runner มี docker)

## ทดสอบหลังอัปเดต stack (ต้องทำก่อนกด deploy:camt)

Console ของ container `ageconnect-ml-runner-318` (/bin/bash):

```
curl -sS -m 10 -o /dev/null -w "%{http_code} ssl=%{ssl_verify_result}\n" https://dev2.camt.cmu.ac.th/api/system/status
```

ต้องได้ `200 ssl=0` (ทดสอบแล้วว่าผ่านจาก container บน network `bridge` ด้วย `--resolve ...:172.17.0.1`; ยังไม่ได้ทดสอบบน `runner-net` จึงต้องรันซ้ำบนนี้)
