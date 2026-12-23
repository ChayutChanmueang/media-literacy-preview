# Media Literacy — Next.js Multi-stage Dockerfile
# Optimized for Next.js App Router (TypeScript) production builds.

FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --legacy-peer-deps

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
# API route modules validate DATABASE_URL while Next.js collects route metadata.
# This build-only placeholder creates no connection and is not copied to runner.
ARG BUILD_DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV DATABASE_URL=${BUILD_DATABASE_URL}
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
# base image อาจตามหลังตัวแก้ช่องโหว่ของ Alpine: ต้องได้ busybox >= 1.38.0-r12 (CVE-2026-124747, HIGH) ไม่งั้น scan:image ไม่ผ่าน
RUN apk upgrade --no-cache && apk info -e 'busybox>=1.38.0-r12'
ENV NODE_ENV=production
ENV PORT=8080
ENV NEXT_TELEMETRY_DISABLED=1
ARG BUILD_SHA=unknown
ARG BUILT_AT=unknown
ENV BUILD_SHA=${BUILD_SHA}
ENV BUILT_AT=${BUILT_AT}

# next.config.ts ตั้ง output: "standalone" — .next/standalone มี server.js + node_modules เฉพาะที่ใช้จริง
# (เดิม copy node_modules + .next ทั้งก้อน ~1.8 GB เหลือไม่กี่ร้อย MB)
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/scripts/staff-admin.mjs ./scripts/staff-admin.mjs
COPY --from=build /app/docs/supabase-schema.sql ./docs/supabase-schema.sql

# ตัด npm ออกจาก image ที่รันจริง: runtime ใช้แค่ `node server.js` และ npm ที่ติดมากับ base image
# มี tar 7.5.x ที่ Trivy รายงาน HIGH (CVE ชุด node-tar) — ไม่มีโค้ดของเราเรียกใช้ npm/npx ตอนรัน
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# Docker ตั้ง HOSTNAME เป็น container id ซึ่งทำให้ server.js ผูกผิดที่ — ต้องกำหนดเอง
# ใช้ :: (dual-stack) ไม่ใช่ 0.0.0.0 เพราะ healthcheck เรียก localhost ซึ่ง wget ของ alpine ลอง IPv6 ก่อน
ENV HOSTNAME=::

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s CMD wget --no-verbose --tries=1 --spider http://localhost:8080/ || exit 1

CMD ["node", "server.js"]
