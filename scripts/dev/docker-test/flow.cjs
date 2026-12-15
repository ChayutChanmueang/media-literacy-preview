// One participant through the research flow (consent, pre-test, lessons, post-test) against BASE_URL. Writes real rows tagged zz-test-20261209 — use only on a throwaway DB.
const { chromium, devices } = require('@playwright/test');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:18080';
const TAG = 'zz-test-20261209';
const OUT = process.env.SHOT_DIR || require('os').tmpdir();
(async () => {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const context = await browser.newContext({ ...devices['Pixel 5'], baseURL: BASE, ...(process.env.PROXY ? { proxy: { server: process.env.PROXY } } : {}) });
  const page = await context.newPage(); page.on('request', r => { if (r.url().includes('client-issues')) console.log('CLIENT-ISSUE POST', r.postData()); }); page.on('console', m => { if (m.type()==='error'||m.type()==='warning') console.log('CONSOLE', m.type(), m.text().slice(0,200)); });
  const api = [], problems = []; let bytes = 0, requests = 0;
  page.on('response', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) api.push(`${r.request().method()} ${u.pathname} ${r.status()}`); else if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${u.pathname}`); });
  page.on('requestfinished', async r => { try { const s = await r.sizes(); bytes += s.responseBodySize + s.responseHeadersSize; requests++; } catch {} });
  page.on('requestfailed', r => problems.push(`failed ${r.method()} ${new URL(r.url()).pathname || r.url()} ${r.failure()?.errorText}`));
  page.on('pageerror', e => problems.push(`js error: ${e.message.slice(0, 160)}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 900)}`); });
  let step = 'open link', t = Date.now();
  const done = async name => { await page.screenshot({ path: `${OUT}/local-${name}.png` }); console.log(`OK   ${step} (${((Date.now() - t) / 1000).toFixed(1)}s)`); t = Date.now(); };
  try {
    // Same link participants use, without running page scripts, then re-tag the cohort before any row is written.
    await context.request.get('/?code=research');
    const mode = (await context.cookies()).find(c => c.name === 'naplab_ml_app_mode')?.value;
    if (mode !== 'research') throw new Error(`?code=research did not set research mode (${mode})`);
    await context.addCookies([{ name: 'naplab_ml_cohort_code', value: TAG, url: BASE }]);
    await page.goto('/', { waitUntil: 'networkidle' }); await done('01-landing');
    step = 'start + age';
    await page.getByRole('button', { name: 'กดเพื่อเริ่ม' }).click();
    await page.getByRole('radio', { name: '60 ถึง 69' }).click();
    await page.getByRole('button', { name: 'กดเพื่อไปต่อ' }).click(); await page.waitForURL(/consent\/location/); await done('02-location');
    step = 'address + consent';
    for (const [f, v] of [['จังหวัด', 'เชียงใหม่'], ['อำเภอ', 'เมืองเชียงใหม่'], ['ตำบล', 'ศรีภูมิ']]) { await page.getByRole('button', { name: f }).click(); await page.getByRole('option', { name: v, exact: true }).click(); }
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'ยินยอมและเริ่มเรียนรู้' }).click();
    await page.waitForURL(/self-assessment\/pre$/); await done('03-pre-intro');
    for (const [phase, count] of [['pre', 13], ['post', 17]]) {
      step = `${phase}-test: answer ${count} and submit`;
      if (phase === 'post') await page.goto('/self-assessment/post', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'กดเพื่อเริ่ม' }).click();
      const groups = page.getByRole('radiogroup');
      await groups.first().waitFor();
      const shown = await groups.count();
      if (shown !== count) throw new Error(`expected ${count} statements, saw ${shown}`);
      for (let i = 0; i < shown; i++) await groups.nth(i).getByRole('radio', { name: /^4 / }).click();
      const saved = page.waitForResponse(r => r.url().includes('/api/self-assessment') && r.request().method() === 'POST', { timeout: 20000 });
      await page.getByRole('button', { name: 'ต่อไป' }).click();
      const res = await saved;
      if (res.status() >= 300) throw new Error(`submit HTTP ${res.status()} ${(await res.text()).slice(0, 200)}`);
      await page.waitForURL(new RegExp(`self-assessment/${phase}/complete`)); await done(`04-${phase}-complete`);
      if (phase === 'pre') {
        step = 'lessons page';
        await page.goto('/lessons', { waitUntil: 'networkidle' }); await done('05-lessons');
      }
    }
  } catch (e) {
    console.log('NOTICE', await page.evaluate(() => document.querySelector('[data-naplab-notice]')?.innerText)); console.log(`FAIL ${step}: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: `/tmp/claude-1000/s/881222707973/scratchpad/e2e/local-fail.png` }).catch(() => {});
  }
  await page.waitForTimeout(4000);
  const session = (await context.cookies()).find(c => c.name === 'naplab_ml_session');
  const id = session ? JSON.parse(decodeURIComponent(session.value)).sessionId : null;
  console.log('test session id:', id);
  if (id) { const r = await context.request.get(`/api/self-assessment?session_id=${id}`); console.log('server says saved:', r.status(), (await r.text()).slice(0, 300)); }
  const tally = api.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {});
  console.log('api calls:', JSON.stringify(tally, null, 1));
  console.log(`transferred: ${(bytes / 1e6).toFixed(2)} MB in ${requests} requests`);
  console.log('problems:', problems.length ? [...new Set(problems)].slice(0, 25) : 'none');
  await browser.close();
})();
