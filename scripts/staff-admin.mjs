#!/usr/bin/env node
/**
 * CAMT Staff & System Administration CLI
 * Runs inside the production container (Portainer Console) or on an admin machine.
 *
 * Usage:
 *   node scripts/staff-admin.mjs <command> [options]
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const SCHEMA_PATH = path.join(PROJECT_ROOT, "docs", "supabase-schema.sql");

export function resolveGatewayUrl(env = process.env) {
  return (
    env.SUPABASE_INTERNAL_URL?.trim() ||
    env.SUPABASE_URL?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    "http://kong:8000"
  ).replace(/\/+$/, "");
}

export function parseCliArgs(argv) {
  const [command = "help", ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token.startsWith("--")) continue;
    const eqIdx = token.indexOf("=");
    if (eqIdx !== -1) {
      flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      continue;
    }
    const key = token.slice(2);
    const next = rest[i + 1];
    if (!next || next.startsWith("--")) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i += 1;
    }
  }
  return { command, flags };
}

function requireServiceKey(env = process.env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required");
  }
  return key;
}

function requireDatabaseUrl(env = process.env) {
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  return url;
}

async function authAdminFetch(pathname, { method = "GET", body, env = process.env, fetchImpl = fetch } = {}) {
  const baseUrl = resolveGatewayUrl(env);
  const serviceKey = requireServiceKey(env);
  const res = await fetchImpl(`${baseUrl}/auth/v1${pathname}`, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new Error(`Auth Admin API ${method} ${pathname} -> ${res.status}: ${json?.msg || json?.error_description || text}`);
  }
  return json;
}

async function resolveUserId(flags, env) {
  if (typeof flags.id === "string" && flags.id.trim()) return flags.id.trim();
  if (typeof flags.email !== "string" || !flags.email.trim()) {
    throw new Error("Provide --id <uuid> or --email <email>");
  }
  const targetEmail = flags.email.trim().toLowerCase();
  const data = await authAdminFetch("/admin/users?page=1&per_page=200", { env });
  const user = (data?.users ?? []).find((u) => String(u.email || "").toLowerCase() === targetEmail);
  if (!user) throw new Error(`User not found: ${targetEmail}`);
  return user.id;
}

export async function listUsers(env = process.env) {
  const data = await authAdminFetch("/admin/users?page=1&per_page=200", { env });
  return (data?.users ?? []).map((u) => ({
    id: u.id,
    email: u.email ?? "-",
    confirmed: Boolean(u.email_confirmed_at),
    last_sign_in_at: u.last_sign_in_at ?? null,
    created_at: u.created_at ?? null,
  }));
}

export async function createUser({ email, password }, env = process.env) {
  if (!email || !password) throw new Error("--email and --password are required");
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  return authAdminFetch("/admin/users", {
    method: "POST",
    body: { email: email.trim(), password, email_confirm: true },
    env,
  });
}

export async function updateUserPassword({ id, password }, env = process.env) {
  if (!id || !password) throw new Error("User id and --password are required");
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  return authAdminFetch(`/admin/users/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: { password },
    env,
  });
}

export async function deleteUser({ id }, env = process.env) {
  if (!id) throw new Error("User id is required");
  return authAdminFetch(`/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    env,
  });
}

export async function readDbStatus(db) {
  const counts = (
    await db.query(`
      SELECT 'sessions' AS name, count(*)::int AS count FROM public.sessions
      UNION ALL SELECT 'action_logs', count(*)::int FROM public.action_logs
      UNION ALL SELECT 'lesson_progress', count(*)::int FROM public.lesson_progress
      UNION ALL SELECT 'self_assessment_submissions', count(*)::int FROM public.self_assessment_submissions
      UNION ALL SELECT 'elderly_self_assessment_submissions', count(*)::int FROM public.elderly_self_assessment_submissions
      UNION ALL SELECT 'self_assessment_items', count(*)::int FROM public.self_assessment_items
      UNION ALL SELECT 'quiz_questions', count(*)::int FROM public.quiz_questions
      UNION ALL SELECT 'game_id', count(*)::int FROM public.game_id
      ORDER BY 1
    `)
  ).rows;

  const sessionCols = (
    await db.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'sessions'
        AND column_name IN ('app_mode', 'cohort_code', 'device_metadata')
      ORDER BY 1
    `)
  ).rows.map((r) => r.column_name);

  const rpcs = (
    await db.query(`
      SELECT p.proname AS name
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'save_self_assessment_submission',
          'upsert_lesson_progress',
          'get_leaderboard',
          'get_action_log_analytics',
          'get_self_assessment_status',
          'export_page_meta'
        )
      ORDER BY 1
    `)
  ).rows.map((r) => r.name);

  return { counts, sessionCols, rpcs };
}

export async function readSessionsSummary(db) {
  return (
    await db.query(`
      SELECT
        COALESCE(app_mode, 'normal') AS app_mode,
        COALESCE(NULLIF(cohort_code, ''), '(none)') AS cohort_code,
        count(*)::int AS total_sessions,
        count(*) FILTER (WHERE location_consent = true)::int AS registered_sessions,
        max(created_at) AS latest_at
      FROM public.sessions
      GROUP BY 1, 2
      ORDER BY total_sessions DESC, 1, 2
    `)
  ).rows;
}

export async function purgeTestSessions(db, { cohort, sessionId, confirm = false }) {
  if (!cohort && !sessionId) {
    throw new Error("Provide --cohort <cohort_code> or --session <uuid>");
  }
  const whereClause = sessionId ? "s.id = $1::uuid" : "s.cohort_code = $1";
  const param = sessionId || cohort;

  const targetIds = (
    await db.query(`SELECT s.id::text AS id FROM public.sessions s WHERE ${whereClause}`, [param])
  ).rows.map((r) => r.id);

  if (targetIds.length === 0 || !confirm) {
    return { matchedSessions: targetIds.length, deletedSessions: 0, dryRun: !confirm };
  }

  await db.query("BEGIN");
  try {
    await db.query(
      `DELETE FROM public.self_assessment_answers
       WHERE submission_uuid IN (SELECT submission_uuid FROM public.self_assessment_submissions WHERE session_id = ANY($1::uuid[]))`,
      [targetIds],
    );
    await db.query(`DELETE FROM public.self_assessment_submissions WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    // its answers go with it (ON DELETE CASCADE)
    await db.query(`DELETE FROM public.elderly_self_assessment_submissions WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    await db.query(`DELETE FROM public.quiz_answers WHERE attempt_id IN (SELECT id FROM public.quiz_attempts WHERE session_id = ANY($1::uuid[]))`, [targetIds]);
    await db.query(`DELETE FROM public.quiz_attempts WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    await db.query(`DELETE FROM public.lesson_progress WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    await db.query(`DELETE FROM public.action_logs WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    await db.query(`DELETE FROM public.page_views WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    await db.query(`UPDATE public.player_info SET session_id = NULL WHERE session_id = ANY($1::uuid[])`, [targetIds]);
    const deleted = await db.query(`DELETE FROM public.sessions WHERE id = ANY($1::uuid[])`, [targetIds]);
    await db.query("COMMIT");
    return { matchedSessions: targetIds.length, deletedSessions: deleted.rowCount ?? targetIds.length, dryRun: false };
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

export function buildConsoleSnippet(action, flags = {}) {
  const email = typeof flags.email === "string" ? flags.email : "staff@camt.cmu.ac.th";
  const password = typeof flags.password === "string" ? flags.password : "<STRONG_PASSWORD>";
  const id = typeof flags.id === "string" ? flags.id : "<USER_UUID>";

  const snippets = {
    "users:list": `node -e 'const u=(process.env.SUPABASE_INTERNAL_URL||process.env.SUPABASE_URL||"http://kong:8000").replace(/\\/$/,""),k=process.env.SUPABASE_SERVICE_ROLE_KEY;fetch(u+"/auth/v1/admin/users?per_page=200",{headers:{apikey:k,Authorization:"Bearer "+k}}).then(r=>r.json()).then(d=>console.table((d.users||[]).map(x=>({id:x.id,email:x.email,confirmed:!!x.email_confirmed_at,last:x.last_sign_in_at}))))'`,
    "users:create": `node -e 'const u=(process.env.SUPABASE_INTERNAL_URL||process.env.SUPABASE_URL||"http://kong:8000").replace(/\\/$/,""),k=process.env.SUPABASE_SERVICE_ROLE_KEY;fetch(u+"/auth/v1/admin/users",{method:"POST",headers:{apikey:k,Authorization:"Bearer "+k,"content-type":"application/json"},body:JSON.stringify({email:${JSON.stringify(email)},password:${JSON.stringify(password)},email_confirm:true})}).then(async r=>console.log(r.status,await r.text()))'`,
    "users:passwd": `node -e 'const u=(process.env.SUPABASE_INTERNAL_URL||process.env.SUPABASE_URL||"http://kong:8000").replace(/\\/$/,""),k=process.env.SUPABASE_SERVICE_ROLE_KEY;fetch(u+"/auth/v1/admin/users/${id}",{method:"PUT",headers:{apikey:k,Authorization:"Bearer "+k,"content-type":"application/json"},body:JSON.stringify({password:${JSON.stringify(password)}})}).then(async r=>console.log(r.status,await r.text()))'`,
    "users:delete": `node -e 'const u=(process.env.SUPABASE_INTERNAL_URL||process.env.SUPABASE_URL||"http://kong:8000").replace(/\\/$/,""),k=process.env.SUPABASE_SERVICE_ROLE_KEY;fetch(u+"/auth/v1/admin/users/${id}",{method:"DELETE",headers:{apikey:k,Authorization:"Bearer "+k}}).then(async r=>console.log(r.status,await r.text()))'`,
  };

  return snippets[action] ?? null;
}

async function withPgClient(fn) {
  const require = createRequire(import.meta.url);
  const pg = require("pg");
  const client = new pg.Client({ connectionString: requireDatabaseUrl(), connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

function printHelp() {
  console.log(`CAMT Staff & System Administration CLI

Auth / Staff Accounts (uses SUPABASE_URL/SUPABASE_INTERNAL_URL + SUPABASE_SERVICE_ROLE_KEY):
  users:list
  users:create   --email <email> --password <password>
  users:passwd   --id <uuid> | --email <email> --password <new_password>
  users:delete   --id <uuid> | --email <email>

Database & Schema (uses DATABASE_URL):
  db:status
  db:migrate     (adds sessions.app_mode/cohort_code + applies 6 RPC functions)
  sessions:summary
  sessions:purge-test  --cohort <code> | --session <uuid> [--confirm]

Portainer Console One-Liner Generator:
  snippet <users:list|users:create|users:passwd|users:delete> [--email ...] [--password ...] [--id ...]
`);
}

async function main() {
  const { command, flags } = parseCliArgs(process.argv.slice(2));

  switch (command) {
    case "help":
    case "--help":
    case "-h":
      printHelp();
      return;
    case "users:list": {
      const users = await listUsers();
      console.table(users);
      return;
    }
    case "users:create": {
      const user = await createUser({ email: flags.email, password: flags.password });
      console.log("Created staff user:", { id: user?.id, email: user?.email });
      return;
    }
    case "users:passwd": {
      const id = await resolveUserId(flags, process.env);
      const user = await updateUserPassword({ id, password: flags.password });
      console.log("Updated password for:", { id: user?.id ?? id, email: user?.email });
      return;
    }
    case "users:delete": {
      const id = await resolveUserId(flags, process.env);
      await deleteUser({ id });
      console.log("Deleted user:", id);
      return;
    }
    case "db:status": {
      const status = await withPgClient(readDbStatus);
      console.log("Table counts:");
      console.table(status.counts);
      console.log("Sessions columns:", status.sessionCols.join(", "));
      console.log("RPC functions:", status.rpcs.join(", "));
      return;
    }
    case "db:migrate": {
      await withPgClient(async (client) => {
        await client.query(`
          ALTER TABLE public.sessions
            ADD COLUMN IF NOT EXISTS device_metadata JSONB DEFAULT '{}'::jsonb,
            ADD COLUMN IF NOT EXISTS app_mode TEXT NOT NULL DEFAULT 'normal',
            ADD COLUMN IF NOT EXISTS cohort_code TEXT
        `);
        const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
        const match = /^-- =+\r?\n-- Supabase API functions\b.*\r?$/m.exec(schemaSql);
        if (match) {
          await client.query(schemaSql.slice(match.index));
        }
      });
      console.log("DB migration completed (sessions columns + Supabase API RPC functions).");
      return;
    }
    case "sessions:summary": {
      const rows = await withPgClient(readSessionsSummary);
      console.table(rows);
      return;
    }
    case "sessions:purge-test": {
      const result = await withPgClient((client) =>
        purgeTestSessions(client, {
          cohort: typeof flags.cohort === "string" ? flags.cohort : undefined,
          sessionId: typeof flags.session === "string" ? flags.session : undefined,
          confirm: flags.confirm === true,
        }),
      );
      console.log(result.dryRun ? "Dry-run (add --confirm to delete):" : "Purged:", result);
      return;
    }
    case "snippet": {
      const target = process.argv[3];
      const cmd = buildConsoleSnippet(target, flags);
      if (!cmd) {
        console.error("Unknown snippet target. Use: users:list | users:create | users:passwd | users:delete");
        process.exit(1);
      }
      console.log(cmd);
      return;
    }
    default:
      console.error(`Unknown command: ${command}`);
      printHelp();
      process.exit(1);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("Error:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
