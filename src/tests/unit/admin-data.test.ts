// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildChunks, chunkTable, MAX_CHUNK_BYTES, type Manifest } from "@/lib/adminData/bundle";
import { ADMIN_OPS, canEdit } from "@/lib/adminData/ops";
import { bindTestQuery, callRpc } from "@/lib/dataApi";

const { identity } = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}), getAdminIdentity: identity }));

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const NEW_SESSION = "33333333-3333-4333-8333-333333333333";
const SUB = "44444444-4444-4444-8444-444444444444";
const LOG = "55555555-5555-4555-8555-555555555555";
const IMPORT = "99999999-9999-4999-8999-999999999999";
const ELDERLY_SUB = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ACTOR = "editor@example.test";

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, "../../..", file), "utf8");

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await db.exec(read("docs/supabase-schema.sql"));
  await db.exec(read("docs/sql/admin-data.sql"));
  await db.exec(read("docs/sql/admin-data.sql")); // applying twice must be safe
  bindTestQuery((text, values) => db.query(text, values) as never);
});

afterAll(async () => {
  bindTestQuery(null);
  await db.close();
});

beforeEach(async () => {
  await db.exec(`
    DELETE FROM admin_audit_log; DELETE FROM admin_import_chunks;
    DELETE FROM self_assessment_submissions; DELETE FROM elderly_self_assessment_submissions; DELETE FROM action_logs; DELETE FROM player_info; DELETE FROM sessions;
  `);
  await db.query("INSERT INTO sessions (id, age_range, cohort_code) VALUES ($1, '60-69', 'a'), ($2, '70-79', NULL)", [S1, S2]);
});

const cohortOf = async (id: string) =>
  ((await db.query("SELECT cohort_code FROM sessions WHERE id = $1", [id])).rows[0] as { cohort_code: string | null }).cohort_code;
const count = async (table: string) => Number(((await db.query(`SELECT count(*) AS n FROM ${table}`)).rows[0] as { n: number }).n);

const setCohort = (ids: string[], cohort: string | null) =>
  callRpc<{ status: string; audit_id: string; changed: number; missing: number }>("admin_apply_edit", {
    actor: ACTOR,
    reason: "test data",
    kind: "set_cohort",
    ids,
    values: { cohort_code: cohort },
  });
const undo = (audit_id: string) => callRpc<{ status: string }>("admin_undo_edit", { actor: ACTOR, audit_id });

describe("browse", () => {
  it("counts sessions per cohort and filters, including sessions with no cohort", async () => {
    const overview = await callRpc<{ cohorts: { cohort_code: string | null; sessions: number }[] }>("admin_overview", {});
    expect(Object.fromEntries(overview.cohorts.map((c) => [String(c.cohort_code), c.sessions]))).toEqual({ a: 1, null: 1 });

    const search = (extra: object) => callRpc<{ total: number; rows: { id: string }[] }>("admin_search_sessions", { limit: 50, offset: 0, ...extra });
    expect((await search({})).total).toBe(2);
    expect((await search({ cohort: "a" })).rows.map((r) => r.id)).toEqual([S1]);
    expect((await search({ cohort: null })).rows.map((r) => r.id)).toEqual([S2]);
    expect((await search({ id_prefix: "2222" })).rows.map((r) => r.id)).toEqual([S2]);
  });
});

