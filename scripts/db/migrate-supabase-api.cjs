// Creates the SQL functions the web server calls through the Supabase API
// (docs/software/13). Does not open a table. Every statement is CREATE OR REPLACE,
// so re-running is safe. Run on the database the site writes to.
// The functions read the self-assessment tables of both research links, so run migrate-self-assessment.cjs first.
//
// Usage:
//   DATABASE_URL=postgres://... node scripts/db/migrate-supabase-api.cjs [--print]
//   --print   print the SQL instead of running it (paste into the Supabase SQL editor
//             on the database machine when this computer cannot open Postgres)
const fs = require("fs");
const path = require("path");
const pg = require("pg");
require("dotenv").config();

const SCHEMA_PATH = path.join(__dirname, "..", "..", "docs", "supabase-schema.sql");
const BLOCK_START = /^-- =+\r?\n-- Supabase API functions\b.*\r?$/m;

function readMigrationSql(schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8")) {
  const start = BLOCK_START.exec(schemaSql);
  if (!start) throw new Error(`Supabase API functions block not found in ${SCHEMA_PATH}`);
  return schemaSql.slice(start.index);
}

async function run() {
  const sql = readMigrationSql();
  if (process.argv.includes("--print")) {
    process.stdout.write(sql);
    return;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("Error: DATABASE_URL is not defined in environment variables.");
    process.exit(1);
  }

  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query(sql);
    const { rows } = await client.query(
      `SELECT p.proname AS name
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
       ORDER BY 1`,
    );
    console.log(`✅ Supabase API functions ready: ${rows.map((row) => row.name).join(", ")}`);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  run().catch((error) => {
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  });
}

module.exports = { readMigrationSql };
