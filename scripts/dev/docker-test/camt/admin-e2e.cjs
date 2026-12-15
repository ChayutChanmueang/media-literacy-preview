// Browser test of /admin through the proxy: sign in, import a bundle (then again, then a clashing one),
// the three kinds of edit with undo, read-only account, and confirm that a proxy which does not forward the Host header breaks sign-in.
//   node admin-e2e.cjs BUNDLE_DIR      (env STAFF_PASSWORD; PW_CHANNEL=chrome to use installed Chrome)
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

const BASE = "http://127.0.0.1:18090";
const BARE = "http://127.0.0.1:18091";
const bundle = process.argv[2];
const cohort = `synthetic-${path.basename(bundle).replace("bundle-", "")}`;
const LONG = 10 * 60_000;
let failed = 0;
const calls = [];

const check = (ok, name, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};
const seconds = (since) => `${((Date.now() - since) / 1000).toFixed(1)} s`;
const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};
const firstRow = (table) => {
  const text = fs.readFileSync(path.join(bundle, `${table}.ndjson`), "utf8");
  return JSON.parse(text.slice(0, text.indexOf("\n")));
};
const manifest = JSON.parse(fs.readFileSync(path.join(bundle, "manifest.json"), "utf8"));
const windows = [];

const api = (page, op, input = {}) =>
  page.evaluate(async (body) => {
    const res = await fetch("/api/admin/data", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    return res.json();
  }, JSON.stringify({ op, ...input }));

async function submissionCounts() {
  const url = `${BASE}/api/monitor/self-assessment?from=2026-12-09T00:00:00Z&excludeCohort=zz-test-20261209`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.MONITOR_API_TOKEN}` } });
  expect(res.ok, `monitor API ${res.status}`);
  const body = await res.json();
  return { pre: body.pre.sessions, post: body.post.sessions };
}

/** Picks the files in /admin/import and returns the dry run answer. */
async function uploadBundle(page) {
  await page.goto("/admin/import");
  const answer = page.waitForResponse((r) => r.request().postData()?.includes('"op":"import_run"'), { timeout: LONG });
  await page.getByLabel("ไฟล์ export").setInputFiles(fs.readdirSync(bundle).map((f) => path.join(bundle, f)));
  const result = await (await answer).json();
  expect(result.status === "dry_run_ok", `dry run: ${result.status} ${result.message ?? ""}`);
  await page.getByRole("heading", { name: "2) ผลการตรวจ: ✓ ผ่าน" }).waitFor();
  return result;
}

async function commitBundle(page) {
  await page.getByLabel(/พิมพ์คำว่า/).fill("นำเข้า");
  const answer = page.waitForResponse((r) => r.request().postData()?.includes('"op":"import_run"'), { timeout: LONG });
  const since = Date.now();
  await page.getByRole("button", { name: "นำเข้าจริง" }).click();
  const result = await (await answer).json();
  windows.push([since, Date.now()]);
  expect(result.status === "committed", `commit: ${result.status} ${result.message ?? ""}`);
  await page.getByRole("heading", { name: "✓ นำเข้าสำเร็จ" }).waitFor();
  return result;
}

async function undoLatest(page) {
  await page.getByRole("tab", { name: "ประวัติการแก้" }).click();
  await page.getByRole("button", { name: "ย้อนกลับ" }).first().click();
  await page.getByRole("status").filter({ hasText: "✓ ย้อนกลับแล้ว" }).waitFor();
}

async function open(browser, base) {
  const context = await browser.newContext({ baseURL: base });
  const page = await context.newPage();
  const started = new Map();
  page.on("request", (r) => r.url().endsWith("/api/admin/data") && started.set(r, Date.now()));
  page.on("response", (res) => {
    const r = res.request();
    if (!started.has(r)) return;
    const body = r.postDataBuffer();
    calls.push({ op: JSON.parse(body.toString()).op, ms: Date.now() - started.get(r), bytes: body.length, status: res.status() });
  });
  return { context, page };
}

async function signIn(page, email) {
  await page.goto("/admin/login?next=/admin/data");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(process.env.STAFF_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/admin/data", { timeout: 20_000 });
}

async function step(name, work) {
  const since = Date.now();
  try {
    const detail = await work();
    check(true, name, detail ?? seconds(since));
  } catch (error) {
    check(false, name, String(error.message).split("\n")[0].slice(0, 200));
  }
}

(async () => {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const { page } = await open(browser, BASE);

  await step("editor signs in through the proxy", () => signIn(page, "editor@local.test"));
  const before = await submissionCounts();
  await step("upload + dry run", async () => {
    const since = Date.now();
    await uploadBundle(page);
    return seconds(since);
  });
  await step("commit the import", async () => {
    const since = Date.now();
    await commitBundle(page);
    return seconds(since);
  });
  await step("monitor API shows the imported pre/post", async () => {
    const after = await submissionCounts();
    const expected = manifest.tables.self_assessment_submissions.rows / 2;
    const added = { pre: after.pre - before.pre, post: after.post - before.post };
    expect(added.pre === expected && added.post === expected, `added ${JSON.stringify(added)}, bundle has ${expected} each`);
    return `+${added.pre} pre, +${added.post} post`;
  });
  await step("importing the same bundle again adds nothing", async () => {
    const total = (await api(page, "search", { cohort })).total;
    await uploadBundle(page);
    const result = await commitBundle(page);
    const added = result.tables.reduce((sum, t) => sum + t.new, 0);
    const now = (await api(page, "search", { cohort })).total;
    expect(added === 0 && now === total, `${added} new rows, sessions ${total} -> ${now}`);
    return `0 new rows, still ${now} sessions`;
  });
  await step("a clashing row fails the whole import", async () => {
    const row = { ...firstRow("player_info"), id: crypto.randomUUID(), name: "clash-probe" };
    const importId = crypto.randomUUID();
    await api(page, "import_stage", { import_id: importId, table: "player_info", seq: 0, rows: [row] });
    const result = await api(page, "import_run", {
      import_id: importId, commit: true, manifest: { tables: { player_info: { rows: 1, columns: manifest.tables.player_info.columns } }, seed: {} },
    });
    await api(page, "import_discard", { import_id: importId });
    const found = (await api(page, "players", { name: "clash-probe" })).rows.length;
    expect(result.status === "failed" && found === 0, `${result.status}, ${found} rows written`);
    return "failed, nothing written";
  });
  await step("browse, then change the cohort of one page of sessions", async () => {
    await page.goto("/admin/data");
    await page.locator(`select[aria-label="กรองตาม cohort"] option[value="${cohort}"]`).waitFor({ state: "attached", timeout: 30_000 });
    await page.getByLabel("กรองตาม cohort").selectOption(cohort);
    await page.getByRole("cell", { name: cohort }).first().waitFor();
    await page.getByLabel("เลือกทั้งหน้า").check();
    await page.getByLabel("cohort ใหม่").fill("rehearsal-moved");
    await page.getByLabel("เหตุผล", { exact: true }).fill("rehearsal");
    await page.getByRole("button", { name: "บันทึก" }).click();
    const status = page.getByRole("status").filter({ hasText: "✓ แก้แล้ว" });
    await status.waitFor();
    return (await status.innerText()).split(" ย้อน")[0];
  });
  await step("undo that edit", async () => {
    await undoLatest(page);
  });
  await step("open one session, edit it, undo", async () => {
    await page.goto("/admin/data");
    await page.locator(`select[aria-label="กรองตาม cohort"] option[value="${cohort}"]`).waitFor({ state: "attached" });
    await page.getByLabel("กรองตาม cohort").selectOption(cohort);
    await page.getByRole("cell", { name: cohort }).first().waitFor();
    await page.locator("tbody button").first().click();
    const detail = page.getByRole("region", { name: "รายละเอียด session" });
    // Read the id from what actually opened: the table may still be re-rendering when we click.
    const id = await detail.locator("p.font-mono").innerText();
    const original = (await api(page, "session", { session_id: id })).session.age_range;
    await detail.getByLabel("ช่วงอายุ").fill("70-79");
    await detail.getByLabel("เหตุผลที่แก้").fill("rehearsal");
    await detail.getByRole("button", { name: "บันทึก" }).click();
    await page.getByRole("status").filter({ hasText: "✓ แก้แล้ว 1" }).waitFor();
    expect((await api(page, "session", { session_id: id })).session.age_range === "70-79", "age not saved");
    await undoLatest(page);
    expect((await api(page, "session", { session_id: id })).session.age_range === original, "age not restored");
    return "saved, then restored";
  });
  await step("rename a leaderboard player, undo", async () => {
    await page.getByRole("tab", { name: "กระดานคะแนน" }).click();
    await page.getByRole("button", { name: "แก้ชื่อ" }).first().click();
    const old = await page.getByLabel("ชื่อใหม่").inputValue();
    await page.getByLabel("ชื่อใหม่").fill("renamed-probe");
    await page.getByLabel("เหตุผลที่แก้ชื่อ").fill("rehearsal");
    await page.getByRole("button", { name: "บันทึก" }).click();
    await page.getByRole("status").filter({ hasText: "✓ แก้แล้ว 1" }).waitFor();
    expect((await api(page, "players", { name: "renamed-probe" })).rows.length === 1, "name not saved");
    await undoLatest(page);
    expect((await api(page, "players", { name: "renamed-probe" })).rows.length === 0, `name not restored to ${old}`);
    return "saved, then restored";
  });
  await step("undo is refused when the row changed again", async () => {
    const id = firstRow("sessions").id;
    const edit = (age_range) => api(page, "edit", { kind: "edit_session", ids: [id], reason: "rehearsal", values: { age_range } });
    const first = await edit("70-79");
    const second = await edit("80+");
    const refused = await api(page, "undo", { audit_id: first.audit_id });
    expect(refused.status === "conflict", `got ${refused.status}`);
    for (const done of [second, first]) expect((await api(page, "undo", { audit_id: done.audit_id })).status === "ok", "cleanup undo failed");
    return "conflict";
  });

  await step("viewer account is read-only", async () => {
    const viewer = await open(browser, BASE);
    await signIn(viewer.page, "viewer@local.test");
    await viewer.page.goto("/admin/import");
    await viewer.page.getByText("บัญชีนี้ดูข้อมูลได้อย่างเดียว").waitFor();
    const status = await viewer.page.evaluate(async () => {
      const body = JSON.stringify({ op: "import_discard", import_id: crypto.randomUUID() });
      return (await fetch("/api/admin/data", { method: "POST", headers: { "Content-Type": "application/json" }, body })).status;
    });
    if (status !== 403) throw new Error(`write returned ${status}`);
    await viewer.context.close();
    return "write refused with 403";
  });

  // Next.js refuses a Server Action (the sign-in form) when Origin and Host disagree, so CAMT's proxy must forward Host.
  await step("a proxy that drops the Host header cannot sign in (known requirement)", async () => {
    const bare = await open(browser, BARE);
    await bare.page.goto("/admin/login?next=/admin/data");
    await bare.page.locator('input[name="email"]').fill("editor@local.test");
    await bare.page.locator('input[name="password"]').fill(process.env.STAFF_PASSWORD);
    const answer = bare.page.waitForResponse((r) => r.request().method() === "POST");
    await bare.page.locator('button[type="submit"]').click();
    const status = (await answer).status();
    await bare.context.close();
    if (status !== 500) throw new Error(`expected the sign-in to be refused with 500, got ${status}`);
    return "refused with 500";
  });

  await browser.close();
  fs.writeFileSync(path.join(bundle, "..", "import-windows.json"), JSON.stringify(windows));

  console.log("\nrequests to /api/admin/data:  op | count | slowest | largest body | statuses");
  for (const op of [...new Set(calls.map((c) => c.op))]) {
    const mine = calls.filter((c) => c.op === op);
    console.log(
      `  ${op.padEnd(15)} ${String(mine.length).padStart(4)}  ${(Math.max(...mine.map((c) => c.ms)) / 1000).toFixed(2).padStart(6)} s  ` +
        `${(Math.max(...mine.map((c) => c.bytes)) / 1024).toFixed(0).padStart(5)} KB  ${[...new Set(mine.map((c) => c.status))].join(",")}`,
    );
  }
  process.exit(failed ? 1 : 0);
})();
