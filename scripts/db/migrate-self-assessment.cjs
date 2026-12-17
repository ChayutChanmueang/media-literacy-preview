// Create the research pre/post self-assessment tables, views and the sa-v1 / sa-v1-post / sa-v2 / sa-v2-post / sa-v3 / sa-v3-post / sa-v4 / sa-v4-post item seeds on an existing DB.
// Runs the "Research mode: pre/post self-assessment" block at the end of docs/supabase-schema.sql in one
// transaction; every statement is IF NOT EXISTS / CREATE OR REPLACE / ON CONFLICT DO NOTHING, so re-running is safe.
//
// Usage:
//   DATABASE_URL=postgres://... node scripts/db/migrate-self-assessment.cjs [--elderly] [--print]
//   --print   print the SQL instead of running it (e.g. to paste into Supabase Studio)
//   --elderly only what elderly_research_v1 adds to a 0.32.5 database; its printed form is docs/sql/elderly-research-v1.sql
const fs = require("fs");
const path = require("path");
const pg = require("pg");
require("dotenv").config();

const SCHEMA_PATH = path.join(__dirname, "..", "..", "docs", "supabase-schema.sql");
// \r? because a Windows checkout gives the schema file CRLF line endings
const BLOCK_START = /^-- =+\r?\n-- Research mode: pre\/post self-assessment\r?$/m;

function readMigrationSql(schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8")) {
  const match = BLOCK_START.exec(schemaSql);
  if (!match) throw new Error(`Self-assessment block not found in ${SCHEMA_PATH}`);
  return schemaSql.slice(match.index);
}

const ELDERLY_HEADER = `-- elderly_research_v1 on an existing database (US-CF-63, US-CF-62). Paste all of it into the Supabase SQL editor and run it
-- once, BEFORE deploying the app version that sends elderly_research_v1 answers. Running it again changes nothing.
--
-- Adds: tables elderly_self_assessment_submissions and elderly_self_assessment_answers (same columns as
--       self_assessment_submissions / self_assessment_answers), their views, two combined views, and question sets sa-v3, sa-v4.
-- Replaces: functions save_self_assessment_submission and get_self_assessment_status (the running 0.32.5 app keeps working).
-- Does not alter, move or delete anything in the existing tables.
-- Needs: the self_assessment_* tables already there (any database that 0.32.5 runs on).
--
-- No BEGIN/COMMIT here: the SQL editor runs the whole text as one transaction, and camt-portainer.cjs schema adds its own.
-- Generated from docs/supabase-schema.sql, do not edit by hand:
--   node scripts/db/migrate-self-assessment.cjs --elderly --print > docs/sql/elderly-research-v1.sql
`;
const ELDERLY_FOOTER = `-- Only the web server (service role) may call the functions
REVOKE ALL ON FUNCTION public.save_self_assessment_submission(jsonb), public.get_self_assessment_status(jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_self_assessment_submission(jsonb), public.get_self_assessment_status(jsonb)
    TO service_role;

NOTIFY pgrst, 'reload schema';
`;
const ELDERLY_CHECK = `-- Check: expect 9, 13, 0 the first time (the last number grows as people answer)
SELECT (SELECT count(*) FROM public.self_assessment_items WHERE item_set = 'sa-v4')      AS pre_questions,
       (SELECT count(*) FROM public.self_assessment_items WHERE item_set = 'sa-v4-post') AS post_questions,
       (SELECT count(*) FROM public.elderly_self_assessment_submissions)                 AS elderly_submissions;
`;

/** The marked parts of the schema only. `forPaste` adds the header and a check query. */
function readElderlySql(schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8"), { forPaste = true } = {}) {
  const parts = [...schemaSql.replace(/\r\n/g, "\n").matchAll(/^-- \[elderly_research_v1\] begin\n([\s\S]*?)^-- \[elderly_research_v1\] end$/gm)];
  if (!parts.length) throw new Error(`[elderly_research_v1] sections not found in ${SCHEMA_PATH}`);
  const body = [...parts.map((part) => part[1]), ELDERLY_FOOTER].join("\n");
  return forPaste ? [ELDERLY_HEADER, body, ELDERLY_CHECK].join("\n") : body;
}

async function run() {
  const elderly = process.argv.includes("--elderly");
  const print = process.argv.includes("--print");
  const sql = elderly ? readElderlySql(undefined, { forPaste: print }) : readMigrationSql();
  if (print) {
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
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    const { rows } = await client.query(
      `SELECT (SELECT count(*) FROM self_assessment_items WHERE item_set = 'sa-v4')::int AS items,
              (SELECT count(*) FROM self_assessment_items WHERE item_set = 'sa-v4-post')::int AS post_items,
              (SELECT count(*) FROM self_assessment_submissions)::int AS submissions,
              (SELECT count(*) FROM elderly_self_assessment_submissions)::int AS elderly`,
    );
    console.log(
      `✅ Self-assessment schema ready: sa-v4 (pre) has ${rows[0].items} items, sa-v4-post (post) has ` +
        `${rows[0].post_items}, ${rows[0].submissions} research and ${rows[0].elderly} elderly_research_v1 submission(s) stored.`,
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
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

module.exports = { readMigrationSql, readElderlySql };
