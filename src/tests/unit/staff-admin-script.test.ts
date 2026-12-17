// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  buildConsoleSnippet,
  parseCliArgs,
  purgeTestSessions,
  readDbStatus,
  readSessionsSummary,
  resolveGatewayUrl,
} from "../../../scripts/staff-admin.mjs";

const S_TEST = "11111111-1111-4111-8111-111111111111";
const S_PROD = "22222222-2222-4222-8222-222222222222";

describe("scripts/staff-admin.mjs", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(fs.readFileSync(path.resolve(__dirname, "../../../docs/supabase-schema.sql"), "utf8"));
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await db.exec(`
      DELETE FROM self_assessment_answers;
      DELETE FROM self_assessment_submissions;
      DELETE FROM lesson_progress;
      DELETE FROM action_logs;
      DELETE FROM sessions;
    `);
  });

  it("parses CLI commands and --key value / --flag arguments", () => {
    expect(parseCliArgs(["users:create", "--email", "a@b.com", "--password=secret"])).toEqual({
      command: "users:create",
      flags: { email: "a@b.com", password: "secret" },
    });
    expect(parseCliArgs(["sessions:purge-test", "--cohort", "smoke", "--confirm"])).toEqual({
      command: "sessions:purge-test",
      flags: { cohort: "smoke", confirm: true },
    });
  });

  it("resolves internal gateway URL in priority order", () => {
    expect(resolveGatewayUrl({ SUPABASE_INTERNAL_URL: "http://kong:8000/", SUPABASE_URL: "http://other:8000" })).toBe(
      "http://kong:8000",
    );
    expect(resolveGatewayUrl({ SUPABASE_URL: "http://kong:8000" })).toBe("http://kong:8000");
    expect(resolveGatewayUrl({})).toBe("http://kong:8000");
  });

  it("generates Portainer Console one-liner snippets", () => {
    const cmd = buildConsoleSnippet("users:create", { email: "staff@camt.local", password: "PassWord123" });
    expect(cmd).toContain("/auth/v1/admin/users");
    expect(cmd).toContain("staff@camt.local");
    expect(buildConsoleSnippet("unknown")).toBeNull();
  });

  it("reads DB status, sessions summary, and purges only targeted cohort sessions", async () => {
    await db.query(
      `INSERT INTO public.sessions (id, age_range, location_consent, app_mode, cohort_code)
       VALUES ($1, '60-69', true, 'research', 'smoke-test'),
              ($2, '70-79', true, 'research', 'real-cohort')`,
      [S_TEST, S_PROD],
    );
    await db.query(`INSERT INTO public.action_logs (session_id, event_name) VALUES ($1, 'e1'), ($2, 'e2')`, [S_TEST, S_PROD]);
    await db.query(
      `INSERT INTO public.self_assessment_submissions (submission_uuid, session_id, phase, item_set, submitted_at, app_mode)
       VALUES ('33333333-3333-4333-8333-333333333333', $1, 'pre', 'sa-v1', NOW(), 'research')`,
      [S_TEST],
    );
    await db.query(
      `INSERT INTO public.elderly_self_assessment_submissions (submission_uuid, session_id, phase, item_set, submitted_at, app_mode)
       VALUES ('44444444-4444-4444-8444-444444444444', $1, 'pre', 'sa-v4', NOW(), 'research')`,
      [S_TEST],
    );

    const status = await readDbStatus(db);
    expect(status.sessionCols).toEqual(["app_mode", "cohort_code", "device_metadata"]);
    expect(status.rpcs.length).toBe(6);

    const summary = await readSessionsSummary(db);
    expect(summary).toHaveLength(2);

    const dryRun = await purgeTestSessions(db, { cohort: "smoke-test", confirm: false });
    expect(dryRun).toEqual({ matchedSessions: 1, deletedSessions: 0, dryRun: true });

    const purged = await purgeTestSessions(db, { cohort: "smoke-test", confirm: true });
    expect(purged).toEqual({ matchedSessions: 1, deletedSessions: 1, dryRun: false });

    const remaining = (await db.query<{ id: string }>("SELECT id::text AS id FROM public.sessions")).rows;
    expect(remaining).toEqual([{ id: S_PROD }]);
  });
});
