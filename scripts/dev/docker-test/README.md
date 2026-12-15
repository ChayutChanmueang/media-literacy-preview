# docker-test — ชุดทดสอบ end-to-end บน Docker local

สร้าง stack ชั่วคราวแยกจากระบบอื่น (compose project `ml-localtest`): Postgres 15 + PostgREST + Supabase Auth + nginx (`/rest/v1`, `/auth/v1`) + แอปที่ build จาก `docker/Dockerfile` จริง ใช้ `docs/supabase-schema.sql` เป็นฐาน

```bash
scripts/dev/docker-test/run.sh all      # up → smoke → down
scripts/dev/docker-test/run.sh up       # ขึ้น stack ที่ http://127.0.0.1:18080 แล้วเปิดดูเอง
scripts/dev/docker-test/run.sh smoke    # รันชุดตรวจซ้ำได้
scripts/dev/docker-test/run.sh down     # ลบ stack + ข้อมูล
```

ตรวจอะไรบ้าง: `GET /api/action-logs` ปิดเมื่อไม่มี token · `/api/monitor/*` ทั้ง 5 route (401/200) · beacon ของประกาศ iOS 15 (`old-ios.cjs`, จำลอง user agent) · flow วิจัยเต็ม consent → pre 13 ข้อ → บทเรียน → post 17 ข้อ (`flow.cjs`) · ข้อมูล pre/post ที่อ่านกลับผ่าน monitor API

ซ้อมการ deploy แบบ CAMT (image และ compose จริง + reverse proxy) ใช้ `camt/run.sh` ดู [16](../../../docs/software/16-admin-data-tools.md)

ข้อควรรู้
- ต้อง `npm ci` ใน repo ก่อน และมี Chromium ของ Playwright (`npx playwright install chromium`) หรือตั้ง `PW_CHANNEL=chrome`
- ไฟล์ `.env` (กุญแจทดสอบ + monitor token) สร้างอัตโนมัติในโฟลเดอร์นี้ git ไม่เก็บ และสคริปต์ไม่พิมพ์ค่า token
- `flow.cjs` เขียนแถวจริงลงฐานของ stack นี้เท่านั้น (cohort `zz-test-20261209`) ห้ามชี้ `BASE_URL` ไปที่ production โดยไม่ได้รับอนุญาต (ถ้าได้รับอนุญาต ให้ใช้ `PROXY=socks5://127.0.0.1:1080` และแถวจะถูกแท็ก cohort ทดสอบ)
- การจำลอง iOS 15 เป็น user agent บน Chromium ไม่ใช่ WebKit จริง — ยังต้องทดสอบกับ iPhone/LINE in-app browser จริง
- ไม่แตะ container `supabase-*` ที่มีอยู่แล้วบนเครื่อง
