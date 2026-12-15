// @vitest-environment node
// API keys for /api/admin/data and the CLI that uses them (docs/software/17).
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiKeyAuthState } from "@/lib/adminData/apiKey";
import { ADMIN_OPS } from "@/lib/adminData/ops";
import { bindTestQuery } from "@/lib/dataApi";

const { identity } = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}), getAdminIdentity: identity }));

const EDITOR = "editor@example.test";
const S1 = "11111111-1111-4111-8111-111111111111";
const edit = { op: "edit", kind: "set_cohort", ids: [S1], reason: "x", values: { cohort_code: "z" } };
const unknownKey = `mlk_${"x".repeat(43)}`;
const root = path.resolve(__dirname, "../../..");

let db: PGlite;
let queries: string[] = [];
let databaseDown = false;

beforeAll(async () => {
  db = new PGlite();
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await db.exec(fs.readFileSync(path.join(root, "docs/supabase-schema.sql"), "utf8"));
  const adminSql = fs.readFileSync(path.join(root, "docs/sql/admin-data.sql"), "utf8");
  await db.exec(adminSql);
  await db.exec(adminSql); // applying twice must be safe
  bindTestQuery((text, values) => {
    queries.push(text);
    if (databaseDown) throw new Error("connection refused");
    return db.query(text, values) as never;
  });
});

afterAll(async () => {
  bindTestQuery(null);
  await db.close();
});

beforeEach(async () => {
  await db.exec("DELETE FROM admin_audit_log; DELETE FROM admin_api_keys; DELETE FROM sessions;");
  await db.query("INSERT INTO sessions (id, age_range, cohort_code) VALUES ($1, '60-69', 'a')", [S1]);
  resetApiKeyAuthState();
  queries = [];
  databaseDown = false;
  identity.mockReset();
  identity.mockResolvedValue({ status: "ok", userId: "u", email: EDITOR });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
  vi.stubEnv("ADMIN_EDITOR_EMAILS", EDITOR);
});

async function post(body: object, headers: Record<string, string>) {
  const { POST } = await import("@/app/api/admin/data/route");
  return POST(new NextRequest("http://localhost/api/admin/data", { method: "POST", headers, body: JSON.stringify(body) }));
}
/** A signed-in browser on the site. */
const browser = (body: object) => post(body, { origin: "http://localhost", host: "localhost" });
/** A script: bearer key, no Origin header. */
const call = (body: object, key: string, headers: Record<string, string> = {}) => post(body, { authorization: `Bearer ${key}`, ...headers });

async function createKey(scope: "read" | "write", name = `test-${scope}`) {
  const response = await browser({ op: "key_create", name, scope, days: 7 });
  expect(response.status).toBe(200);
  return (await response.json()) as { key: string; id: string };
}
const cohort = async () => ((await db.query("SELECT cohort_code FROM sessions WHERE id = $1", [S1])).rows[0] as { cohort_code: string }).cohort_code;
const actors = async (action: string) =>
  (await db.query("SELECT actor FROM admin_audit_log WHERE action = $1", [action])).rows.map((r) => (r as { actor: string }).actor);

describe("what a key may do", () => {
  it("lets a read key read but not write", async () => {
    const { key } = await createKey("read");
    expect((await call({ op: "overview" }, key)).status).toBe(200);
    const denied = await call(edit, key);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "write_key_required" });
    expect(await cohort()).toBe("a");
  });

  it("lets a write key read, write and undo, and names the key and its owner in the history", async () => {
    const { key } = await createKey("write", "agent-1");
    expect((await call({ op: "overview" }, key)).status).toBe(200);
    const done = await call({ ...edit, actor: "someone-else" }, key);
    expect(done.status).toBe(200);
    expect(await cohort()).toBe("z");
    expect(await actors("set_cohort")).toEqual([`api:agent-1 (${EDITOR})`]);
    const { audit_id } = await done.json();
    expect((await call({ op: "undo", audit_id }, key)).status).toBe(200);
    expect(await cohort()).toBe("a");
  });

  it.each([
    ["import_discard", { import_id: S1 }],
    ["key_create", { name: "child", scope: "write", days: 1 }],
    ["key_list", {}],
    ["key_revoke", { id: S1 }],
  ])("never lets a key run %s", async (op, input) => {
    const { key } = await createKey("write");
    expect((await call({ op, ...input }, key)).status).toBe(403);
  });

  it("gives every operation a key scope that matches whether it writes", () => {
    for (const [name, op] of Object.entries(ADMIN_OPS)) {
      if (name.startsWith("import_") || name.startsWith("key_")) expect(op.api, name).toBe(false);
      else expect(op.api, name).toBe(op.write ? "write" : "read");
    }
  });

  it("stops a write key when its owner is no longer an editor", async () => {
    const { key } = await createKey("write");
    vi.stubEnv("ADMIN_EDITOR_EMAILS", "someone@example.test");
    const denied = await call(edit, key);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "key_owner_not_editor" });
    expect(await cohort()).toBe("a");
    expect((await call({ op: "overview" }, key)).status).toBe(403);
  });
});

