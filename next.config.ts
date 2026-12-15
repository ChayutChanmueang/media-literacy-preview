import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

// ป้องกัน Workbox โยน Uncaught (in promise) no-response เมื่อคำขอ RSC prefetch หรือหน้าเว็บถูกยกเลิก/เน็ตสะดุดและยังไม่มีใน cache
const noResponseFallbackPlugin = {
  handlerDidError: async () => Response.error(),
};

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  // ไฟล์เสียงไม่ precache — ไม่งั้นทุกเครื่องใหม่โหลดเสียงของทุกเกมตั้งแต่เปิดแอปครั้งแรก (docs/software/11 ข้อ 10.2)
  // "!noprecache/**/*" เป็นค่า default ของ next-pwa ต้องใส่ซ้ำเพราะกำลัง override
  publicExcludes: ["!noprecache/**/*", "!audio/**/*"],
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    runtimeCaching: [
      // หน้าดึงข้อมูลเจ้าหน้าที่ (docs/software/12) — ห้ามเก็บใน cache ของ Service Worker เด็ดขาด
      {
        urlPattern: /^https?:\/\/[^/]+\/(?:api\/)?admin(?:[/?#]|$)/,
        handler: "NetworkOnly",
      },
      // คำขอ Supabase ผ่าน reverse proxy (/supabase/*) — auth/API ห้ามเข้า cache
      {
        urlPattern: /^https?:\/\/[^/]+\/supabase(?:[/?#]|$)/,
        handler: "NetworkOnly",
      },
      // cacheName เดียวกับกฎ default จึงแทนที่กฎนั้น (32 ไฟล์ / 1 วัน) และอยู่ลำดับแรก
      // ชื่อไฟล์เสียงมีเวอร์ชัน (ห้ามแก้เนื้อหาใต้ชื่อเดิม) จึงเก็บนานได้
      {
        urlPattern: /\/audio\/.*\.(?:mp3|wav|ogg)$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "static-audio-assets",
          expiration: { maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 },
        },
      },
      // แทนที่กฎ default ของ next-pwa สำหรับ RSC/pages เพื่อใส่ handlerDidError กัน no-response
      {
        urlPattern: ({ request, url, sameOrigin }: { request: Request; url: URL; sameOrigin: boolean }) =>
          request.headers.get("RSC") === "1" &&
          request.headers.get("Next-Router-Prefetch") === "1" &&
          sameOrigin &&
          !url.pathname.startsWith("/api/"),
        handler: "NetworkFirst",
        options: {
          cacheName: "pages-rsc-prefetch",
          expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
          plugins: [noResponseFallbackPlugin],
        },
      },
      {
        urlPattern: ({ request, url, sameOrigin }: { request: Request; url: URL; sameOrigin: boolean }) =>
          request.headers.get("RSC") === "1" && sameOrigin && !url.pathname.startsWith("/api/"),
        handler: "NetworkFirst",
        options: {
          cacheName: "pages-rsc",
          expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
          plugins: [noResponseFallbackPlugin],
        },
      },
      {
        urlPattern: ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }) =>
          sameOrigin && !url.pathname.startsWith("/api/"),
        handler: "NetworkFirst",
        options: {
          cacheName: "pages",
          expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
          plugins: [noResponseFallbackPlugin],
        },
      },
    ],
  },
});

const nextConfig: NextConfig = {
  // image production: .next/standalone มีเฉพาะไฟล์ที่ใช้จริง (docker/Dockerfile) — เล็กกว่า copy node_modules ทั้งก้อนมาก
  output: "standalone",
  reactStrictMode: true,
  agentRules: false,
  // อ่าน dev origins จาก env (คั่นด้วย comma) หรือใช้ default สำหรับ WSL/Local Dev IP
  allowedDevOrigins: (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "172.23.64.1,localhost")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  // โดเมนเดียว: เบราว์เซอร์เรียก Supabase ผ่าน /supabase/* (จัดการที่ src/app/supabase/[...path]/route.ts
  // เพื่ออ่าน SUPABASE_INTERNAL_URL / SUPABASE_URL ตอน runtime แทนการฝังตอน build)
  // ส่งต่อเฉพาะ Auth และ REST เท่านั้น — ห้ามเปิด Studio หรือเส้นทางอื่นสู่สาธารณะ
  // เครื่องที่ไม่มี Service Worker (in-app browser บางรุ่น) — Next.js เสิร์ฟ public/ ด้วย max-age=0 เป็นค่าเริ่มต้น
  async headers() {
    return [
      { source: "/audio/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // หน้าดึงข้อมูลเจ้าหน้าที่ (docs/software/12) — ไม่ cache, ไม่ index
      ...["/admin", "/admin/:path*", "/api/admin/:path*"].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      })),
    ];
  },
};

// The PWA is disabled in development; omit its webpack configuration so Turbopack can run.
export default process.env.NODE_ENV === "development" ? nextConfig : withPWA(nextConfig);
