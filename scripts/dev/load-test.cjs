// Concurrent research-flow participants over HTTP (HTTP level, no browser). Every row is tagged zz-test-20261209.
// Usage: node scripts/dev/load-test.cjs 10 30 60 120 170        (stages = number of simultaneous participants)
// Env:   BASE_URL (default production), PROXY (default socks5://127.0.0.1:1080, "" for none), TAG, OUT, ML_TOKEN_FILE
// Writes real rows into the target database (cohort TAG). Stops itself on >2% failed calls or p95 > 3 s for API calls.
// Needs the monitor token (~/.config/ml-monitor/token) to confirm that the buffered action logs were stored.
const { request } = require('@playwright/test');
const fs = require('fs'), crypto = require('crypto'), os = require('os');
const BASE = process.env.BASE_URL || 'https://ageconnect.camt.cmu.ac.th', TAG = process.env.TAG || 'zz-test-20261209';
const PROXY = process.env.PROXY === undefined ? 'socks5://127.0.0.1:1080' : process.env.PROXY;
const proxyOpt = PROXY ? { proxy: { server: PROXY } } : {};
const TOKEN = fs.readFileSync(process.env.ML_TOKEN_FILE || `${os.homedir()}/.config/ml-monitor/token`, 'utf8').trim();
const OUT = process.env.OUT || `${os.homedir()}/ml-monitor-data/${new Date().toISOString().slice(0, 10)}`;
fs.mkdirSync(OUT, { recursive: true });
const STAGES = process.argv.slice(2).map(Number);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const think = () => sleep(700 + Math.random() * 1300);
const now = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(11, 19);
let abort = null;

async function participant(stage, i, stats, assets) {
  let ctx = await request.newContext({ baseURL: BASE, ...proxyOpt, timeout: 30000 });
  const id = crypto.randomUUID();
  const rec = (kind, ms, status, ok) => {
    stats.calls.push({ kind, ms, status, ok });
    const bad = stats.calls.filter(c => !c.ok).length;
    if (bad >= 5 && bad / stats.calls.length > 0.02 && !abort) abort = `${bad} failed calls in stage ${stage} (last: ${kind} ${status})`;
  };
  const call = async (kind, method, url, data) => {
    if (abort) throw new Error('aborted');
    const t = Date.now();
    try {
      const r = await ctx.fetch(url, { method, data });
      const body = await r.body();
      rec(kind, Date.now() - t, r.status(), r.ok());
      if (!r.ok()) stats.errors.add(`${kind} ${r.status()} ${body.toString().slice(0, 160)}`);
      return { ok: r.ok(), status: r.status(), body };
    } catch (e) {
      rec(kind, Date.now() - t, 0, false);
      stats.errors.add(`${kind} ${e.message.split('\n')[0].slice(0, 160)}`);
      return { ok: false, status: 0, body: Buffer.from('') };
    }
  };
  const log = (event_name, page_url, payload = {}) => call('log', 'POST', '/api/action-logs',
    { session_id: id, event_name, page_url, payload: { ...payload, userAgent: 'claude-load-test', screenSize: '393x727' } });
  const submit = (phase, n) => {
    const ids = Array.from({ length: n }, (_, k) => `sa2-${String(k + 1).padStart(2, '0')}`);
    return call(`submit-${phase}`, 'POST', '/api/self-assessment', {
      submission_uuid: crypto.randomUUID(), session_id: id, phase, item_set: phase === 'pre' ? 'sa-v2' : 'sa-v2-post',
      answers: Object.fromEntries(ids.map(k => [k, 5])), item_order: ids, submitted_at: new Date().toISOString(),
      app_mode: 'research', research_track: 'research', app_version: '0.31.2', is_dev_skip: false, client_meta: { test: TAG } });
  };
  try {
    await sleep(Math.random() * 20000);            // everyone arrives within 20 s
    await call('page', 'GET', '/?code=research');
    const state = await ctx.storageState();
    if (!state.cookies.some(c => c.name === 'naplab_ml_app_mode' && c.value === 'research')) throw new Error('not in research mode');
    // Re-tag the cohort for this participant (sent explicitly with the session row, and as a cookie for log rows).
    const cookie = `naplab_ml_app_mode=research; naplab_ml_cohort_code=${TAG}`;
    await ctx.dispose();
    return await run(await request.newContext({ baseURL: BASE, ...proxyOpt, timeout: 30000, extraHTTPHeaders: { cookie } }));
  } catch (e) {
    if (e.message !== 'aborted') stats.errors.add(`participant: ${e.message.split('\n')[0]}`);
  }

  async function run(tagged) {
    ctx = tagged;
    await Promise.all(assets.map(a => call('asset', 'GET', a)));
    await log('landing_page_view', '/'); await think();
    await call('page', 'GET', '/consent'); await log('consent_page_view', '/consent'); await think();
    await log('consent_age_selected', '/consent'); await think();
    await call('page', 'GET', '/consent/location'); await think();
    await call('session', 'POST', '/api/sessions', { id, age_range: '61-69', role: 'elder', location_consent: true,
      selected_district: 'เมืองเชียงใหม่', selected_sub_district: 'ศรีภูมิ', user_agent: 'claude-load-test', app_mode: 'research', cohort_code: TAG });
    await log('consent_submitted', '/consent/location');
    for (const [phase, n] of [['pre', 13], ['post', 17]]) {
      const base = `/self-assessment/${phase}`;
      await call('page', 'GET', base); await log('self_assessment_intro_view', base); await think();
      await call('page', 'GET', `${base}/questions`); await log('self_assessment_page_view', `${base}/questions`);
      for (let k = 1; k <= n && !abort; k++) { await think(); await log('self_assessment_answer', `${base}/questions`, { phase, statement_id: `sa2-${String(k).padStart(2, '0')}`, value: 5 }); }
      await submit(phase, n);
      await log('self_assessment_submitted', `${base}/questions`);
      await call('page', 'GET', `${base}/complete`);
      if (phase === 'pre') await call('page', 'GET', '/lessons');
    }
    const check = await call('verify', 'GET', `/api/self-assessment?session_id=${id}`);
    const saved = check.ok && /"pre":true,"post":true/.test(check.body.toString());
    stats.sessions.push({ id, saved });
    await ctx.dispose();
  }
}

