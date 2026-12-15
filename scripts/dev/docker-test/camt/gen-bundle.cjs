// Synthetic export folder in the format of `cloud-to-camt.cjs export`, sized as a multiple of the 9 Dec data
// (1,293 sessions, 116,004 action_logs, 256 submissions). Columns and reference rows are read from the local DB.
//   node gen-bundle.cjs OUT_DIR [SCALE]
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const { TABLES, SEED } = require("../../../db/cloud-to-camt.cjs");

const [out, scaleArg = "1"] = process.argv.slice(2);
const scale = Number(scaleArg);

function query(sql) {
  const stdout = cp.execFileSync(
    "docker",
    ["exec", "-i", "ageconnect-ml-db", "sh", "-c", 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U postgres -X -At -v ON_ERROR_STOP=1'],
    { input: sql, encoding: "utf8", maxBuffer: 1 << 26 },
  );
  return JSON.parse(stdout);
}

const columns = (table) =>
  query(`select jsonb_agg(column_name order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='${table}';`);
const seed = Object.fromEntries(
  SEED.map((t) => [t, { rows: query(`select coalesce(jsonb_agg(to_jsonb(r) - 'created_at' - 'updated_at'), '[]') from public.${t} r;`) }]),
);
const items = (set) => seed.self_assessment_items.rows.filter((r) => r.item_set === set).map((r) => r.item_id);

const at = (i) => new Date(Date.UTC(2026, 11, 9, 2) + i * 1000).toISOString();
const rows = Object.fromEntries(TABLES.map((t) => [t.name, []]));

const sessions = Math.round(1293 * scale);
for (let i = 0; i < sessions; i++) {
  rows.sessions.push({
    id: randomUUID(), age_range: "60-69", role: "elder", location_consent: true, selected_district: "เมืองลำพูน",
    selected_sub_district: "ในเมือง", gps_latitude: null, gps_longitude: null, user_agent: "Mozilla/5.0 (synthetic)",
    created_at: at(i), device_metadata: {}, app_mode: "research", cohort_code: `synthetic-${scaleArg}x`,
  });
}
const sid = (i) => rows.sessions[i % sessions].id;

for (let i = 0; i < Math.round(116004 * scale); i++) {
  rows.action_logs.push({
    id: randomUUID(), session_id: i % 1000 === 0 ? null : sid(i), event_name: "synthetic_event", page_url: "/lessons/lesson-1",
    payload: { lesson: "lesson-1", step: i % 20, note: "ข้อมูลสังเคราะห์".repeat(3) }, created_at: at(i % 20000),
  });
}
for (let i = 0; i < Math.round(128 * scale); i++) {
  for (const [phase, set] of [["pre", "sa-v2"], ["post", "sa-v2-post"]]) {
    const submission_uuid = randomUUID();
    rows.self_assessment_submissions.push({
      submission_uuid, session_id: sid(i), phase, item_set: set, started_at: null, submitted_at: at(i), received_at: at(i),
      app_mode: "research", app_version: "0.32.0", is_dev_skip: false, source: "client", source_log_id: null, client_meta: {},
    });
    items(set).forEach((item_id, n) =>
      rows.self_assessment_answers.push({ submission_uuid, item_set: set, item_id, value: 4, shown_position: n + 1 }),
    );
  }
}
for (let i = 0; i < Math.round(400 * scale); i++) {
  rows.lesson_progress.push({ session_id: sid(i), lesson_id: "lesson-1", video_completed_at: at(i), game_completed_at: null });
  rows.player_info.push({
    id: randomUUID(), created_at: at(i), name: `ผู้เล่น ${i}`, gid: "G1", score: i % 1000,
    player_uuid: randomUUID(), attempt_uuid: randomUUID(), session_id: sid(i), session_link: "exact",
  });
}

fs.mkdirSync(out, { recursive: true });
const manifest = { source: "synthetic", exclude_cohort: "zz-test-20261209", tables: {}, seed };
let bytes = 0;
for (const t of TABLES) {
  const body = rows[t.name].map((r) => JSON.stringify(r) + "\n").join("");
  bytes += Buffer.byteLength(body);
  fs.writeFileSync(path.join(out, `${t.name}.ndjson`), body);
  manifest.tables[t.name] = { rows: rows[t.name].length, columns: columns(t.name) };
}
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest));
console.log(`bundle ${scaleArg}x: ${sessions} sessions, ${rows.action_logs.length} action_logs, ${(bytes / 1e6).toFixed(1)} MB -> ${out}`);
