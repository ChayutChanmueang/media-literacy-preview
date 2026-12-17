#!/usr/bin/env node
/**
 * Run the Cloud -> CAMT import INSIDE the CAMT `db` container through the Portainer API.
 * No DNS change, no published port, no Studio. Needs a Portainer API key allowed to exec into containers, and
 * either the CMU VPN SOCKS proxy (cmu-vpn-proxy -> 127.0.0.1:1080) or --no-proxy on a network that reaches Portainer.
 *
 *   node scripts/db/camt-portainer.cjs check                      # read-only: find db container, psql works, row counts now
 *   node scripts/db/camt-portainer.cjs stack                      # read-only: app stack settings (variable names, never values)
 *   node scripts/db/camt-portainer.cjs apply --dir DIR            # DRY RUN: whole import inside a transaction, then ROLLBACK
 *   node scripts/db/camt-portainer.cjs apply --dir DIR --commit   # backup (pg_dump) -> import -> verify; one transaction
 *   node scripts/db/camt-portainer.cjs verify --dir DIR           # compare CAMT counts with DIR/manifest.json
 *   node scripts/db/camt-portainer.cjs backup [--out FILE]        # pg_dump of the CAMT database, downloaded locally
 *   node scripts/db/camt-portainer.cjs schema --file F.sql          # DRY RUN a schema file (e.g. docs/sql/admin-data.sql)
 *   node scripts/db/camt-portainer.cjs schema --file F.sql --commit # backup -> apply in one transaction
 *
 * DIR comes from:  node scripts/db/cloud-to-camt.cjs export --out DIR
 * Options: --env FILE (default .secrets/config/.env.gitlab-pipeline: PORTAINER_URL, PORTAINER_API_KEY, PORTAINER_ENDPOINT_ID)
 *          --proxy host:port (default 127.0.0.1:1080)   --no-proxy (connect directly)   --endpoint ID   --stack NAME (default ageconnect-supabase-318)
 *          --container NAME (skip stack lookup)   --db-user postgres   --db-name postgres   --pg-pass-env POSTGRES_PASSWORD
 *          --local  (talk to the local Docker socket instead of Portainer; for testing the tool)
 *          --skip-backup --confirm-backup (commit without a fresh backup; you confirm one exists)
 *
 * The database password is read INSIDE the container from its own environment; it never passes through this machine.
 * The import file is deleted from the container when the run ends (it holds participant data), also on failure.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const { TABLES, readEnvFile, parseArgs, q } = require('./cloud-to-camt.cjs');

const die = (m) => { console.error('ERROR:', m); process.exit(1); };
const log = (...x) => console.log(...x);
const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'camt-portainer-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));

// ---------- transport: curl (supports the SOCKS5 proxy of the VPN) ----------
let base, extra;
function setup() {
  if (args.local) { base = 'http://localhost'; extra = ['unix-socket = "/var/run/docker.sock"']; return; }
  const f = args.env && args.env !== true ? args.env : '.secrets/config/.env.gitlab-pipeline';
  if (!fs.existsSync(f)) die(`env file not found: ${f}`);
  const e = readEnvFile(f);
  if (!e.PORTAINER_URL || !e.PORTAINER_API_KEY) die(`PORTAINER_URL / PORTAINER_API_KEY missing in ${f}`);
  const proxy = args.proxy && args.proxy !== true ? args.proxy : '127.0.0.1:1080';
  base = e.PORTAINER_URL.replace(/\/+$/, '');
  extra = [`header = "X-API-Key: ${e.PORTAINER_API_KEY}"`, ...(args['no-proxy'] ? [] : [`proxy = "socks5h://${proxy}"`])];
  setup.stackId = e.PORTAINER_STACK_ID;
  if (args.insecure) extra.push('insecure');
  setup.endpoint = args.endpoint && args.endpoint !== true ? args.endpoint : e.PORTAINER_ENDPOINT_ID;
}
// curl reads backslashes in its config file as escapes, so Windows paths must use forward slashes.
const slashes = (p) => p.replace(/\\/g, '/');
function curl(method, url, { body, bodyFile, out, type } = {}) {
  // config comes on stdin so the API key never appears in `ps`
  const outFile = out || path.join(TMP, `r${Math.random().toString(36).slice(2)}`);
  const lines = [`url = "${url}"`, `request = "${method}"`, `output = "${slashes(outFile)}"`, 'silent', 'show-error', 'max-time = 600', 'write-out = "%{http_code}"', ...extra];
  if (body !== undefined) { const bf = path.join(TMP, `b${Math.random().toString(36).slice(2)}`); fs.writeFileSync(bf, JSON.stringify(body)); lines.push(`data-binary = "@${slashes(bf)}"`, 'header = "Content-Type: application/json"'); }
  if (bodyFile) lines.push(`data-binary = "@${slashes(bodyFile)}"`, `header = "Content-Type: ${type || 'application/octet-stream'}"`);
  const r = cp.spawnSync('curl', ['-K', '-'], { input: lines.join('\n'), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) die(`curl failed (${r.status}): ${(r.stderr || '').replace(/X-API-Key[^\n]*/g, '').trim().slice(0, 300)} ${args.local ? '' : '— is the VPN proxy up on ' + (args.proxy || '127.0.0.1:1080') + '? (or use --no-proxy)'}`);
  const code = Number(r.stdout.trim());
  return { code, file: outFile, text: () => fs.readFileSync(outFile, 'utf8'), buf: () => fs.readFileSync(outFile) };
}
async function endpointId() {
  if (args.local) return null;
  if (setup.endpoint) return setup.endpoint;
  const r = curl('GET', `${base}/api/endpoints`);
  if (r.code !== 200) die(`GET /api/endpoints -> HTTP ${r.code} (check the API key)`);
  const list = JSON.parse(r.text());
  if (list.length !== 1) die(`${list.length} Portainer endpoints; pass --endpoint ID (${list.map((x) => x.Id + '=' + x.Name).join(', ')})`);
  log(`endpoint: ${list[0].Id} (${list[0].Name})`);
  return list[0].Id;
}
let dockerBase;
async function docker() {
  if (dockerBase) return dockerBase;
  dockerBase = args.local ? base : `${base}/api/endpoints/${await endpointId()}/docker`;
  return dockerBase;
}
async function api(method, p, opt) { return curl(method, (await docker()) + p, opt); }

// ---------- docker helpers ----------
async function findContainer() {
  let r;
  if (args.container && args.container !== true) r = await api('GET', `/containers/${encodeURIComponent(args.container)}/json`);
  else {
    const stack = args.stack && args.stack !== true ? args.stack : 'ageconnect-supabase-318';
    const f = encodeURIComponent(JSON.stringify({ label: [`com.docker.compose.project=${stack}`, 'com.docker.compose.service=db'] }));
    const l = await api('GET', `/containers/json?filters=${f}`);
    if (l.code !== 200) die(`list containers -> HTTP ${l.code}`);
    const arr = JSON.parse(l.text());
    if (arr.length !== 1) die(`expected exactly 1 db container in stack ${stack}, found ${arr.length}; use --container NAME`);
    r = await api('GET', `/containers/${arr[0].Id}/json`);
  }
  if (r.code !== 200) die(`inspect container -> HTTP ${r.code}`);
  const c = JSON.parse(r.text());
  if (!c.State.Running) die(`container ${c.Name} is not running`);
  return { id: c.Id, name: c.Name.replace(/^\//, ''), image: c.Config.Image };
}
function readTar(buf) { // first regular file of a tar stream
  const size = parseInt(buf.subarray(124, 136).toString().replace(/\0.*$/, '').trim() || '0', 8);
  return buf.subarray(512, 512 + size);
}
async function putFile(id, localFile, nameInContainer) {
  await run(id, 'true', 'init'); // creates /tmp/ml-mig (the archive API needs the target directory to exist)
  const stage = path.join(TMP, 'stage'); fs.mkdirSync(stage, { recursive: true });
  fs.copyFileSync(localFile, path.join(stage, nameInContainer));
  const tgz = path.join(TMP, 'up.tgz');
  // Relative names: some tar builds read "C:..." as a remote host.
  const t = cp.spawnSync('tar', ['-czf', '../up.tgz', nameInContainer], { cwd: stage });
  if (t.status !== 0) die('tar failed');
  const r = await api('PUT', `/containers/${id}/archive?path=${encodeURIComponent('/tmp/ml-mig')}`, { bodyFile: tgz, type: 'application/x-tar' });
  if (r.code !== 200) die(`upload -> HTTP ${r.code}: ${r.text().slice(0, 200)}`);
  fs.rmSync(stage, { recursive: true, force: true });
}
async function getFile(id, remote) {
  const r = await api('GET', `/containers/${id}/archive?path=${encodeURIComponent(remote)}`);
  if (r.code !== 200) return null;
  return readTar(r.buf());
}
/** Run a shell snippet in the container detached (no stream hijacking); returns {rc, out}. */
async function run(id, snippet, label) {
  const job = `/tmp/ml-mig/${label}`;
  const wrapped = `mkdir -p /tmp/ml-mig; ( ${snippet} ) > ${job}.out 2>&1; echo $? > ${job}.rc`;
  const c = await api('POST', `/containers/${id}/exec`, { body: { AttachStdout: false, AttachStderr: false, Cmd: ['sh', '-c', wrapped] } });
  if (c.code !== 201) die(`exec create -> HTTP ${c.code}: ${c.text().slice(0, 200)} (the API key may not be allowed to exec)`);
  const eid = JSON.parse(c.text()).Id;
  const s = await api('POST', `/exec/${eid}/start`, { body: { Detach: true, Tty: false } });
  if (s.code !== 200) die(`exec start -> HTTP ${s.code}: ${s.text().slice(0, 200)}`);
  for (let i = 0; i < 1800; i++) {
    const st = JSON.parse((await api('GET', `/exec/${eid}/json`)).text());
    if (!st.Running) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  const rc = (await getFile(id, `${job}.rc`)) || Buffer.from('?');
  const out = (await getFile(id, `${job}.out`)) || Buffer.from('');
  return { rc: rc.toString().trim(), out: out.toString() };
}
const PG = () => {
  const user = args['db-user'] && args['db-user'] !== true ? args['db-user'] : 'postgres';
  const db = args['db-name'] && args['db-name'] !== true ? args['db-name'] : 'postgres';
  const pw = args['pg-pass-env'] && args['pg-pass-env'] !== true ? args['pg-pass-env'] : 'POSTGRES_PASSWORD';
  return { env: `export PGPASSWORD="$${pw}"`, conn: `-h 127.0.0.1 -U ${user} -d ${db}` };
};
const tail = (s, n = 40) => s.split('\n').slice(-n).join('\n');

// ---------- commands ----------
async function cleanup(id) { await run(id, 'rm -rf /tmp/ml-mig/*.sql /tmp/ml-mig/*.dump /tmp/ml-mig/*.tgz', 'clean').catch(() => {}); await run(id, 'rm -rf /tmp/ml-mig', 'clean2').catch(() => {}); }

/** What the app stack is configured with. Values stay on the server: they include the service role key. */
function cmdStack() {
  const id = args['stack-id'] && args['stack-id'] !== true ? args['stack-id'] : setup.stackId;
  if (!id) die('PORTAINER_STACK_ID missing; pass --stack-id ID');
  const get = (p) => {
    const r = curl('GET', `${base}/api/stacks/${id}${p}`);
    if (r.code !== 200) die(`GET /api/stacks/${id}${p} -> HTTP ${r.code}`);
    return JSON.parse(r.text());
  };
  const stack = get('');
  const file = get('/file').StackFileContent;
  const env = new Map((stack.Env || []).map((e) => [e.name, e.value]));
  log(`stack ${id}: ${stack.Name}`);
  log(`variables set: ${[...env].filter(([, v]) => v).map(([k]) => k).sort().join(', ') || '(none)'}`);
  for (const name of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'DATABASE_URL', 'MONITOR_API_TOKEN', 'ADMIN_EDITOR_EMAILS']) {
    log(`${name.padEnd(32)} compose passes it: ${new RegExp(`^\\s*-?\\s*${name}\\s*[=:]`, 'm').test(file) ? 'yes' : 'NO '}   variable has a value: ${env.get(name) ? 'yes' : 'no'}`);
  }
  log(`network supabase_default in compose: ${/supabase_default/.test(file) ? 'yes' : 'NO'}`);
}

async function cmdCheck(c) {
  const { env, conn } = PG();
  const r = await run(c.id, `${env}; psql ${conn} -X -At -v ON_ERROR_STOP=1 -c "select current_database(), split_part(version(),' ',2)" -c "select 'sessions', count(*), count(*) filter (where cohort_code = 'zz-test-20261209') from public.sessions" -c "select 'action_logs', count(*) from public.action_logs" -c "select 'submissions', count(*) from public.self_assessment_submissions" -c "select 'elderly submissions', count(*) from public.elderly_self_assessment_submissions"`, 'check');
  log(`container: ${c.name} (${c.image})`);
  log(r.rc === '0' ? r.out.trim() : `psql failed (rc ${r.rc}):\n${tail(r.out, 15)}`);
  await cleanup(c.id);
  if (r.rc !== '0') process.exit(1);
}
async function doBackup(c, outFile) {
  const { env, conn } = PG();
  log('backup: pg_dump inside the container ...');
  const r = await run(c.id, `${env}; pg_dump ${conn} -Fc -f /tmp/ml-mig/backup.dump && ls -l /tmp/ml-mig/backup.dump`, 'backup');
  if (r.rc !== '0') { await cleanup(c.id); die(`pg_dump failed (rc ${r.rc}): ${tail(r.out, 10)}`); }
  const tarRes = await api('GET', `/containers/${c.id}/archive?path=${encodeURIComponent('/tmp/ml-mig/backup.dump')}`);
  if (tarRes.code !== 200) die(`download backup -> HTTP ${tarRes.code}`);
  const data = readTar(tarRes.buf());
  if (data.length < 1024 || data.subarray(0, 5).toString() !== 'PGDMP') die('downloaded backup is not a valid pg_dump custom archive');
  fs.mkdirSync(path.dirname(outFile), { recursive: true, mode: 0o700 });
  fs.writeFileSync(outFile, data, { mode: 0o600 });
  log(`backup saved: ${outFile} (${(data.length / 1e6).toFixed(1)} MB, header PGDMP ok). Keep it outside git.`);
}
function verifySql(manifest) {
  const coh = manifest.exclude_cohort.replace(/'/g, "''");
  const rows = TABLES.map((t) => `SELECT '${t.name}' AS t, ${manifest.tables[t.name].rows} AS expected, (SELECT count(*) FROM public.${q(t.name)} t WHERE ${t.where.replace(/\$1/g, `'${coh}'`)}) AS actual`).join(' UNION ALL ');
  return `SELECT t, expected, actual, actual >= expected AS ok FROM (${rows}) x;\n`;
}
async function cmdVerify(c, dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const f = path.join(TMP, 'verify.sql'); fs.writeFileSync(f, verifySql(manifest));
  await putFile(c.id, f, 'verify.sql');
  const { env, conn } = PG();
  const r = await run(c.id, `${env}; psql ${conn} -X -At -F ' | ' -v ON_ERROR_STOP=1 -f /tmp/ml-mig/verify.sql`, 'verify');
  await cleanup(c.id);
  if (r.rc !== '0') die(`verify failed: ${tail(r.out, 10)}`);
  log('table | expected | actual | ok\n' + r.out.trim());
  if (/\| f$/m.test(r.out)) { log('\nSOME TABLES ARE SHORT.'); process.exitCode = 2; } else log('\nAll tables present.');
}
/** Apply a schema file in one transaction. The file must not contain its own BEGIN/COMMIT. */
async function cmdSchema(c, file) {
  const commit = !!args.commit;
  if (commit && args['skip-backup'] && !args['confirm-backup']) die('--skip-backup needs --confirm-backup (you confirm a fresh backup exists)');
  const body = fs.readFileSync(file, 'utf8');
  if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im.test(body)) die(`${file} controls its own transaction; remove BEGIN/COMMIT/ROLLBACK so a dry run can undo it`);
  const wrapped = path.join(TMP, 'schema.sql');
  fs.writeFileSync(wrapped, `BEGIN;\n${body}\n${commit ? 'COMMIT' : 'ROLLBACK'};\n`);
  log(`${path.basename(file)}, mode: ${commit ? 'COMMIT' : 'DRY RUN (ROLLBACK at the end)'}`);
  try {
    if (commit && !args['skip-backup']) await doBackup(c, args.out && args.out !== true ? args.out : path.join(os.homedir(), 'ml-migration', 'backups', `camt-before-schema-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`));
    await putFile(c.id, wrapped, 'schema.sql');
    const { env, conn } = PG();
    const r = await run(c.id, `${env}; psql ${conn} -X -q -v ON_ERROR_STOP=1 -f /tmp/ml-mig/schema.sql`, 'schema');
    log(r.rc === '0' ? (commit ? 'schema applied (rc 0).' : 'dry run passed (rc 0) and was rolled back.') : `SCHEMA FAILED (rc ${r.rc}); nothing was changed:\n${tail(r.out, 20)}`);
    if (r.rc !== '0') process.exitCode = 1;
  } finally { await cleanup(c.id); }
}
async function cmdApply(c, dir) {
  const commit = !!args.commit;
  if (commit && args['skip-backup'] && !args['confirm-backup']) die('--skip-backup needs --confirm-backup (you confirm a fresh backup exists)');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const sqlFile = path.join(TMP, 'import-camt.sql');
  const g = cp.spawnSync('node', [path.join(__dirname, 'cloud-to-camt.cjs'), 'sql', '--dir', dir, '--out', sqlFile, ...(commit ? [] : ['--rollback'])], { encoding: 'utf8' });
  if (g.status !== 0) die(`could not build SQL: ${g.stderr || g.stdout}`);
  log(`SQL built (${(fs.statSync(sqlFile).size / 1e6).toFixed(1)} MB), mode: ${commit ? 'COMMIT' : 'DRY RUN (ROLLBACK at the end)'}`);
  try {
    if (commit && !args['skip-backup']) await doBackup(c, args.out && args.out !== true ? args.out : path.join(os.homedir(), 'ml-migration', 'backups', `camt-before-import-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`));
    await putFile(c.id, sqlFile, 'import-camt.sql');
    log('uploaded; running psql inside the container ...');
    const { env, conn } = PG();
    const r = await run(c.id, `${env}; psql ${conn} -X -q -v ON_ERROR_STOP=1 -f /tmp/ml-mig/import-camt.sql`, 'import');
    log(r.rc === '0' ? (commit ? 'import finished (rc 0).' : 'dry run finished (rc 0): everything passed and was rolled back.') : `IMPORT FAILED (rc ${r.rc}); the transaction was rolled back:\n${tail(r.out, 20)}`);
    if (r.rc !== '0') process.exitCode = 1;
    else if (commit) { await cmdVerify(c, dir); }
  } finally { await cleanup(c.id); }
}

(async () => {
  if (!['check', 'apply', 'verify', 'backup', 'schema', 'stack'].includes(cmd)) { log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^#!.*\n/, '')); process.exit(cmd ? 1 : 0); }
  setup();
  if (cmd === 'stack') return cmdStack();
  const c = await findContainer();
  if (cmd === 'check') return cmdCheck(c);
  if (cmd === 'backup') return doBackup(c, args.out && args.out !== true ? args.out : path.join(os.homedir(), 'ml-migration', 'backups', `camt-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`)).finally(() => cleanup(c.id));
  if (cmd === 'schema') {
    if (!args.file || args.file === true) die('--file F.sql required');
    return cmdSchema(c, args.file);
  }
  const dir = args.dir; if (!dir || dir === true) die('--dir DIR required');
  if (cmd === 'verify') return cmdVerify(c, dir);
  return cmdApply(c, dir);
})().catch((e) => die(e.message));