describe("refusing a key", () => {
  it("refuses an unknown key without falling back to the signed-in cookie", async () => {
    const response = await call({ op: "overview" }, unknownKey, { origin: "http://localhost", host: "localhost" });
    expect(response.status).toBe(401);
    expect(identity).not.toHaveBeenCalled();
  });

  it("does not look up something that is not shaped like a key", async () => {
    expect((await call({ op: "overview" }, "m".repeat(64))).status).toBe(401);
    expect(queries).toEqual([]);
  });

  it("refuses a revoked key at once", async () => {
    const { key, id } = await createKey("read");
    expect((await call({ op: "overview" }, key)).status).toBe(200);
    expect((await browser({ op: "key_revoke", id })).status).toBe(200);
    expect((await call({ op: "overview" }, key)).status).toBe(401);
  });

  it("refuses an expired key", async () => {
    const { key } = await createKey("read");
    await db.exec("UPDATE admin_api_keys SET created_at = now() - interval '8 days', expires_at = now() - interval '1 day'");
    expect((await call({ op: "overview" }, key)).status).toBe(401);
  });

  it("the break-glass SQL in the doc revokes every key", async () => {
    const { key } = await createKey("write");
    const doc = fs.readFileSync(path.join(root, "docs/software/17-admin-api-cli.md"), "utf8");
    const statement = doc.match(/```sql\r?\n([\s\S]*?)```/)![1];
    await db.exec(statement);
    expect((await call({ op: "overview" }, key)).status).toBe(401);
  });

  it("refuses when the database cannot be asked", async () => {
    const { key } = await createKey("read");
    databaseDown = true;
    expect((await call({ op: "overview" }, key)).status).toBe(503);
  });

  it("locks a client out after 10 wrong keys", async () => {
    const { key } = await createKey("read");
    for (let i = 0; i < 10; i++) await call({ op: "overview" }, unknownKey);
    expect((await call({ op: "overview" }, key)).status).toBe(429);
  });
});

describe("managing keys", () => {
  it("stores only a hash and never lists the key or the hash", async () => {
    const { key } = await createKey("read");
    const stored = JSON.stringify((await db.query("SELECT * FROM admin_api_keys")).rows);
    const logged = JSON.stringify((await db.query("SELECT * FROM admin_audit_log")).rows);
    expect(stored + logged).not.toContain(key.slice(4));
    const listed = await (await browser({ op: "key_list" })).text();
    expect(listed).toContain("test-read");
    expect(listed).not.toContain(key.slice(4));
    expect(listed).not.toContain("key_hash");
  });

  it("is only for editors", async () => {
    identity.mockResolvedValue({ status: "ok", userId: "u", email: "viewer@example.test" });
    for (const body of [{ op: "key_list" }, { op: "key_create", name: "x", scope: "read", days: 1 }]) {
      expect((await browser(body)).status).toBe(403);
    }
  });

  it.each([
    ["a write key longer than 30 days", { name: "x", scope: "write", days: 31 }],
    ["a read key longer than 90 days", { name: "x", scope: "read", days: 91 }],
    ["a name that could fake an author", { name: "x (boss@x.test)", scope: "read", days: 1 }],
    ["no expiry", { name: "x", scope: "read" }],
  ])("refuses %s", async (_what, input) => {
    expect((await browser({ op: "key_create", ...input })).status).toBe(400);
  });

  it("the database also caps how long a key lives", async () => {
    await expect(
      db.query("INSERT INTO admin_api_keys (name, scope, key_hash, created_by, expires_at) VALUES ('x','write','h','a', now() + interval '31 days')"),
    ).rejects.toThrow(/check constraint/);
  });

  it("logs create and revoke, and neither can be 'undone'", async () => {
    const { id } = await createKey("read");
    await browser({ op: "key_revoke", id });
    const entries = (await db.query("SELECT id, action FROM admin_audit_log ORDER BY created_at")).rows as { id: string; action: string }[];
    expect(entries.map((e) => e.action)).toEqual(["key_create", "key_revoke"]);
    for (const entry of entries) {
      expect(await (await browser({ op: "undo", audit_id: entry.id })).json()).toEqual({ status: "not_undoable" });
    }
  });
});

