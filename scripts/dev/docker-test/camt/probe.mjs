// Runs inside the app container (run.sh probe), so requests go through Envoy exactly as the app's do.
const { ANON_KEY, SERVICE_ROLE_KEY, STAFF_PASSWORD } = process.env;
const GW = "http://kong:8000";
let failed = 0;
const check = (ok, name, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} (${detail})`);
  if (!ok) failed++;
};

async function call(path, key, { body, token = key, method = body ? "POST" : "GET" } = {}) {
  const started = Date.now();
  const res = await fetch(GW + path, {
    method,
    headers: { ...(key ? { apikey: key, Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, text: await res.text(), ms: Date.now() - started };
}

const email = "probe@local.test";
await call("/auth/v1/admin/users", SERVICE_ROLE_KEY, { body: { email, password: STAFF_PASSWORD, email_confirm: true } });
const login = await call("/auth/v1/token?grant_type=password", ANON_KEY, { body: { email, password: STAFF_PASSWORD } });
const userToken = JSON.parse(login.text).access_token;
check(Boolean(userToken), "staff password sign-in through Envoy", login.status);

const signup = await call("/auth/v1/signup", ANON_KEY, { body: { email: "stranger@local.test", password: STAFF_PASSWORD } });
check(signup.status >= 400, "public sign-up is closed", signup.status);

const callers = [["no key", null, undefined], ["anon", ANON_KEY, ANON_KEY], ["signed-in user", ANON_KEY, userToken]];
const forbidden = [
  ["/rest/v1/rpc/admin_overview", { req: {} }],
  ["/rest/v1/rpc/admin_apply_edit", { req: {} }],
  ["/rest/v1/rpc/admin_import_run", { req: {} }],
  ["/rest/v1/rpc/admin_write_row", { p_table: "sessions", p_id: "00000000-0000-0000-0000-000000000000", vals: {} }],
  ["/rest/v1/admin_audit_log?select=*", undefined],
  ["/rest/v1/admin_import_chunks?select=*", undefined],
  ["/rest/v1/rpc/admin_api_key_create", { req: {} }],
  ["/rest/v1/rpc/admin_api_key_check", { req: {} }],
  ["/rest/v1/admin_api_keys?select=*", undefined],
];
for (const [who, key, token] of callers) {
  const results = [];
  for (const [path, body] of forbidden) results.push((await call(path, key, { body, token })).status);
  check(results.every((s) => s === 401 || s === 403 || s === 404), `${who} cannot reach admin functions or tables`, results.join(" "));
}

const overview = await call("/rest/v1/rpc/admin_overview", SERVICE_ROLE_KEY, { body: { req: {} } });
check(overview.status === 200, "service role can call admin_overview", `${overview.status} ${overview.text.slice(0, 80)}`);

const importId = "11111111-1111-4111-8111-111111111111";
for (const [seq, kb] of [400, 1024, 2048, 8192].entries()) {
  const rows = [{ gid: "x".repeat(kb * 1024), name: "probe" }];
  const r = await call("/rest/v1/rpc/admin_import_stage", SERVICE_ROLE_KEY, {
    body: { req: { actor: "probe", import_id: importId, table: "game_id", seq, rows } },
  });
  check(r.status === 200, `Envoy + PostgREST accept a ${kb} KB request`, `${r.status} in ${r.ms} ms`);
}
await call("/rest/v1/rpc/admin_import_discard", SERVICE_ROLE_KEY, { body: { req: { actor: "probe", import_id: importId } } });

process.exit(failed ? 1 : 0);
