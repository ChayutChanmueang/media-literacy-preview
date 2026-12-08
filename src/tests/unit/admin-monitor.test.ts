// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseMonitorQuery, readMonitorSnapshot } from "@/lib/adminMonitor";

const { mockGetAdminIdentity, mockCreateSupabaseServerClient, mockGetDatabasePool } = vi.hoisted(() => ({
  mockGetAdminIdentity: vi.fn(),
  mockCreateSupabaseServerClient: vi.fn(),
  mockGetDatabasePool: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mockCreateSupabaseServerClient,
  getAdminIdentity: mockGetAdminIdentity,
}));

vi.mock("@/lib/database", () => ({
  getDatabasePool: mockGetDatabasePool,
}));

const S_RES = "11111111-1111-4111-8111-111111111111";
const S_NORM = "22222222-2222-4222-8222-222222222222";

describe("admin live monitor (PGlite)", () => {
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
    vi.unstubAllEnvs();
    mockGetAdminIdentity.mockReset();
    mockCreateSupabaseServerClient.mockReset();
    mockGetDatabasePool.mockReset();
    await db.exec(`
      DELETE FROM self_assessment_answers;
      DELETE FROM self_assessment_submissions;
      DELETE FROM action_logs;
      DELETE FROM sessions;
    `);
  });

  it("parses query params safely with defaults", () => {
    expect(parseMonitorQuery(new URLSearchParams())).toEqual({
      windowMinutes: 60,
      appMode: "all",
      cohortCode: null,
    });
    expect(parseMonitorQuery(new URLSearchParams("windowMinutes=999&appMode=research&cohortCode=chiangmai"))).toEqual({
      windowMinutes: 60,
      appMode: "research",
      cohortCode: "chiangmai",
    });
    expect(parseMonitorQuery(new URLSearchParams("windowMinutes=15&appMode=normal"))).toEqual({
      windowMinutes: 15,
      appMode: "normal",
      cohortCode: null,
    });
  });

  it("aggregates summary, timeline, top events, cohorts, and recent feed with filters", async () => {
    const now = new Date();
    const recent1 = new Date(now.getTime() - 2 * 60_000).toISOString();
    const recent2 = new Date(now.getTime() - 1 * 60_000).toISOString();
    const old = new Date(now.getTime() - 120 * 60_000).toISOString();

    await db.query(
      `INSERT INTO public.sessions (id, age_range, location_consent, app_mode, cohort_code, created_at)
       VALUES ($1, '60-69', true, 'research', 'camt-aug', $2),
              ($3, '70-79', false, 'normal', NULL, $4)`,
      [S_RES, recent1, S_NORM, old],
    );
    await db.query(
      `INSERT INTO public.action_logs (session_id, event_name, page_url, created_at)
       VALUES ($1, 'consent_submitted', '/consent/location', $2),
              ($1, 'video_started', '/lessons/topic-1/video', $3),
              ($4, 'landing_view', '/', $5)`,
      [S_RES, recent1, recent2, S_NORM, old],
    );
    await db.query(
      `INSERT INTO public.self_assessment_submissions (submission_uuid, session_id, phase, item_set, submitted_at, app_mode)
       VALUES ('33333333-3333-4333-8333-333333333333', $1, 'pre', 'sa-v1', $2, 'research')`,
      [S_RES, recent2],
    );

    const allIn60m = await readMonitorSnapshot(db as never, { windowMinutes: 60, appMode: "all", cohortCode: null }, now);
    expect(allIn60m.summary).toEqual({
      totalSessions: 1,
      researchSessions: 1,
      normalSessions: 0,
      registeredSessions: 1,
      totalEvents: 2,
      preAssessments: 1,
      postAssessments: 0,
    });
    expect(allIn60m.topEvents).toEqual([
      { eventName: "consent_submitted", count: 1 },
      { eventName: "video_started", count: 1 },
    ]);
    expect(allIn60m.cohorts).toEqual([{ appMode: "research", cohortCode: "camt-aug", sessions: 1 }]);
    expect(allIn60m.timeline.length).toBeGreaterThanOrEqual(1);
    expect(allIn60m.recentEvents[0]?.eventName).toBe("video_started");

    const allIn24h = await readMonitorSnapshot(db as never, { windowMinutes: 1440, appMode: "all", cohortCode: null }, now);
    expect(allIn24h.summary.totalSessions).toBe(2);
    expect(allIn24h.summary.normalSessions).toBe(1);
  });

  it("enforces /admin auth and returns 200 JSON from GET /api/admin/monitor", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    vi.stubEnv("DATABASE_URL", "postgres://postgres:pass@db:5432/postgres");

    mockCreateSupabaseServerClient.mockResolvedValue({});
    const { GET } = await import("@/app/api/admin/monitor/route");

    mockGetAdminIdentity.mockResolvedValueOnce({ status: "anonymous" });
    const unauth = await GET(new NextRequest("http://localhost/api/admin/monitor"));
    expect(unauth.status).toBe(401);

    mockGetAdminIdentity.mockResolvedValueOnce({ status: "ok", userId: "u1", email: "staff@camt.local" });
    mockGetDatabasePool.mockReturnValue({
      connect: async () => ({
        query: (text: string, values?: unknown[]) => db.query(text, values),
        release: () => {},
      }),
    });

    const ok = await GET(new NextRequest("http://localhost/api/admin/monitor?windowMinutes=60&appMode=research"));
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.summary).toBeDefined();
    expect(Array.isArray(body.timeline)).toBe(true);
  });
});
