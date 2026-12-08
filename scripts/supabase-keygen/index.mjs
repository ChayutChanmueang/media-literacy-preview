#!/usr/bin/env node
// เครื่องมือสร้างค่าลับสำหรับ Supabase self-hosted และตรวจไฟล์ .env.camt-supa-salf
// ไม่มี dependency ภายนอก (ใช้ node:crypto กับ fetch ของ Node)
//
//   node scripts/supabase-keygen/index.mjs generate [--dry-run] [--force]
//   node scripts/supabase-keygen/index.mjs check [--no-probe] [--local]
//
// รายละเอียด: scripts/supabase-keygen/README.md

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, "..", "..");
const configDir = resolve(projectRoot, ".secrets", "config");

const DEFAULT_APP_FILE = resolve(configDir, ".env.camt-supa-salf");
const DEFAULT_STACK_FILE = resolve(configDir, ".env.camt-supa-stack");

const PLACEHOLDER = /<[^>]*>|your[-_]|change[-_]?me|example|placeholder|todo/i;

// ---------------------------------------------------------------- env file --

function readText(path) {
  return readFileSync(path, "utf8");
}

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

function setValue(text, key, value) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) return text.replace(re, () => `${key}=${value}`);
  const sep = text.endsWith("\n") || text === "" ? "" : eol;
  return `${text}${sep}${key}=${value}${eol}`;
}

function isReal(value) {
  return typeof value === "string" && value.trim() !== "" && !PLACEHOLDER.test(value);
}

function mask(value) {
  if (!value) return "(ว่าง)";
  if (value.length <= 10) return "*".repeat(value.length);
  return `${value.slice(0, 6)}…${value.slice(-3)} (${value.length} ตัวอักษร)`;
}

// --------------------------------------------------------------------- jwt --

const b64url = (input) => Buffer.from(input).toString("base64url");

function signJwt(payload, secret) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

function decodeJwt(token) {
  const parts = String(token).split(".");
  if (parts.length !== 3) return null;
  try {
    return { payload: JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")), parts };
  } catch {
    return null;
  }
}

function verifyJwt(token, secret) {
  const d = decodeJwt(token);
  if (!d) return false;
  const expected = createHmac("sha256", secret).update(`${d.parts[0]}.${d.parts[1]}`).digest();
  const actual = Buffer.from(d.parts[2], "base64url");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function makeSupabaseKey(role, secret, years) {
  const iat = Math.floor(Date.now() / 1000);
  return signJwt({ role, iss: "supabase", iat, exp: iat + Math.round(years * 365 * 24 * 3600) }, secret);
}

// ------------------------------------------------------------------ random --

const ALNUM = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

// ใช้เฉพาะตัวอักษรและตัวเลข เพื่อไม่ต้อง URL-encode ใน DATABASE_URL
function randomAlnum(length) {
  let out = "";
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 256 - (256 % ALNUM.length)) out += ALNUM[byte % ALNUM.length];
      if (out.length === length) break;
    }
  }
  return out;
}

const randomHex = (bytes) => randomBytes(bytes).toString("hex");

// ค่าลับของ stack Supabase นอกจาก JWT/Postgres (ค่าตัวอย่างใน .env.example ของ Supabase เป็นสาธารณะ)
const STACK_SECRETS = {
  DASHBOARD_PASSWORD: () => randomAlnum(24),
  SECRET_KEY_BASE: () => randomBytes(48).toString("base64"),
  REALTIME_DB_ENC_KEY: () => randomAlnum(16), // ต้องยาว 16 ตัวอักษรพอดี (AES-128)
  VAULT_ENC_KEY: () => randomAlnum(32),
  PG_META_CRYPTO_KEY: () => randomAlnum(32),
  LOGFLARE_PUBLIC_ACCESS_TOKEN: () => randomAlnum(48),
  LOGFLARE_PRIVATE_ACCESS_TOKEN: () => randomAlnum(48),
  S3_PROTOCOL_ACCESS_KEY_ID: () => randomHex(16),
  S3_PROTOCOL_ACCESS_KEY_SECRET: () => randomHex(32),
};