describe("fixed edits", () => {
  it("changes rows, records before and after, and undo restores them", async () => {
    const result = await setCohort([S1, S2, NEW_SESSION], "zz-test");
    expect(result).toMatchObject({ status: "ok", changed: 2, missing: 1 });
    expect([await cohortOf(S1), await cohortOf(S2)]).toEqual(["zz-test", "zz-test"]);

    expect(await undo(result.audit_id)).toMatchObject({ status: "ok" });
    expect([await cohortOf(S1), await cohortOf(S2)]).toEqual(["a", null]);
    expect(await undo(result.audit_id)).toMatchObject({ status: "already_undone" });
  });

  it("refuses to undo when a later edit changed one of the rows, and changes nothing", async () => {
    const first = await setCohort([S1, S2], "b");
    await setCohort([S2], "c");
    expect(await undo(first.audit_id)).toMatchObject({ status: "conflict", conflicts: 1 });
    expect([await cohortOf(S1), await cohortOf(S2)]).toEqual(["b", "c"]);
  });

  it("does not log an edit that changes nothing", async () => {
    expect(await setCohort([S1], "a")).toMatchObject({ status: "no_change" });
    expect(await count("admin_audit_log")).toBe(0);
  });

  it("edits only the columns of its kind", async () => {
    await expect(
      callRpc("admin_apply_edit", { actor: ACTOR, reason: "x", kind: "set_cohort", ids: [S1], values: { age_range: "1" } }),
    ).rejects.toThrow(/values must only contain/);
    await callRpc("admin_apply_edit", { actor: ACTOR, reason: "x", kind: "edit_session", ids: [S1], values: { selected_district: "ป่าซาง" } });
    const row = (await db.query("SELECT age_range, cohort_code, selected_district FROM sessions WHERE id = $1", [S1])).rows[0];
    expect(row).toEqual({ age_range: "60-69", cohort_code: "a", selected_district: "ป่าซาง" });
  });

  it("renames a leaderboard player and can undo it", async () => {
    const player = (
      await db.query(
        "INSERT INTO player_info (name, gid, score, player_uuid, attempt_uuid) VALUES ('คำหยาบ', 'G19', 5, gen_random_uuid(), gen_random_uuid()) RETURNING id",
      )
    ).rows[0] as { id: string };
    const edit = await callRpc<{ audit_id: string }>("admin_apply_edit", {
      actor: ACTOR, reason: "rude name", kind: "rename_player", ids: [player.id], values: { name: "ผู้เล่น" },
    });
    const name = async () => ((await db.query("SELECT name FROM player_info WHERE id = $1", [player.id])).rows[0] as { name: string }).name;
    expect(await name()).toBe("ผู้เล่น");
    await undo(edit.audit_id);
    expect(await name()).toBe("คำหยาบ");
  });
});

// A bundle shaped like `cloud-to-camt.cjs export`: one existing session, one new one with children.
const SESSION_COLS = ["id", "age_range", "role", "location_consent", "created_at", "app_mode", "cohort_code"];
const session = (id: string) => ({ id, age_range: "60-69", role: "elder", location_consent: false, created_at: "2026-12-09T03:00:00Z", app_mode: "research", cohort_code: "field" });

function bundle(logSession = NEW_SESSION) {
  const data: Record<string, Record<string, unknown>[]> = {
    sessions: [session(S1), session(NEW_SESSION)],
    action_logs: [{ id: LOG, session_id: logSession, event_name: "x'; --$$", payload: { ก: 1 }, created_at: "2026-12-09T03:01:00Z" }],
    self_assessment_submissions: [
      { submission_uuid: SUB, session_id: NEW_SESSION, phase: "pre", item_set: "sa-v2", submitted_at: "2026-12-09T03:02:00Z", received_at: "2026-12-09T03:02:00Z", app_mode: "research", is_dev_skip: false, source: "client", client_meta: {} },
    ],
    self_assessment_answers: [{ submission_uuid: SUB, item_set: "sa-v2", item_id: "sa2-01", value: 4, shown_position: 1 }],
    elderly_self_assessment_submissions: [
      { submission_uuid: ELDERLY_SUB, session_id: S1, phase: "pre", item_set: "sa-v4", submitted_at: "2026-12-17T03:02:00Z", received_at: "2026-12-17T03:02:00Z", app_mode: "research", is_dev_skip: false, source: "client", client_meta: {} },
    ],
    elderly_self_assessment_answers: [{ submission_uuid: ELDERLY_SUB, item_set: "sa-v4", item_id: "sa4-01", value: 5, shown_position: 1 }],
  };
  const manifest: Manifest = { source: "test", tables: {}, seed: {} };
  for (const [table, rows] of Object.entries(data)) {
    manifest.tables[table] = { rows: rows.length, columns: table === "sessions" ? SESSION_COLS : Object.keys(rows[0]) };
  }
  const files = new Map(Object.entries(data).map(([t, rows]) => [`${t}.ndjson`, rows.map((r) => JSON.stringify(r)).join("\n")]));
  return { manifest, files };
}

