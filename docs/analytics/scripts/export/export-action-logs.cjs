// Export raw rows from `action_logs` to a local CSV/JSON file for offline analysis.
//
// Usage:
//   node docs/analytics/scripts/export/export-action-logs.cjs [--from=2026-07-01] [--to=2026-07-19] [--event=tap_hotspot]
//                                                      [--session=<uuid>] [--format=csv|json] [--out=path/to/file] [--http]
const pg = require("pg");
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

// Search for .env or .env.local in project root or current working directory
const rootEnvPath = path.resolve(__dirname, '../../../../.env');
const rootEnvLocalPath = path.resolve(__dirname, '../../../../.env.local');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(rootEnvLocalPath)) {
  dotenv.config({ path: rootEnvLocalPath });
} else {
  dotenv.config();
}

function parseArgs(argv) {
  const args = {};
  for (const raw of argv) {
    const match = /^--([^=]+)(?:=(.*))?$/.exec(raw);
    if (match) args[match[1]] = match[2] === undefined ? true : match[2];
  }
  return args;
}

function csvEscape(value) {
  if (value === null || value === undefined) return "";
  let str;
  if (value instanceof Date) str = value.toISOString();
  else if (typeof value === "object") str = JSON.stringify(value);
  else str = String(value);
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function toCsv(rows) {
  if (rows.length === 0) return "";
  const columns = Object.keys(rows[0]);
  const header = "\uFEFF" + columns.join(",");
  const lines = rows.map((row) => columns.map((col) => csvEscape(row[col])).join(","));
  return [header, ...lines].join("\n");
}

function writeOutputFile(outPath, content) {
  const dir = path.dirname(outPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(outPath, content, "utf8");
}

async function exportViaHttp({ baseUrl, exportKey, args, format, outPath }) {
  const url = new URL("/api/analytics/export", baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  url.searchParams.set("dataset", "action_logs");
  url.searchParams.set("format", format);
  if (args.from) url.searchParams.set("from", args.from);
  if (args.to) url.searchParams.set("to", args.to);
  if (args.event) url.searchParams.set("event_name", args.event);
  if (args.session) url.searchParams.set("session_id", args.session);
  const appMode = args["app-mode"] || args.app_mode;
  if (appMode) url.searchParams.set("app_mode", appMode);
  const cohortCode = args["cohort-code"] || args.cohort_code;
  if (cohortCode) url.searchParams.set("cohort_code", cohortCode);

  console.log(`Fetching action_logs from ${url.origin}/api/analytics/export...`);
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${exportKey}`,
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status}: ${body || response.statusText}`);
  }

  if (format === "json") {
    const payload = await response.json();
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    writeOutputFile(outPath, JSON.stringify(rows, null, 2));
    console.log(`Exported ${rows.length} row(s) to ${outPath}`);
    return;
  }

  const csvText = await response.text();
  writeOutputFile(outPath, csvText);
  const trimmed = csvText.replace(/^\uFEFF/, "").trimEnd();
  const rowCount = trimmed ? Math.max(0, trimmed.split(/\r?\n/).length - 1) : 0;
  console.log(`Exported ${rowCount} row(s) to ${outPath}`);
}

async function run() {
  const args = parseArgs(process.argv.slice(2));

  for (const key of ["from", "to"]) {
    if (args[key] && Number.isNaN(new Date(args[key]).getTime())) {
      console.error(`Error: --${key} is not a valid date (${args[key]})`);
      process.exit(1);
    }
  }

  const format = args.format === "json" ? "json" : "csv";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = args.out || path.join(process.cwd(), `action-logs-export-${timestamp}.${format}`);

  const baseUrl = process.env.ANALYTICS_BASE_URL?.trim();
  const exportKey = process.env.ANALYTICS_EXPORT_KEY?.trim();
  const connectionString = process.env.DATABASE_URL?.trim();
  const forceHttp = Boolean(args.http);

  if (forceHttp && (!baseUrl || !exportKey)) {
    console.error("Error: ANALYTICS_BASE_URL and ANALYTICS_EXPORT_KEY must be set when --http is passed.");
    process.exit(1);
  }

  if (baseUrl && exportKey && (!connectionString || forceHttp)) {
    await exportViaHttp({ baseUrl, exportKey, args, format, outPath });
    return;
  }

  if (!connectionString) {
    console.error("Error: DATABASE_URL is not defined in environment variables.");
    process.exit(1);
  }

  const conditions = [];
  const params = [];
  if (args.from) {
    params.push(args.from);
    conditions.push(`created_at >= $${params.length}`);
  }
  if (args.to) {
    params.push(args.to);
    conditions.push(`created_at <= $${params.length}`);
  }
  if (args.event) {
    params.push(args.event);
    conditions.push(`event_name = $${params.length}`);
  }
  if (args.session) {
    params.push(args.session);
    conditions.push(`session_id = $${params.length}`);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 10000, max: 1 });

  try {
    console.log("Connecting to Supabase PostgreSQL database...");
    const result = await pool.query(
      `SELECT id, session_id, event_name, page_url, payload, created_at
       FROM action_logs
       ${whereClause}
       ORDER BY created_at ASC;`,
      params
    );

    const output = format === "json" ? JSON.stringify(result.rows, null, 2) : toCsv(result.rows);
    writeOutputFile(outPath, output);
    console.log(`Exported ${result.rows.length} row(s) to ${outPath}`);
  } finally {
    await pool.end();
  }
}

run().catch((error) => {
  console.error("Export failed:", error.message);
  process.exit(1);
});