// แอปให้บัญชี Auth ที่ไม่ใช่ anonymous export ข้อมูลได้ทุกคน (src/lib/adminAuth.ts) จึงต้องปิดการสมัครทุกช่องทาง
const STACK_HARDENING = {
  DISABLE_SIGNUP: "true",
  ENABLE_EMAIL_AUTOCONFIRM: "false",
  ENABLE_PHONE_SIGNUP: "false",
  ENABLE_PHONE_AUTOCONFIRM: "false",
  ENABLE_ANONYMOUS_USERS: "false",
};

// --------------------------------------------------------------------- cli --

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = { command, flags: new Set(), values: {} };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith("--")) throw new Error(`อาร์กิวเมนต์ไม่รู้จัก: ${a}`);
    const name = a.slice(2);
    if (["file", "stack-file", "years", "target"].includes(name)) {
      if (rest[i + 1] === undefined) throw new Error(`--${name} ต้องมีค่า`);
      opts.values[name] = rest[++i];
    } else {
      opts.flags.add(name);
    }
  }
  return opts;
}

function usage() {
  console.log(`การใช้งาน:
  node scripts/supabase-keygen/index.mjs generate [--dry-run] [--force] [--years N]
  node scripts/supabase-keygen/index.mjs check [--no-probe] [--local]
  node scripts/supabase-keygen/index.mjs apply --target <docker/.env ของ stack Supabase>

ตัวเลือกร่วม:
  --file <path>        ไฟล์ของแอป (ค่าเริ่มต้น .secrets/config/.env.camt-supa-salf)
  --stack-file <path>  ไฟล์ค่าสำหรับ stack Supabase (ค่าเริ่มต้น .secrets/config/.env.camt-supa-stack)

generate:
  --dry-run   แสดงว่าจะทำอะไรโดยไม่เขียนไฟล์
  --force     สร้างค่าใหม่ทับค่าจริงที่มีอยู่ (ค่าเดิมใช้ไม่ได้อีก)
  --years N   อายุ ANON_KEY / SERVICE_ROLE_KEY เป็นปี (ค่าเริ่มต้น 10)

apply:
  --target    ไฟล์ .env ของ stack Supabase ที่จะใส่ค่าจากไฟล์ stack ลงไป (สำรองเป็น .bak ก่อน)

check:
  --no-probe  ไม่ทดสอบเรียก URL สาธารณะของ Supabase
  --local     ยอมรับ NEXT_PUBLIC_SUPABASE_URL เป็น localhost/127.x (ทดสอบบน Docker ในเครื่อง)`);
}

// ---------------------------------------------------------------- generate --

function parseDatabaseUrl(value) {
  try {
    const u = new URL(value);
    return { user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), host: u.hostname, port: u.port, db: u.pathname.slice(1) };
  } catch {
    return null;
  }
}