async function stage({ manifest, files }: ReturnType<typeof bundle>) {
  for (const chunk of buildChunks(manifest, files)) {
    await callRpc("admin_import_stage", { actor: ACTOR, import_id: IMPORT, ...chunk });
  }
}
type RunResult = { status: string; message?: string; tables?: { table: string; new: number; existing: number }[] };
const run = (manifest: Manifest, commit: boolean) =>
  callRpc<RunResult>("admin_import_run", { actor: ACTOR, import_id: IMPORT, commit, manifest });

describe("bundle import", () => {
  it("dry run reports what would happen and writes nothing", async () => {
    const b = bundle();
    await stage(b);
    const result = await run(b.manifest, false);
    expect(result.status).toBe("dry_run_ok");
    expect(result.tables).toContainEqual({ table: "sessions", rows: 2, new: 1, existing: 1 });
    expect(await count("sessions")).toBe(2);
    expect(await count("action_logs")).toBe(0);
    expect(await count("admin_audit_log")).toBe(0);
  });

  it("commit inserts new rows, leaves existing rows untouched, logs it and clears the staged data", async () => {
    const b = bundle();
    await stage(b);
    expect((await run(b.manifest, true)).status).toBe("committed");
    expect(await count("sessions")).toBe(3);
    expect(await count("self_assessment_answers")).toBe(1);
    expect(await count("elderly_self_assessment_answers")).toBe(1);
    // both tracks show up on the browse page
    const detail = async (id: string) =>
      (await callRpc<{ submissions: { research_track: string; answered: number }[] }>("admin_get_session", { session_id: id })).submissions;
    expect(await detail(NEW_SESSION)).toMatchObject([{ research_track: "research", answered: 1 }]);
    expect(await detail(S1)).toMatchObject([{ research_track: "elderly_research_v1", answered: 1 }]);
    const found = await callRpc<{ rows: { id: string; has_pre: boolean }[] }>("admin_search_sessions", { limit: 50, offset: 0 });
    expect(found.rows.filter((r) => r.has_pre).map((r) => r.id).sort()).toEqual([S1, NEW_SESSION].sort());
    expect(await cohortOf(S1)).toBe("a"); // not overwritten by the bundle's 'field'
    expect(await count("admin_import_chunks")).toBe(0);
    expect(await count("admin_audit_log")).toBe(1);

    await stage(b);
    const again = await run(b.manifest, true);
    expect(again.tables?.every((t) => t.new === 0)).toBe(true);
  });

  it("keeps nothing when any row fails", async () => {
    const b = bundle("66666666-6666-4666-8666-666666666666"); // log points at a session that does not exist
    await stage(b);
    const result = await run(b.manifest, true);
    expect(result.status).toBe("failed");
    expect(result.message).toMatch(/^action_logs:/);
    expect(await count("sessions")).toBe(2);
  });

  it("fails instead of silently dropping a row that clashes with a different existing row", async () => {
    await db.query(
      "INSERT INTO self_assessment_submissions (submission_uuid, session_id, phase, item_set, submitted_at, app_mode) VALUES (gen_random_uuid(), $1, 'pre', 'sa-v2', now(), 'research')",
      [S1],
    );
    const b = bundle();
    b.files.set(
      "self_assessment_submissions.ndjson",
      b.files.get("self_assessment_submissions.ndjson")!.replace(NEW_SESSION, S1), // S1 already has a 'pre'
    );
    await stage(b);
    const result = await run(b.manifest, true);
    expect(result.status).toBe("failed");
    expect(result.message).toMatch(/self_assessment_submissions: 1 rows would be dropped/);
    expect(await count("sessions")).toBe(2);
  });

  it("refuses an incomplete upload", async () => {
    const b = bundle();
    await callRpc("admin_import_stage", { actor: ACTOR, import_id: IMPORT, ...chunkTable("sessions", b.files.get("sessions.ndjson")!)[0] });
    expect((await run(b.manifest, true)).message).toMatch(/action_logs: uploaded 0 rows/);
  });

  it("refuses when the reference questions differ", async () => {
    const b = bundle();
    b.manifest.seed = { self_assessment_item_sets: { rows: [{ item_set: "other", item_count: 1 }] } };
    await stage(b);
    expect((await run(b.manifest, true)).message).toMatch(/reference table self_assessment_item_sets differs/);
  });
});

