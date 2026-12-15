// Export session id + cohort/app_mode/age/district of sessions created since --from, for filtering test data.
// อ่านอย่างเดียว (BEGIN READ ONLY) ผลลัพธ์เป็นข้อมูลรายคน เก็บนอก repo
// Usage: DATABASE_URL=... node export_sessions_cohort.cjs --from=2026-12-09T00:00:00Z --out=<dir>/sessions.json
const fs = require("fs");
const path = require("path");
const pg = require(path.resolve(__dirname, "../../../../node_modules/pg"));

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split(/=(.*)/s).slice(0, 2)));
if (!args.out || !args.from || !process.env.DATABASE_URL) {
  console.error("usage: DATABASE_URL=... node export_sessions_cohort.cjs --from=<ISO> --out=<file.json>");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000 });
(async () => {
  const c = await pool.connect();
  try {
    await c.query("BEGIN READ ONLY");
    const r = await c.query(
      "select id::text, cohort_code, app_mode, age_range, selected_district, created_at from sessions where created_at >= $1::timestamptz",
      [args.from],
    );
    await c.query("ROLLBACK");
    fs.writeFileSync(args.out, JSON.stringify(r.rows));
    const byCohort = {};
    for (const x of r.rows) byCohort[x.cohort_code || "(null)"] = (byCohort[x.cohort_code || "(null)"] || 0) + 1;
    console.log(`sessions: ${r.rowCount}`, JSON.stringify(byCohort));
  } finally {
    c.release();
    await pool.end();
  }
})().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