describe("scripts/admin-cli.mjs", () => {
  const READ = `mlk_${"r".repeat(43)}`;
  const WRITE = `mlk_${"w".repeat(43)}`;
  const received: { op: string; authorization: string }[] = [];
  let server: http.Server;
  let url = "";

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        received.push({ ...JSON.parse(body), authorization: String(request.headers.authorization) });
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({ status: "ok" }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  beforeEach(() => void (received.length = 0));

  const cli = (...args: string[]) => cliWith({}, ...args);
  const cliWith = (extra: Record<string, string>, ...args: string[]) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      // ADMIN_API_ENV_FILE: tests must never read the real secrets file.
      const env = { ...process.env, ADMIN_API_URL: url, ADMIN_API_READ_KEY: READ, ADMIN_API_WRITE_KEY: WRITE, ADMIN_API_PROXY: "", ADMIN_API_ENV_FILE: "none", ...extra };
      execFile("node", [path.join(root, "scripts/admin-cli.mjs"), ...args], { env }, (error, stdout, stderr) =>
        resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr }),
      );
    });

  it.each([
    [["set-cohort", "--ids", S1, "--to", "z", "--reason", "x"]],
    [["edit-session", S1, "--age", "70-79", "--reason", "x"]],
    [["rename-player", S1, "--name", "ผู้เล่น", "--reason", "x"]],
    [["undo", S1]],
  ])("sends nothing without --commit: %j", async (args) => {
    const result = await cli(...args);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.output).dry_run).toBe(true);
    expect(received).toEqual([]);
  });

  it("reads with the read token and writes with the write token", async () => {
    await cli("overview");
    await cli("rename-player", S1, "--name", 'ชื่อ "ใหม่" \\ ทดสอบ', "--reason", "x", "--commit");
    expect(received.map((r) => [r.op, r.authorization])).toEqual([
      ["overview", `Bearer ${READ}`],
      ["edit", `Bearer ${WRITE}`],
    ]);
    expect((received[1] as unknown as { values: { name: string } }).values.name).toBe('ชื่อ "ใหม่" \\ ทดสอบ');
  });

  it("refuses to send a key over plain http to another machine", async () => {
    const result = await cli("overview", "--url", "http://ageconnect.camt.cmu.ac.th");
    expect(result.code).toBe(1);
    expect(result.output).toMatch(/must start with https/);
  });

  it("goes through a SOCKS5 proxy, which also resolves the host name", async () => {
    let asked = "";
    // Just enough SOCKS5 to accept one connection and pass it on to the stub server.
    const proxy = net.createServer((client) => {
      client.once("data", () => {
        client.write(Buffer.from([5, 0]));
        client.once("data", (connect) => {
          asked = connect.subarray(5, 5 + connect[4]).toString();
          const upstream = net.connect(Number(new URL(url).port), "127.0.0.1", () => {
            client.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
            client.pipe(upstream).pipe(client);
          });
        });
      });
    });
    await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
    const address = `127.0.0.1:${(proxy.address() as net.AddressInfo).port}`;
    const result = await cli("overview", "--url", "https://ml-admin.invalid", "--proxy", address);
    proxy.close();
    // The stub speaks plain HTTP, so the TLS handshake fails after the proxy has done its part.
    expect(asked).toBe("ml-admin.invalid");
    expect(result.output).toMatch(/cannot reach the server/);
  });

  it("takes the keys from the secrets env file, including one with Windows line endings", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ml-admin-")), ".env");
    fs.writeFileSync(file, `OTHER=1\r\nADMIN_API_READ_KEY=${READ}\r\nADMIN_API_WRITE_KEY=${WRITE}\r\n`);
    const fromFile = { ADMIN_API_READ_KEY: "", ADMIN_API_WRITE_KEY: "", ADMIN_API_ENV_FILE: file };
    await cliWith(fromFile, "overview");
    await cliWith(fromFile, "undo", S1, "--commit");
    fs.rmSync(path.dirname(file), { recursive: true });
    expect(received.map((r) => r.authorization)).toEqual([`Bearer ${READ}`, `Bearer ${WRITE}`]);
  });

  it("finds a key pasted below the empty lines of the secrets file", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ml-admin-")), ".env");
    const fromFile = { ADMIN_API_READ_KEY: "", ADMIN_API_WRITE_KEY: "", ADMIN_API_ENV_FILE: file };
    fs.writeFileSync(file, "# comment\r\nADMIN_API_READ_KEY=\r\nADMIN_API_WRITE_KEY=\r\n");
    expect((await cliWith(fromFile, "overview")).output).toMatch(/no read key/);
    fs.appendFileSync(file, `ADMIN_API_READ_KEY=${READ}\r\n`);
    await cliWith(fromFile, "overview");
    fs.rmSync(path.dirname(file), { recursive: true });
    expect(received.map((r) => r.authorization)).toEqual([`Bearer ${READ}`]);
  });

  it("never prints a key", async () => {
    const result = await cli("set-cohort", "--ids", S1, "--to", "z", "--reason", "x");
    expect(result.output).not.toContain(WRITE);
    expect(result.output).not.toContain(READ);
  });
});
