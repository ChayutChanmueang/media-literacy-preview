// API keys end to end on the rehearsal stack (run.sh cli, after e2e has loaded data): create them on
// /admin/api-keys in a browser, use them with scripts/admin-cli.mjs through the proxy, then revoke and expire them.
const cp = require("child_process");
const { chromium } = require("@playwright/test");

let READ = "";
let WRITE = "";
const BASE = "http://127.0.0.1:18090";
let failed = 0;

function cli(args, env = {}) {
  const r = cp.spawnSync("node", ["scripts/admin-cli.mjs", ...args], {
    encoding: "utf8",
    env: {
      ...process.env, ADMIN_API_URL: BASE, ADMIN_API_PROXY: "", ADMIN_API_ENV_FILE: "none",
      ADMIN_API_READ_KEY: READ, ADMIN_API_WRITE_KEY: WRITE, ...env,
    },
  });
  return { code: r.status, error: r.stderr.trim(), json: r.stdout ? JSON.parse(r.stdout) : null };
}
const sql = (query) =>
  cp.execFileSync(
    "docker",
    ["exec", "-i", "ageconnect-ml-db", "sh", "-c", 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U postgres -X -At'],
    { input: query, encoding: "utf8" },
  ).trim();
const audits = () => Number(sql("select count(*) from admin_audit_log;"));
const check = (ok, name, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function createKey(page, name, scope) {
  await page.getByLabel("ชื่อ (ใครหรืออะไรจะใช้)").fill(name);
  await page.getByLabel("สิทธิ์").selectOption(scope);
  await page.getByRole("button", { name: "สร้าง key" }).click();
  const shown = page.getByLabel("key ที่สร้างใหม่");
  await shown.waitFor();
  const [variable, key] = (await shown.inputValue()).split("=");
  await page.getByRole("button", { name: "เก็บแล้ว ปิด" }).click();
  if (variable !== `ADMIN_API_${scope.toUpperCase()}_KEY`) throw new Error(`unexpected line ${variable}`);
  return key;
}

(async () => {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const page = await (await browser.newContext({ baseURL: BASE })).newPage();
  await page.goto("/admin/login?next=/admin/api-keys");
  await page.locator('input[name="email"]').fill("editor@local.test");
  await page.locator('input[name="password"]').fill(process.env.STAFF_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/admin/api-keys");
  READ = await createKey(page, "rehearsal-read", "read");
  WRITE = await createKey(page, "rehearsal-write", "write");
  check(READ.startsWith("mlk_") && WRITE.startsWith("mlk_"), "editor creates a read key and a write key on the page");
  check(!(await page.content()).includes(WRITE), "a key is gone from the page after closing it");

  const overview = cli(["overview"]);
  check(overview.code === 0 && overview.json.cohorts.length > 0, "read: overview", `${overview.json?.cohorts.length} cohorts`);

  const session = cli(["search", "--limit", "1"]).json.rows[0];
  const detail = () => cli(["session", session.id]).json.session;
  const before = detail();
  check(before.id === session.id, "read: search, then one session");
  const player = cli(["players"]).json.rows[0];
  check(Boolean(player), "read: players");

  const change = ["set-cohort", "--ids", session.id, "--to", "cli-probe", "--reason", "rehearsal"];
  let count = audits();
  const dry = cli(change);
  check(dry.code === 0 && dry.json.dry_run && audits() === count && detail().cohort_code === before.cohort_code, "write without --commit changes nothing");

  const readOnly = cli([...change, "--commit"], { ADMIN_API_WRITE_KEY: READ });
  check(readOnly.code === 1 && /403/.test(readOnly.error) && audits() === count, "a read key cannot write", readOnly.error);

  for (const [name, args, read, wanted] of [
    ["set-cohort", change, () => detail().cohort_code, "cli-probe"],
    ["edit-session", ["edit-session", session.id, "--age", "80+", "--reason", "rehearsal"], () => detail().age_range, "80+"],
    ["rename-player", ["rename-player", player.id, "--name", "ชื่อจาก CLI", "--reason", "rehearsal"],
      () => sql(`select name from player_info where id = '${player.id}';`), "ชื่อจาก CLI"],
  ]) {
    const old = read();
    count = audits();
    const done = cli([...args, "--commit"]);
    const saved = read() === wanted && audits() === count + 1;
    const undone = cli(["undo", done.json?.audit_id ?? "", "--commit"]);
    check(done.code === 0 && saved && undone.code === 0 && read() === old, `${name} --commit, then undo`, done.error || undone.error);
  }

  const actor = sql("select actor from admin_audit_log where action = 'set_cohort' order by created_at desc limit 1;");
  check(actor === "api:rehearsal-write (editor@local.test)", "history names the key and its owner", actor);

  const wrong = cli(["overview"], { ADMIN_API_READ_KEY: `mlk_${"x".repeat(43)}` });
  check(wrong.code === 1 && /401/.test(wrong.error), "a wrong key is refused", wrong.error);

  const bare = cli(["overview"], { ADMIN_API_URL: "http://127.0.0.1:18091" });
  check(bare.code === 0, "a key works even through a proxy that drops the Host header");

  for (const [what, extra] of [["bulk import", { op: "import_discard", import_id: session.id }], ["creating another key", { op: "key_create", name: "child", scope: "write", days: 1 }]]) {
    const res = await fetch(`${BASE}/api/admin/data`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WRITE}`, "Content-Type": "application/json" },
      body: JSON.stringify(extra),
    });
    check(res.status === 403, `${what} is not reachable with a key`, res.status);
  }

  await page.reload();
  page.on("dialog", (dialog) => dialog.accept());
  const row = page.getByRole("listitem").filter({ hasText: "rehearsal-read" });
  await row.getByRole("button", { name: "ยกเลิก key" }).click();
  await row.getByText("ยกเลิกแล้ว").waitFor();
  const revoked = cli(["overview"], { ADMIN_API_WRITE_KEY: "" });
  check(revoked.code === 1 && /401/.test(revoked.error), "a key revoked on the page stops at once", revoked.error);

  sql("update admin_api_keys set created_at = now() - interval '8 days', expires_at = now() - interval '1 second' where name = 'rehearsal-write';");
  const expired = cli(["overview"], { ADMIN_API_READ_KEY: "" });
  check(expired.code === 1 && /401/.test(expired.error), "an expired key is refused", expired.error);

  await browser.close();
  process.exit(failed ? 1 : 0);
})();