function generate(opts) {
  const appFile = resolve(opts.values.file ?? DEFAULT_APP_FILE);
  const stackFile = resolve(opts.values["stack-file"] ?? DEFAULT_STACK_FILE);
  const dry = opts.flags.has("dry-run");
  const force = opts.flags.has("force");
  const years = Number(opts.values.years ?? 10);
  if (!Number.isFinite(years) || years <= 0 || years > 100) throw new Error("--years ต้องเป็นตัวเลข 0-100");
  if (!existsSync(appFile)) throw new Error(`ไม่พบไฟล์ ${appFile}`);

  const appText = readText(appFile);
  const app = parseEnv(appText);
  const stack = existsSync(stackFile) ? parseEnv(readText(stackFile)) : {};
  const db = parseDatabaseUrl(app.DATABASE_URL ?? "");

  const notes = [];
  const pick = (label, existing, make) => {
    if (!force && isReal(existing)) {
      notes.push(`${label}: ใช้ค่าเดิม`);
      return existing;
    }
    notes.push(`${label}: สร้างใหม่`);
    return make();
  };

  const jwtSecret = pick("JWT_SECRET", stack.JWT_SECRET, () => randomHex(32));
  const postgresPassword = pick(
    "POSTGRES_PASSWORD",
    isReal(stack.POSTGRES_PASSWORD) ? stack.POSTGRES_PASSWORD : db?.password,
    () => randomAlnum(32),
  );

  // key เดิมใช้ต่อได้เฉพาะเมื่อเซ็นด้วย JWT_SECRET ตัวนี้และ role ถูกต้อง
  const keyFor = (label, role, existing) => {
    const ok = !force && isReal(existing) && verifyJwt(existing, jwtSecret) && decodeJwt(existing)?.payload.role === role;
    notes.push(`${label}: ${ok ? "ใช้ค่าเดิม (ลายเซ็นตรงกับ JWT_SECRET)" : "สร้างใหม่"}`);
    return ok ? existing : makeSupabaseKey(role, jwtSecret, years);
  };
  const anonKey = keyFor("ANON_KEY", "anon", app.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceKey = keyFor("SERVICE_ROLE_KEY", "service_role", app.SUPABASE_SERVICE_ROLE_KEY);
  const exportKey = pick("ANALYTICS_EXPORT_KEY", app.ANALYTICS_EXPORT_KEY, () => randomHex(32));

  const dbUrl = `postgres://${encodeURIComponent(db?.user || "postgres")}:${encodeURIComponent(postgresPassword)}@${db?.host || "db"}:${db?.port || "5432"}/${db?.db || "postgres"}`;

  let nextApp = appText;
  nextApp = setValue(nextApp, "NEXT_PUBLIC_SUPABASE_ANON_KEY", anonKey);
  nextApp = setValue(nextApp, "SUPABASE_SERVICE_ROLE_KEY", serviceKey);
  nextApp = setValue(nextApp, "DATABASE_URL", dbUrl);
  nextApp = setValue(nextApp, "ANALYTICS_EXPORT_KEY", exportKey);

  // ค่าลับอื่นของ stack (ไม่เกี่ยวกับแอป แต่ค่าตัวอย่างของ Supabase เป็นสาธารณะ จึงต้องเปลี่ยน)
  const extras = {};
  for (const [key, make] of Object.entries(STACK_SECRETS)) extras[key] = pick(key, stack[key], make);

  // ค่าที่ต้องตั้งเพื่อความปลอดภัย: ใครสมัครบัญชี Auth ได้ก็ export ข้อมูลผ่าน /admin ได้
  const fixed = { ...STACK_HARDENING };
  if (isReal(app.NEXT_PUBLIC_SUPABASE_URL)) {
    try {
      const u = new URL(app.NEXT_PUBLIC_SUPABASE_URL);
      const publicUrl = `${u.origin}${u.pathname.replace(/\/+$/, "")}`;
      fixed.SUPABASE_PUBLIC_URL = publicUrl;
      fixed.API_EXTERNAL_URL = `${publicUrl}/auth/v1`;
      fixed.SITE_URL = u.origin;
    } catch {
      notes.push("NEXT_PUBLIC_SUPABASE_URL อ่านไม่ได้: ข้ามการตั้ง URL ของ stack");
    }
  } else {
    notes.push("NEXT_PUBLIC_SUPABASE_URL ยังเป็น placeholder: ข้ามการตั้ง SUPABASE_PUBLIC_URL / API_EXTERNAL_URL / SITE_URL");
  }

  const stackValues = {
    POSTGRES_PASSWORD: postgresPassword,
    JWT_SECRET: jwtSecret,
    ANON_KEY: anonKey,
    SERVICE_ROLE_KEY: serviceKey,
    ...extras,
    ...fixed,
  };
  let stackText = existsSync(stackFile)
    ? readText(stackFile)
    : [
        "# ค่าสำหรับ .env ของ stack Supabase self-hosted (docker/.env ของ Supabase)",
        "# สร้างโดย scripts/supabase-keygen — ห้าม commit; ใส่ค่าเหล่านี้ลง stack ด้วย `apply` ก่อนรัน",
        "",
      ].join("\n");
  for (const [k, v] of Object.entries(stackValues)) stackText = setValue(stackText, k, v);

  console.log(`${dry ? "[dry-run] " : ""}ผลการสร้างค่า`);
  for (const n of notes) console.log(`  - ${n}`);
  console.log("\nค่าที่จะเขียน (แสดงแบบย่อ):");
  console.log(`  JWT_SECRET            ${mask(jwtSecret)}`);
  console.log(`  POSTGRES_PASSWORD     ${mask(postgresPassword)}`);
  console.log(`  ANON_KEY              ${mask(anonKey)}`);
  console.log(`  SERVICE_ROLE_KEY      ${mask(serviceKey)}`);
  console.log(`  ANALYTICS_EXPORT_KEY  ${mask(exportKey)}`);
  for (const key of Object.keys(extras)) console.log(`  ${key.padEnd(21)} ${mask(extras[key])}`);
  console.log("  ตั้งค่าความปลอดภัย      " + Object.entries(fixed).map(([k, v]) => `${k}=${v}`).filter((s) => !/URL|SITE/.test(s)).join(" "));
  for (const key of ["SUPABASE_PUBLIC_URL", "API_EXTERNAL_URL", "SITE_URL"]) if (fixed[key]) console.log(`  ${key.padEnd(21)} ${fixed[key]}`);

  if (dry) {
    console.log("\nไม่ได้เขียนไฟล์ (dry-run)");
    return 0;
  }

  if (nextApp !== appText) {
    copyFileSync(appFile, `${appFile}.bak`);
    writeFileSync(appFile, nextApp);
  }
  const stackChanged = !existsSync(stackFile) || readText(stackFile) !== stackText;
  if (stackChanged && existsSync(stackFile)) copyFileSync(stackFile, `${stackFile}.bak`);
  writeFileSync(stackFile, stackText);
  console.log(`\nอัปเดต ${appFile}${nextApp !== appText ? ` (สำรองเดิมที่ ${appFile}.bak)` : " (ไม่มีอะไรเปลี่ยน)"}`);
  console.log(`เขียน ${stackFile}${stackChanged ? "" : " (ไม่มีอะไรเปลี่ยน)"}`);
  console.log("\nขั้นต่อไป: ใส่ค่าลง stack ด้วย `apply --target <docker/.env ของ Supabase>` ก่อนรัน stack ครั้งแรก แล้วรัน `check`");
  return 0;
}

// ------------------------------------------------------------------- apply --

// ใส่ค่าทุกตัวจากไฟล์ stack ลงใน .env ของ stack Supabase (แทนการคัดลอกด้วยมือ)
function apply(opts) {
  const stackFile = resolve(opts.values["stack-file"] ?? DEFAULT_STACK_FILE);
  if (!opts.values.target) throw new Error("ต้องระบุ --target <ไฟล์ .env ของ stack Supabase>");
  const target = resolve(opts.values.target);
  if (!existsSync(stackFile)) throw new Error(`ไม่พบไฟล์ stack ${stackFile} (รัน generate ก่อน)`);
  if (!existsSync(target)) throw new Error(`ไม่พบไฟล์ ${target} (คัดลอก .env.example ของ Supabase เป็น .env ก่อน)`);

  const values = parseEnv(readText(stackFile));
  const before = readText(target);
  let after = before;
  for (const [k, v] of Object.entries(values)) after = setValue(after, k, v);
  const changed = Object.keys(values).filter((k) => parseEnv(before)[k] !== values[k]);
  if (after !== before) {
    copyFileSync(target, `${target}.bak`);
    writeFileSync(target, after);
  }
  console.log(`ใส่ค่าลง ${target}: เปลี่ยน ${changed.length} จาก ${Object.keys(values).length} ตัวแปร${after !== before ? ` (สำรองเดิมที่ ${target}.bak)` : ""}`);
  for (const k of changed) console.log(`  - ${k}`);
  console.log("\nถ้า stack เคยรันและมีฐานข้อมูลแล้ว การเปลี่ยน POSTGRES_PASSWORD / JWT_SECRET ใน .env ไม่เปลี่ยนค่าที่อยู่ในฐานข้อมูลเดิม ให้ใช้กับ stack ใหม่เท่านั้น");
  return 0;
}

// ------------------------------------------------------------------- check --

const REQUIRED = [
  "DOCKERHUB_IMAGE",
  "APP_MODE",
  "SUPABASE_URL",
  "SUPABASE_INTERNAL_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "DATABASE_URL",
  "ANALYTICS_EXPORT_KEY",
];

function isInternalHost(host) {
  return (
    host === "localhost" ||
    host === "kong" ||
    host.endsWith(".local") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

async function probe(url, anonKey, report) {
  const target = (path) => `${url.replace(/\/+$/, "")}${path}`;
  // key รูปแบบ sb_publishable_ ไม่ใช่ JWT จึงต้องส่งใน apikey เท่านั้น
  const headers = anonKey.startsWith("sb_") ? { apikey: anonKey } : { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
  // ใช้ anon key เท่านั้น เพื่อไม่ส่ง service role key ไปยังโฮสต์ที่ยังไม่ได้ยืนยัน
  // /rest/v1/ (root) ถูก Supabase จำกัดสิทธิ์ ใช้ตารางจริงของแอปแทน และช่วยบอกว่ารัน schema แล้วหรือยัง
  const checks = [
    ["/auth/v1/health", "Auth health"],
    ["/rest/v1/quiz_questions?select=id&limit=1", "REST ตาราง quiz_questions"],
  ];
  for (const [path, label] of checks) {
    try {
      const res = await fetch(target(path), { headers, signal: AbortSignal.timeout(8000) });
      if (res.ok) report.ok(`${label} ${path} → ${res.status}`);
      else if (res.status === 401 || res.status === 403) report.error(`${label} ${path} → ${res.status} (anon key ไม่ตรงกับ stack นี้)`);
      else if (res.status === 404) report.warn(`${label} → 404 (ยังไม่ได้รัน docs/supabase-schema.sql หรือยังไม่มีตารางนี้)`);
      else report.warn(`${label} ${path} → ${res.status}`);
    } catch (err) {
      report.error(`${label} ${path} เชื่อมต่อไม่ได้: ${err.cause?.code ?? err.message}`);
    }
  }
}

async function check(opts) {
  const appFile = resolve(opts.values.file ?? DEFAULT_APP_FILE);
  const stackFile = resolve(opts.values["stack-file"] ?? DEFAULT_STACK_FILE);
  if (!existsSync(appFile)) throw new Error(`ไม่พบไฟล์ ${appFile}`);

  const counts = { error: 0, warn: 0 };
  const report = {
    ok: (m) => console.log(`  ✔ ${m}`),
    warn: (m) => (counts.warn++, console.log(`  ! ${m}`)),
    error: (m) => (counts.error++, console.log(`  ✘ ${m}`)),
  };

  const env = parseEnv(readText(appFile));
  const stack = existsSync(stackFile) ? parseEnv(readText(stackFile)) : null;
  console.log(`ตรวจ ${appFile}`);

  console.log("\nตัวแปรที่จำเป็น");
  for (const key of REQUIRED) {
    if (!(key in env) || env[key] === "") report.error(`${key} ว่าง/ไม่มี`);
    else if (PLACEHOLDER.test(env[key])) report.error(`${key} ยังเป็น placeholder`);
    else report.ok(key);
  }

  console.log("\nURL");
  const publicUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  let publicOk = false;
  if (isReal(publicUrl)) {
    try {
      const u = new URL(publicUrl);
      const local = opts.flags.has("local") && (u.hostname === "localhost" || /^127./.test(u.hostname));
      if (local) report.ok(`โหมด --local: ยอมรับ ${u.origin} (ใช้ได้เฉพาะเครื่องนี้ ก่อน deploy ต้องเปลี่ยนเป็น public URL)`);
      else if (u.protocol !== "https:") report.warn(`NEXT_PUBLIC_SUPABASE_URL ไม่ใช่ https (${u.protocol})`);
      if (local) publicOk = true;
      else if (isInternalHost(u.hostname)) report.error(`NEXT_PUBLIC_SUPABASE_URL ชี้ไปโฮสต์ภายใน (${u.hostname}) เบราว์เซอร์เข้าไม่ได้ ต้องเป็น public URL ของ Kong`);
      else publicOk = true;
      const path = u.pathname.replace(/\/+$/, "");
      if (path === "/supabase") report.ok("NEXT_PUBLIC_SUPABASE_URL ใช้ prefix /supabase (reverse proxy ผ่าน Next.js rewrites ไป Kong)");
      else if (path !== "") report.warn(`NEXT_PUBLIC_SUPABASE_URL มี path "${path}" — แอปตั้ง proxy ไว้ที่ /supabase เท่านั้น ถ้าไม่ใช้ proxy ควรเป็นแค่ origin`);
      if (u.pathname.endsWith("/") && u.pathname !== "/") report.warn("NEXT_PUBLIC_SUPABASE_URL ไม่ควรลงท้ายด้วย /");
    } catch {
      report.error("NEXT_PUBLIC_SUPABASE_URL ไม่ใช่ URL ที่ถูกต้อง");
    }
  }
  for (const key of ["SUPABASE_URL", "SUPABASE_INTERNAL_URL"]) {
    if (isReal(env[key]) && env[key] !== "http://kong:8000") report.warn(`${key}=${env[key]} (ค่ามาตรฐานบน supabase_default คือ http://kong:8000)`);
  }

  console.log("\nฐานข้อมูล");
  if (isReal(env.DATABASE_URL)) {
    const db = parseDatabaseUrl(env.DATABASE_URL);
    if (!db) report.error("DATABASE_URL อ่านไม่ได้ (ถ้ารหัสผ่านมีอักขระพิเศษต้อง URL-encode)");
    else {
      if (db.host !== "db") report.warn(`DATABASE_URL host คือ "${db.host}" (บน supabase_default ปกติคือ db)`);
      else report.ok("DATABASE_URL host = db");
      if (db.password.length < 16) report.warn("รหัสผ่านฐานข้อมูลสั้นกว่า 16 ตัวอักษร");
      if (stack?.POSTGRES_PASSWORD && stack.POSTGRES_PASSWORD !== db.password) report.error("รหัสผ่านใน DATABASE_URL ไม่ตรงกับ POSTGRES_PASSWORD ในไฟล์ stack");
    }
  }

  console.log("\nkey");
  const secret = stack?.JWT_SECRET;
  if (!stack) report.warn(`ไม่พบไฟล์ stack (${stackFile}) จึงตรวจลายเซ็นกับ JWT_SECRET ไม่ได้`);
  for (const [key, role, stackKey] of [
    ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon", "ANON_KEY"],
    ["SUPABASE_SERVICE_ROLE_KEY", "service_role", "SERVICE_ROLE_KEY"],
  ]) {
    const value = env[key];
    if (!isReal(value)) continue;
    if (/^sb_(publishable|secret)_/.test(value)) {
      report.warn(`${key} เป็น key รูปแบบ sb_… ของ Supabase Cloud ไม่ใช่ JWT ของ self-hosted จึงตรวจ role/ลายเซ็นไม่ได้`);
      continue;
    }
    const d = decodeJwt(value);
    if (!d) {
      report.error(`${key} ไม่ใช่ JWT`);
      continue;
    }
    if (d.payload.role !== role) report.error(`${key} มี role "${d.payload.role}" ควรเป็น "${role}"`);
    else report.ok(`${key} role = ${role}`);
    if (d.payload.exp && d.payload.exp * 1000 < Date.now()) report.error(`${key} หมดอายุแล้ว`);
    if (secret) {
      if (verifyJwt(value, secret)) report.ok(`${key} ลายเซ็นตรงกับ JWT_SECRET`);
      else report.error(`${key} ลายเซ็นไม่ตรงกับ JWT_SECRET ใน stack`);
    }
    if (stack?.[stackKey] && stack[stackKey] !== value) report.error(`${key} ไม่ตรงกับ ${stackKey} ในไฟล์ stack`);
  }
  if (isReal(env.ANALYTICS_EXPORT_KEY) && env.ANALYTICS_EXPORT_KEY.length < 32) report.warn("ANALYTICS_EXPORT_KEY สั้นกว่า 32 ตัวอักษร");
  if (env.RESEARCH_ACCESS_CODE === "research") report.warn('RESEARCH_ACCESS_CODE ยังเป็นค่า default "research"');
  if (!isReal(env.STAFF_MODE_PIN)) report.warn("STAFF_MODE_PIN ยังไม่ได้ตั้ง");

  if (stack) {
    console.log("\nstack Supabase (ไฟล์ stack)");
    for (const key of ["POSTGRES_PASSWORD", "JWT_SECRET", "ANON_KEY", "SERVICE_ROLE_KEY", ...Object.keys(STACK_SECRETS)]) {
      if (!isReal(stack[key])) report.error(`${key} ว่างหรือยังเป็นค่าตัวอย่าง (รัน generate)`);
    }
    for (const [key, want] of Object.entries(STACK_HARDENING)) {
      if (stack[key] === want) report.ok(`${key}=${want}`);
      else report.error(`${key} ต้องเป็น ${want} (ตอนนี้ "${stack[key] ?? "ไม่ได้ตั้ง"}") — บัญชี Auth ใดก็ export ข้อมูลผ่าน /admin ได้ ต้องปิดการสมัครทุกช่องทาง`);
    }
    if (isReal(stack.DASHBOARD_PASSWORD) && stack.DASHBOARD_PASSWORD.length < 16) report.warn("DASHBOARD_PASSWORD สั้นกว่า 16 ตัวอักษร");
    if (isReal(stack.REALTIME_DB_ENC_KEY) && stack.REALTIME_DB_ENC_KEY.length !== 16) report.error("REALTIME_DB_ENC_KEY ต้องยาว 16 ตัวอักษรพอดี");
    if (isReal(stack.SECRET_KEY_BASE) && stack.SECRET_KEY_BASE.length < 64) report.warn("SECRET_KEY_BASE สั้นกว่า 64 ตัวอักษร");
    if (isReal(publicUrl) && stack.SUPABASE_PUBLIC_URL) {
      const want = publicUrl.replace(/\/+$/, "");
      if (stack.SUPABASE_PUBLIC_URL === want) report.ok("SUPABASE_PUBLIC_URL ตรงกับ NEXT_PUBLIC_SUPABASE_URL");
      else report.error(`SUPABASE_PUBLIC_URL (${stack.SUPABASE_PUBLIC_URL}) ไม่ตรงกับ NEXT_PUBLIC_SUPABASE_URL (${want}) — รัน generate ใหม่`);
      if (stack.API_EXTERNAL_URL !== `${want}/auth/v1`) report.error(`API_EXTERNAL_URL ควรเป็น ${want}/auth/v1`);
    }
  }

  console.log("\nทดสอบลิงก์ (ใช้ anon key เท่านั้น)");
  if (opts.flags.has("no-probe")) console.log("  - ข้าม (--no-probe)");
  else if (!publicOk || !isReal(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) console.log("  - ข้าม เพราะ URL หรือ anon key ยังไม่พร้อม");
  else await probe(publicUrl, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, report);

  console.log(`\nสรุป: ${counts.error} ข้อผิดพลาด, ${counts.warn} คำเตือน`);
  return counts.error > 0 ? 1 : 0;
}

// -------------------------------------------------------------------- main --

try {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.command === "generate") process.exitCode = generate(opts);
  else if (opts.command === "check") process.exitCode = await check(opts);
  else if (opts.command === "apply") process.exitCode = apply(opts);
  else {
    usage();
    process.exitCode = opts.command ? 2 : 0;
  }
} catch (err) {
  console.error(`ผิดพลาด: ${err.message}`);
  process.exitCode = 2;
}
