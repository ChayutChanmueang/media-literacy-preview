# Runner ของ CAMT: รัน job deploy:camt ด้วย shell executor (ไม่ต้องเมาท์ docker.sock)
# build ใน Portainer: Images -> Build a new image -> Web editor -> ตั้งชื่อ naplab-camt-runner:1
# ต้องการ: node (รัน camt-direct-deploy.cjs), curl (เรียก Portainer API), git (อ่าน commit), bash (shell ของ job)
FROM gitlab/gitlab-runner:alpine
RUN apk add --no-cache nodejs curl git bash