const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.ceil(p / 100 * a.length) - 1)] : 0;

(async () => {
  const probe = await request.newContext({ baseURL: BASE, ...proxyOpt });
  const html = await (await probe.get('/')).text();
  const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|png|jpe?g|webp|svg|woff2?)[^"]*)"/g)].map(m => m[1]))];
  await probe.dispose();
  console.log(`static files per participant: ${assets.length}`);
  for (const n of STAGES) {
    if (abort) break;
    const stats = { calls: [], errors: new Set(), sessions: [] };
    const from = now(), t = Date.now();
    await Promise.all(Array.from({ length: n }, (_, i) => participant(n, i, stats, assets)));
    const secs = (Date.now() - t) / 1000;
    const lines = [`\n== ${n} participants ${from}-${now()} (${secs.toFixed(0)}s) calls=${stats.calls.length} ~${(stats.calls.length / secs).toFixed(0)} req/s failed=${stats.calls.filter(c => !c.ok).length}`,
      `   finished=${stats.sessions.length}/${n}  pre+post confirmed saved=${stats.sessions.filter(s => s.saved).length}`];
    for (const kind of ['page', 'asset', 'log', 'session', 'submit-pre', 'submit-post']) {
      const ms = stats.calls.filter(c => c.kind === kind).map(c => c.ms).sort((a, b) => a - b);
      lines.push(`   ${kind.padEnd(12)} n=${String(ms.length).padEnd(5)} p50=${pct(ms, 50)}ms p95=${pct(ms, 95)}ms max=${pct(ms, 100)}ms`);
    }
    if (stats.errors.size) lines.push('   errors: ' + [...stats.errors].slice(0, 6).join(' || '));
    console.log(lines.join('\n'));
    fs.appendFileSync(`${OUT}/loadtest.txt`, lines.join('\n') + '\n');
    fs.appendFileSync(`${OUT}/loadtest-sessions.txt`, stats.sessions.map(s => s.id).join('\n') + '\n');
    // Logs are buffered server-side now, so a 201 does not prove they were stored: count them afterwards.
    await sleep(5000);
    const reader = await request.newContext({ baseURL: BASE, ...proxyOpt, extraHTTPHeaders: { Authorization: `Bearer ${TOKEN}` } });
    const counts = [];
    for (const s of stats.sessions) counts.push((await (await reader.get(`/api/action-logs?session_id=${s.id}`)).json()).totalEvents);
    await reader.dispose();
    const sent = stats.calls.filter(c => c.kind === 'log').length, stored = counts.reduce((x, y) => x + y, 0);
    const line = `   log rows stored ${stored}/${sent} (per participant min=${Math.min(...counts)} max=${Math.max(...counts)})`;
    console.log(line); fs.appendFileSync(`${OUT}/loadtest.txt`, line + '\n');
    const apiMs = stats.calls.filter(c => c.kind !== 'asset').map(c => c.ms).sort((a, b) => a - b);
    if (!abort && (pct(apiMs, 95) > 3000 || stats.errors.size)) abort = `stage ${n}: p95 ${pct(apiMs, 95)}ms, ${stats.errors.size} error kinds`;
    if (!abort) await sleep(15000);
  }
  console.log(abort ? `\nSTOPPED: ${abort}` : '\nall stages completed');
})();
