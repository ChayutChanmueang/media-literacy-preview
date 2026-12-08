# scripts

เครื่องมือของผู้พัฒนาและผู้ดูแลระบบ **รันจาก root ของโปรเจค** (ยกเว้น `dev/` ที่ย้ายไป root เอง) เพราะหลายตัวอ่าน `.env` และเขียนผลลัพธ์ลง `docs/` ตาม path จากโฟลเดอร์ที่รัน

| ที่อยู่ | หน้าที่ | ไฟล์ |
| :--- | :--- | :--- |
| [`dev/`](./dev/) | เมนูตั้งค่าและรันบนเครื่อง dev, deploy ขึ้น Vercel และ Docker | `_run.ps1`, `_deploy.ps1`, `_deploy.sh` |
| [`db/`](./db/) | สร้าง, migrate, backfill และทดสอบการเชื่อมต่อฐานข้อมูล (`DATABASE_URL`) | `db-init`, `migrate-*`, `backfill-*`, `test-db` |
| [`export/`](./export/) | ส่งออกข้อมูลดิบและข้อมูลวิจัยเป็น CSV/JSON | `export-action-logs`, `export-self-assessment` |
| [`analytics/`](./analytics/) | สรุปสถิติและสร้างกราฟสำหรับรายงานใน `docs/analytics/` | `run-analytics` + `.sql`, `export_*`, `compute_*`, `generate_*` |
| [`content/`](./content/) | สร้างไฟล์ประกอบของแอปและเอกสาร | `build-thai-no-break-words`, `extract_and_render_mermaid` |
| [`supabase-keygen/`](./supabase-keygen/README.md) | สร้างและตรวจคีย์ของ Supabase self-hosted | `index.mjs` |
| [`staff-admin.mjs`](./staff-admin.mjs) | CLI จัดการผู้ใช้และฐานข้อมูลใน production | อยู่ที่นี่เพราะ `docker/Dockerfile` และคู่มือ Portainer ใช้ path `scripts/staff-admin.mjs` |

สคริปต์ใน `docs/analytics/scripts/` เป็นอีกชุดหนึ่ง ใช้กับ `docs/analytics/run_analytics.ps1` ถึงบางไฟล์จะชื่อซ้ำกันแต่เนื้อหาต่างกัน