describe("upload chunks", () => {
  it("splits by size without losing or reordering rows", () => {
    const lines = Array.from({ length: 50 }, (_, i) => JSON.stringify({ i, pad: "ก".repeat(10_000) })).join("\n");
    const chunks = chunkTable("action_logs", lines);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.map((c) => c.seq)).toEqual(chunks.map((_, i) => i));
    expect(chunks.flatMap((c) => c.rows.map((r) => r.i))).toEqual(Array.from({ length: 50 }, (_, i) => i));
    for (const c of chunks) expect(Buffer.byteLength(JSON.stringify(c.rows))).toBeLessThanOrEqual(MAX_CHUNK_BYTES);
  });

  it("rejects a folder with a missing or short file", () => {
    const b = bundle();
    b.files.delete("action_logs.ndjson");
    expect(() => buildChunks(b.manifest, b.files)).toThrow(/action_logs/);
  });
});

describe("POST /api/admin/data permissions", () => {
  const call = async (body: object, origin = "http://localhost") => {
    const { POST } = await import("@/app/api/admin/data/route");
    return POST(new NextRequest("http://localhost/api/admin/data", { method: "POST", headers: { origin, host: "localhost" }, body: JSON.stringify(body) }));
  };
  const edit = { op: "edit", kind: "set_cohort", ids: [S1], reason: "x", values: { cohort_code: "z" } };

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
    vi.stubEnv("ADMIN_EDITOR_EMAILS", ` Other@x.test, ${ACTOR.toUpperCase()}`);
    identity.mockResolvedValue({ status: "ok", userId: "u", email: ACTOR });
  });

  it("lets staff read but only listed editors write", async () => {
    identity.mockResolvedValue({ status: "ok", userId: "u", email: "viewer@x.test" });
    expect((await call({ op: "overview" })).status).toBe(200);
    const denied = await call(edit);
    expect(denied.status).toBe(403);
    expect(await cohortOf(S1)).toBe("a");
  });

  it("records the signed-in editor, ignoring any actor sent by the browser", async () => {
    expect((await call({ ...edit, actor: "someone-else" })).status).toBe(200);
    expect(((await db.query("SELECT actor FROM admin_audit_log")).rows[0] as { actor: string }).actor).toBe(ACTOR);
  });

  it("rejects signed-out visitors, other origins and unknown operations", async () => {
    expect((await call(edit, "http://evil.test")).status).toBe(403);
    expect((await call({ op: "drop_table" })).status).toBe(400);
    identity.mockResolvedValue({ status: "anonymous" });
    expect((await call({ op: "overview" })).status).toBe(401);
  });

  it("nobody can write when the editor list is empty", () => {
    expect(canEdit(ACTOR, "")).toBe(false);
    expect(canEdit(null, ACTOR)).toBe(false);
    expect(Object.values(ADMIN_OPS).filter((o) => !o.write).map((o) => o.rpc)).not.toContain("admin_apply_edit");
  });
});
