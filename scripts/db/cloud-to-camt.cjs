#!/usr/bin/env node
/**
 * Cloud -> CAMT data migration tool (research data only).
 *
 *   node scripts/db/cloud-to-camt.cjs plan                  # read Cloud, show what would move (no files, no writes)
 *   node scripts/db/cloud-to-camt.cjs export --out DIR      # read Cloud, write NDJSON + manifest.json (read-only on Cloud)
 *   node scripts/db/cloud-to-camt.cjs sql    --dir DIR      # turn an export into ONE .sql file to run inside the CAMT `db` container (psql)
 *   node scripts/db/cloud-to-camt.cjs sql    --dir DIR --studio [--max-mb 1.5]   # many small files to paste into Supabase Studio > SQL Editor
 *   node scripts/db/cloud-to-camt.cjs import --dir DIR      # dry-run against CAMT (needs a reachable DST URL), no writes
 *   node scripts/db/cloud-to-camt.cjs import --dir DIR --apply --confirm-backup   # write, in ONE transaction
 *   node scripts/db/cloud-to-camt.cjs verify --dir DIR      # compare CAMT row counts with manifest.json
 *
 * Source (Cloud): --src-env FILE (default .secrets/config/.env.camt-supa-cloud), reads DATABASE_URL.
 * Target (CAMT):  --dst-env FILE or env DST_DATABASE_URL. The DATABASE_URL in .env.camt-supa-salf uses the
 *                 Docker-internal host `db`, which is NOT reachable from outside; use an SSH/Portainer tunnel,
 *                 or use the `sql` mode and run the file inside the db container instead.
 *
 * Safety rules built in:
 *   - export/plan only SELECT on Cloud. Nothing is ever deleted or updated anywhere.
 *   - Test cohort (default zz-test-20261209, --exclude-cohort X) is never exported.
 *   - import refuses to run without --apply AND --confirm-backup, refuses a target that looks like Supabase Cloud
 *     or the same host as the source, runs in one transaction and ROLLBACKs if any count differs.
 *   - Re-runnable: rows that already exist in the target are skipped (ON CONFLICT DO NOTHING).
 *   - Passwords are never printed.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { Client } = require(path.join(process.cwd(), 'node_modules', 'pg'));

// ---------- table plan (parents before children) ----------
// where: SQL fragment on alias t, restricted to non-test sessions. {X} = excluded cohort placeholder ($1).
const OK_SESSION = `(t.session_id IS NULL OR EXISTS (SELECT 1 FROM public.sessions s WHERE s.id = t.session_id AND s.cohort_code IS DISTINCT FROM $1))`;
const REQ_SESSION = `EXISTS (SELECT 1 FROM public.sessions s WHERE s.id = t.session_id AND s.cohort_code IS DISTINCT FROM $1)`;
const TABLES = [
  { name: 'game_id', where: 'true', useCohort: false },
  { name: 'sessions', where: 't.cohort_code IS DISTINCT FROM $1', useCohort: true },
  { name: 'player_info', where: OK_SESSION, useCohort: true },
  { name: 'page_views', where: OK_SESSION, useCohort: true },
  { name: 'action_logs', where: OK_SESSION, useCohort: true },
  { name: 'lesson_progress', where: REQ_SESSION, useCohort: true },
  { name: 'quiz_attempts', where: REQ_SESSION, useCohort: true },
  { name: 'quiz_answers', where: `EXISTS (SELECT 1 FROM public.quiz_attempts a JOIN public.sessions s ON s.id = a.session_id WHERE a.id = t.attempt_id AND s.cohort_code IS DISTINCT FROM $1)`, useCohort: true },
  // research_track column: docs/sql/research-v2.sql must have run on both databases (the target check below stops otherwise)
  { name: 'self_assessment_submissions', where: REQ_SESSION, useCohort: true },
  { name: 'self_assessment_answers', where: `EXISTS (SELECT 1 FROM public.self_assessment_submissions b JOIN public.sessions s ON s.id = b.session_id WHERE b.submission_uuid = t.submission_uuid AND s.cohort_code IS DISTINCT FROM $1)`, useCohort: true },
  // elderly_research_v1 answers (docs/sql/elderly-research-v1.sql must have run on both databases)
  { name: 'elderly_self_assessment_submissions', where: REQ_SESSION, useCohort: true },
  { name: 'elderly_self_assessment_answers', where: `EXISTS (SELECT 1 FROM public.elderly_self_assessment_submissions b JOIN public.sessions s ON s.id = b.session_id WHERE b.submission_uuid = t.submission_uuid AND s.cohort_code IS DISTINCT FROM $1)`, useCohort: true },
];
// Seed/reference tables: not copied, only compared (must already exist and match on the target).
const SEED = ['self_assessment_item_sets', 'self_assessment_items', 'quiz_questions', 'quiz_options'];

// ---------- helpers ----------
function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x.startsWith('--')) {
      const k = x.slice(2);
      const nxt = argv[i + 1];
      if (nxt === undefined || nxt.startsWith('--')) a[k] = true; else { a[k] = nxt; i++; }
    } else a._.push(x);
  }
  return a;
}
function readEnvFile(f) {
  const env = {};
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return env;
}
function describe(url) { const u = new URL(url); return `${u.hostname}:${u.port || '5432'}${u.pathname} (user ${u.username})`; }
function hostOf(url) { return new URL(url).hostname; }
function mkClient(url) {
  const h = hostOf(url);
  const ssl = /supabase\.(co|com)$/.test(h) || process.env.PGSSL === '1' ? { rejectUnauthorized: false } : undefined;
  return new Client({ connectionString: url, ssl, connectionTimeoutMillis: 20000 });
}
const q = (n) => `"${String(n).replace(/"/g, '""')}"`;
const log = (...x) => console.log(...x);
const die = (m) => { console.error('ERROR:', m); process.exit(1); };

async function insertableColumns(c, table) {
  const r = await c.query(
    `SELECT column_name, is_generated, identity_generation, is_nullable, column_default
       FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [table]);
  return r.rows;
}
const TS_KEYS = ['created_at', 'updated_at'];
async function seedRows(c, table) {
  const r = await c.query(`SELECT to_jsonb(t) AS j FROM public.${q(table)} t`);
  const rows = r.rows.map((x) => { const o = { ...x.j }; for (const k of TS_KEYS) delete o[k]; return o; });
  const stable = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  return rows.sort((a, b) => (stable(a) < stable(b) ? -1 : 1));
}
function seedDiff(src, dst) {
  const key = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  const a = new Set(src.map(key)), b = new Set(dst.map(key));
  return { onlySource: src.filter((o) => !b.has(key(o))), onlyTarget: dst.filter((o) => !a.has(key(o))) };
}
async function countWhere(c, t, cohort) {
  const sql = `SELECT count(*)::bigint n FROM public.${q(t.name)} t WHERE ${t.where}`;
  const r = await c.query(sql, t.useCohort ? [cohort] : []);
  return Number(r.rows[0].n);
}

// ---------- commands ----------
async function srcClient(args) {
  const f = args['src-env'] || '.secrets/config/.env.camt-supa-cloud';
  if (!fs.existsSync(f)) die(`source env file not found: ${f}`);
  const url = readEnvFile(f).DATABASE_URL;
  if (!url) die(`DATABASE_URL missing in ${f}`);
  const c = mkClient(url);
  await c.connect();
  await c.query('SET default_transaction_read_only = on'); // belt and braces: this session cannot write
  log('source :', describe(url), '(read-only session)');
  return { c, url };
}
function dstUrl(args) {
  if (args['dst-env']) { const u = readEnvFile(args['dst-env']).DATABASE_URL; if (!u) die('DATABASE_URL missing in --dst-env'); return u; }
  if (process.env.DST_DATABASE_URL) return process.env.DST_DATABASE_URL;
  die('no target: pass --dst-env FILE or set DST_DATABASE_URL');
}

async function cmdPlan(args) {
  const cohort = args['exclude-cohort'] || 'zz-test-20261209';
  const { c } = await srcClient(args);
  try {
    log(`exclude cohort: ${cohort}\n`);
    for (const t of TABLES) {
      const total = Number((await c.query(`SELECT count(*)::bigint n FROM public.${q(t.name)}`)).rows[0].n);
      const mv = await countWhere(c, t, cohort);
      log(`${t.name.padEnd(30)} total ${String(total).padStart(8)}  to-move ${String(mv).padStart(8)}  skipped ${String(total - mv).padStart(7)}`);
    }
    for (const s of SEED) log(`${s.padEnd(30)} seed (compare only) rows ${(await c.query(`SELECT count(*)::int n FROM public.${q(s)}`)).rows[0].n}`);
    const nul = await c.query(`SELECT count(*)::int n FROM public.action_logs WHERE session_id IS NULL`);
    log(`\nnote: action_logs with NULL session_id = ${nul.rows[0].n} (included; cannot be attributed to the test cohort)`);
  } finally { await c.end(); }
}

async function cmdExport(args) {
  const cohort = args['exclude-cohort'] || 'zz-test-20261209';
  const out = args.out; if (!out || out === true) die('--out DIR required');
  if (fs.existsSync(out) && fs.readdirSync(out).length) die(`${out} is not empty`);
  fs.mkdirSync(out, { recursive: true, mode: 0o700 });
  const { c, url } = await srcClient(args);
  const manifest = { created_at: new Date().toISOString(), source: describe(url).replace(/ \(user.*$/, ''), exclude_cohort: cohort, tables: {}, seed: {} };
  try {
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); // one consistent snapshot for all tables
    for (const t of TABLES) {
      const cols = await insertableColumns(c, t.name);
      const r = await c.query(`SELECT to_jsonb(t) AS j FROM public.${q(t.name)} t WHERE ${t.where}`, t.useCohort ? [cohort] : []);
      const file = path.join(out, `${t.name}.ndjson`);
      fs.writeFileSync(file, r.rows.map((x) => JSON.stringify(x.j)).join('\n') + (r.rows.length ? '\n' : ''), { mode: 0o600 });
      manifest.tables[t.name] = { rows: r.rowCount, columns: cols.map((x) => x.column_name) };
      log(`exported ${t.name.padEnd(30)} ${String(r.rowCount).padStart(8)} rows`);
    }
    for (const s of SEED) manifest.seed[s] = { rows: await seedRows(c, s) };
    await c.query('COMMIT');
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
    log(`\nDone. ${out}/manifest.json written. The folder contains participant data: keep it OUT of git and delete it after verification.`);
  } finally { await c.end(); }
}

function loadDir(dir) {
  const mf = path.join(dir, 'manifest.json');
  if (!fs.existsSync(mf)) die(`manifest.json not found in ${dir}`);
  const manifest = JSON.parse(fs.readFileSync(mf, 'utf8'));
  const data = {};
  for (const t of TABLES) {
    const f = path.join(dir, `${t.name}.ndjson`);
    const txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '';
    data[t.name] = txt ? txt.split('\n').map((l) => JSON.parse(l)) : [];
    if (data[t.name].length !== manifest.tables[t.name].rows) die(`${t.name}: file has ${data[t.name].length} rows, manifest says ${manifest.tables[t.name].rows}`);
  }
  return { manifest, data };
}
const BATCH = 500;
function* batches(rows) { for (let i = 0; i < rows.length; i += BATCH) yield rows.slice(i, i + BATCH); }

function sqlStudio(dir, manifest, data, maxMb) {
  // Supabase Studio SQL Editor: no psql meta-commands, many small files, each atomic and idempotent
  // (ON CONFLICT DO NOTHING) so a file can be re-run safely. Run them in numeric order.
  const outDir = path.join(dir, 'studio-sql');
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const limit = Math.max(0.1, Number(maxMb) || 1.5) * 1e6;
  let n = 0, written = [];
  const flush = (table, part, stmts) => {
    if (!stmts.length) return;
    n++;
    const name = `${String(n).padStart(3, '0')}-${table}-p${part}.sql`;
    fs.writeFileSync(path.join(outDir, name), `-- ${table} part ${part}\n` + stmts.join('\n') + '\n', { mode: 0o600 });
    written.push(name);
  };
  for (const t of TABLES) {
    const colList = manifest.tables[t.name].columns.map(q).join(', ');
    let cur = [], size = 0, part = 1;
    for (const b of batches(data[t.name])) {
      const tag = `j${Math.random().toString(36).slice(2, 8)}`;
      const st = `INSERT INTO public.${q(t.name)} (${colList}) SELECT ${colList} FROM jsonb_populate_recordset(NULL::public.${q(t.name)}, $${tag}$${JSON.stringify(b)}$${tag}$::jsonb) ON CONFLICT DO NOTHING;`;
      if (size + st.length > limit && cur.length) { flush(t.name, part++, cur); cur = []; size = 0; }
      cur.push(st); size += st.length;
    }
    flush(t.name, part, cur);
  }
  const coh = manifest.exclude_cohort.replace(/'/g, "''");
  const rows = TABLES.map((t) => {
    const where = t.where.replace(/\$1/g, `'${coh}'`);
    return `SELECT '${t.name}' AS table_name, ${manifest.tables[t.name].rows} AS expected, (SELECT count(*) FROM public.${q(t.name)} t WHERE ${where}) AS actual`;
  }).join('\nUNION ALL\n');
  n++;
  const vname = `${String(n).padStart(3, '0')}-verify.sql`;
  fs.writeFileSync(path.join(outDir, vname), `-- every row must show ok = true\nSELECT *, actual >= expected AS ok FROM (\n${rows}\n) x;\n`, { mode: 0o600 });
  written.push(vname);
  const seq = TABLES.filter((t) => ['action_logs'].includes(t.name)).map((t) => t.name);
  log(`wrote ${written.length} files in ${outDir} (each <= ~${(limit / 1e6).toFixed(1)} MB)`);
  log('Studio > SQL Editor: open each file in order, paste, Run. Last file (verify) must show ok = true for all rows.');
  void seq;
}

async function cmdSql(args) {
  const dir = args.dir; if (!dir || dir === true) die('--dir DIR required');
  const { manifest, data } = loadDir(dir);
  if (args.studio) return sqlStudio(dir, manifest, data, args['max-mb']);
  const outFile = args.out && args.out !== true ? args.out : path.join(dir, 'import-camt.sql');
  const lines = [
    '-- Cloud -> CAMT import. Generated by scripts/db/cloud-to-camt.cjs. Contains participant data: do not commit.',
    '-- Run inside the CAMT db container:  psql -U postgres -d postgres -v ON_ERROR_STOP=1 -1 -f import-camt.sql',
    '\\set ON_ERROR_STOP on',
    'BEGIN;',
    "SELECT set_config('app.exclude_cohort', " + `'${manifest.exclude_cohort.replace(/'/g, "''")}'` + ', false);',
  ];
  // seed check inside SQL (there is no JS on the target in this mode): rows must match, ignoring created_at/updated_at
  for (const sd of SEED) {
    const needed = sd.startsWith('quiz_') ? manifest.tables.quiz_answers.rows > 0 : true;
    if (!needed) { lines.push(`-- seed ${sd}: not checked (no migrated quiz_answers reference it)`); continue; }
    const exp = `SELECT e FROM jsonb_array_elements($j$${JSON.stringify(manifest.seed[sd].rows)}$j$::jsonb) e`;
    const act = `SELECT to_jsonb(t) - 'created_at' - 'updated_at' FROM public.${q(sd)} t`;
    lines.push(`DO $chk$ BEGIN IF EXISTS ((${exp}) EXCEPT (${act})) OR EXISTS ((${act}) EXCEPT (${exp})) THEN RAISE EXCEPTION 'seed table ${sd} differs between Cloud and target'; END IF; END $chk$;`);
  }
  for (const t of TABLES) {
    const cols = manifest.tables[t.name].columns;
    const colList = cols.map(q).join(', ');
    for (const b of batches(data[t.name])) {
      const tag = `j${Math.random().toString(36).slice(2, 8)}`;
      lines.push(`INSERT INTO public.${q(t.name)} (${colList}) SELECT ${colList} FROM jsonb_populate_recordset(NULL::public.${q(t.name)}, $${tag}$${JSON.stringify(b)}$${tag}$::jsonb) ON CONFLICT DO NOTHING;`);
    }
  }
  lines.push('-- checks: abort the whole transaction when a count is lower than the export');
  for (const t of TABLES) {
    const exp = manifest.tables[t.name].rows;
    const where = t.where.replace(/\$1/g, `current_setting('app.exclude_cohort')`);
    lines.push(`DO $$ BEGIN IF (SELECT count(*) FROM public.${q(t.name)} t WHERE ${where}) < ${exp} THEN RAISE EXCEPTION '${t.name}: fewer than ${exp} rows after import'; END IF; END $$;`);
  }
  const names = TABLES.map((t) => `'${t.name}'`).join(',');
  lines.push(`DO $seq$ DECLARE r record; BEGIN FOR r IN SELECT c.table_name t, c.column_name col, pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) sq FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name = ANY(ARRAY[${names}]) LOOP IF r.sq IS NOT NULL THEN EXECUTE format('SELECT setval(%L, GREATEST((SELECT COALESCE(max(%I),1) FROM public.%I),1))', r.sq, r.col, r.t); END IF; END LOOP; END $seq$;`);
  lines.push(args.rollback ? 'ROLLBACK; -- dry run: nothing is kept' : 'COMMIT;');
  fs.writeFileSync(outFile, lines.join('\n') + '\n', { mode: 0o600 });
  log(`wrote ${outFile} (${(fs.statSync(outFile).size / 1e6).toFixed(1)} MB)`);
  log('Run inside the CAMT db container, after a backup. Everything is one transaction: any failure rolls back.');
}

async function cmdImport(args) {
  const dir = args.dir; if (!dir || dir === true) die('--dir DIR required');
  const apply = !!args.apply;
  if (apply && !args['confirm-backup']) die('--apply needs --confirm-backup (you confirm the CAMT database has a fresh backup)');
  const url = dstUrl(args);
  const host = hostOf(url);
  if (/supabase\.(co|com)$/.test(host)) die('target looks like Supabase Cloud; refusing');
  const { manifest, data } = loadDir(dir);
  const srcHost = (manifest.source || '').split(':')[0];
  if (srcHost && srcHost === host) die('target host equals source host; refusing');
  const c = mkClient(url);
  await c.connect();
  log('target :', describe(url), apply ? '(WRITE mode)' : '(dry run, rolled back)');
  try {
    // schema checks
    for (const t of TABLES) {
      const dcols = await insertableColumns(c, t.name);
      if (!dcols.length) die(`target is missing table public.${t.name} (apply docs/supabase-schema.sql first)`);
      const dn = new Set(dcols.map((x) => x.column_name));
      const missing = manifest.tables[t.name].columns.filter((x) => !dn.has(x));
      if (missing.length) die(`${t.name}: target lacks columns ${missing.join(', ')} (data would be lost)`);
    }
    for (const s of SEED) {
      const d = seedDiff(manifest.seed[s].rows, await seedRows(c, s));
      const same = !d.onlySource.length && !d.onlyTarget.length;
      log(`seed ${s.padEnd(28)} ${same ? 'identical' : `DIFFERENT: ${d.onlySource.length} only on Cloud, ${d.onlyTarget.length} only on target`}`);
      if (!same) {
        for (const o of d.onlySource.slice(0, 3)) log('   cloud :', JSON.stringify(o).slice(0, 220));
        for (const o of d.onlyTarget.slice(0, 3)) log('   target:', JSON.stringify(o).slice(0, 220));
        const needed = s.startsWith('quiz_') ? manifest.tables.quiz_answers.rows > 0 : true;
        if (needed) die(`seed table ${s} differs between Cloud and target; fix the target seed first (answers reference it)`);
        log(`   warning: ${s} differs but no migrated rows reference it (quiz_answers = 0); continuing`);
      }
    }
    await c.query('BEGIN');
    const added = {};
    for (const t of TABLES) {
      const cols = manifest.tables[t.name].columns;
      const colList = cols.map(q).join(', ');
      let ins = 0;
      for (const b of batches(data[t.name])) {
        const r = await c.query(
          `INSERT INTO public.${q(t.name)} (${colList}) SELECT ${colList} FROM jsonb_populate_recordset(NULL::public.${q(t.name)}, $1::jsonb) ON CONFLICT DO NOTHING`,
          [JSON.stringify(b)]);
        ins += r.rowCount;
      }
      added[t.name] = ins;
      log(`${t.name.padEnd(30)} inserted ${String(ins).padStart(8)} / ${String(data[t.name].length).padStart(8)} (rest already present)`);
    }
    // sequences for serial/identity columns
    const seqs = await c.query(`SELECT c.table_name, c.column_name, pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) seq
                                  FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name = ANY($1)`, [TABLES.map((t) => t.name)]);
    for (const s of seqs.rows) if (s.seq) await c.query(`SELECT setval($1, GREATEST((SELECT COALESCE(max(${q(s.column_name)}),1) FROM public.${q(s.table_name)}),1))`, [s.seq]);
    // verify counts (non-test rows only, same filter as export)
    let bad = 0;
    for (const t of TABLES) {
      const n = await countWhere(c, t, manifest.exclude_cohort);
      const exp = manifest.tables[t.name].rows;
      const ok = n >= exp;
      if (!ok) bad++;
      log(`verify ${t.name.padEnd(30)} target ${String(n).padStart(8)}  expected >= ${String(exp).padStart(8)}  ${ok ? 'OK' : 'MISSING'}`);
    }
    if (bad || !apply) { await c.query('ROLLBACK'); log(bad ? '\nROLLED BACK: counts do not match.' : '\nDry run finished, nothing written.'); process.exitCode = bad ? 2 : 0; }
    else { await c.query('COMMIT'); log('\nCOMMITTED. Next: node scripts/db/cloud-to-camt.cjs verify --dir ' + dir + ' and the checks in docs/wiki/deploy-camt/cloud-to-camt-migration.md section 5.'); }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    die(`${e.message} (rolled back)`);
  } finally { await c.end().catch(() => {}); }
}

async function cmdVerify(args) {
  const dir = args.dir; if (!dir || dir === true) die('--dir DIR required');
  const { manifest } = loadDir(dir);
  const c = mkClient(dstUrl(args)); await c.connect();
  let bad = 0;
  try {
    for (const t of TABLES) {
      const n = await countWhere(c, t, manifest.exclude_cohort);
      const exp = manifest.tables[t.name].rows;
      if (n < exp) bad++;
      log(`${t.name.padEnd(30)} target ${String(n).padStart(8)}  export ${String(exp).padStart(8)}  ${n >= exp ? 'OK' : 'MISSING'}`);
    }
  } finally { await c.end(); }
  process.exitCode = bad ? 2 : 0;
}

module.exports = { TABLES, SEED, readEnvFile, parseArgs, q };
if (require.main === module) (async () => {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  const map = { plan: cmdPlan, export: cmdExport, sql: cmdSql, import: cmdImport, verify: cmdVerify };
  if (!map[cmd]) { log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^#!.*\n/, '')); process.exit(cmd ? 1 : 0); }
  await map[cmd](args);
})().catch((e) => die(e.message));
