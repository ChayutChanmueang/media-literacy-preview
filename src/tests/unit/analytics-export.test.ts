// @vitest-environment node
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetDatabasePool, mockGetAdminIdentity, mockCreateSupabaseServerClient } = vi.hoisted(() => ({
  mockGetDatabasePool: vi.fn(),
  mockGetAdminIdentity: vi.fn(),
  mockCreateSupabaseServerClient: vi.fn(),
}));

vi.mock("@/lib/database", () => ({
  getDatabasePool: mockGetDatabasePool,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mockCreateSupabaseServerClient,
  getAdminIdentity: mockGetAdminIdentity,
}));

import { GET as analyticsExportGet } from "@/app/api/analytics/export/route";
import { POST as adminExportPost } from "@/app/api/admin/export/route";

const root = path.resolve(__dirname, "../../..");
const schemaSql = fs.readFileSync(path.join(root, "docs/supabase-schema.sql"), "utf8");

const S_RESEARCH_A = "11111111-1111-4111-8111-111111111111";
const S_RESEARCH_B = "22222222-2222-4222-8222-222222222222";
const S_NORMAL = "33333333-3333-4333-8333-333333333333";
const S_MISSING = "99999999-9999-4999-8999-999999999999";

const SUB_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SUB_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const Q_OPT_A_CORRECT = "10000000-0000-4000-8000-000000000001";
const Q_OPT_A_WRONG = "10000000-0000-4000-8000-000000000002";
const ATTEMPT_A = "20000000-0000-4000-8000-000000000001";
const ATTEMPT_B = "20000000-0000-4000-8000-000000000002";

/** Minimal RFC 4180 parser for BOM + CRLF CSV output. */
function parseCsv(text: string): Record<string, string>[] {
  const body = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\r" && body[i + 1] === "\n") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
      i++;
    } else {
      field += ch;
    }
  }
  const [header, ...rows] = records;
  return rows.map((row) => Object.fromEntries(header.map((col, idx) => [col, row[idx] ?? ""])));
}

describe("GET /api/analytics/export", () => {
  let db: PGlite;
  let txLog: string[];
  let releaseSpy: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(schemaSql);

    await db.query(
      `INSERT INTO public.sessions
         (id, age_range, role, location_consent, selected_district, selected_sub_district, app_mode, cohort_code, created_at)
       VALUES
         ($1, '60-69', 'elder', true, 'เมืองเชียงใหม่', 'สุเทพ', 'research', 'camt-dec', '2026-12-02T03:00:00Z'),
         ($2, '70-79', 'leader', false, 'เมืองแพร่', 'ในเวียง', 'research', 'camt-jan', '2026-12-10T03:00:00Z'),
         ($3, '50-59', 'elder', true, 'เมืองน่าน', 'ในเวียง', 'normal', NULL, '2026-12-05T03:00:00Z')`,
      [S_RESEARCH_A, S_RESEARCH_B, S_NORMAL],
    );

    await db.query(
      `INSERT INTO public.action_logs (session_id, event_name, page_url, payload, created_at) VALUES
         ($1, 'landing_page_view', '/', '{"source":"line"}', '2026-12-02T03:01:00Z'),
         ($1, 'play_video', '/lessons/topic-1/video', '{"topic":"topic-1"}', '2026-12-02T03:05:00Z'),
         ($2, 'landing_page_view', '/', '{"source":"web"}', '2026-12-10T03:01:00Z'),
         ($3, 'game_start', '/lessons/topic-1/game', '{"game":"G1"}', '2026-12-05T03:10:00Z')`,
      [S_RESEARCH_A, S_RESEARCH_B, S_NORMAL],
    );

    await db.query(
      `INSERT INTO public.self_assessment_submissions
         (submission_uuid, session_id, phase, item_set, started_at, submitted_at, app_mode, is_dev_skip)
       VALUES
         ($1, $3, 'pre', 'sa-v1', '2026-12-02T03:02:00Z', '2026-12-02T03:04:00Z', 'research', false),
         ($2, $4, 'pre', 'sa-v1', '2026-12-10T03:02:00Z', '2026-12-10T03:04:00Z', 'research', false)`,
      [SUB_A, SUB_B, S_RESEARCH_A, S_RESEARCH_B],
    );

    await db.query(
      `INSERT INTO public.self_assessment_answers (submission_uuid, item_set, item_id, value, shown_position) VALUES
         ($1, 'sa-v1', 'sa-01', 4, 1),
         ($1, 'sa-v1', 'sa-02', 5, 2),
         ($2, 'sa-v1', 'sa-01', 2, 1)`,
      [SUB_A, SUB_B],
    );

    await db.query(
      `INSERT INTO public.quiz_questions (id, test_type, question_text, sort_order) VALUES
         ('pre-q1', 'pretest', 'ข่าวปลอมสังเกตอย่างไร', 1)`,
    );
    await db.query(
      `INSERT INTO public.quiz_options (id, question_id, option_text, is_correct) VALUES
         ($1, 'pre-q1', 'ตรวจสอบแหล่งที่มา', true),
         ($2, 'pre-q1', 'แชร์ทันที', false)`,
      [Q_OPT_A_CORRECT, Q_OPT_A_WRONG],
    );
    await db.query(
      `INSERT INTO public.quiz_attempts (id, session_id, test_type, score, completed_at) VALUES
         ($1, $3, 'pretest', 1, '2026-12-02T03:15:00Z'),
         ($2, $4, 'pretest', 0, '2026-12-05T03:15:00Z')`,
      [ATTEMPT_A, ATTEMPT_B, S_RESEARCH_A, S_NORMAL],
    );
    await db.query(
      `INSERT INTO public.quiz_answers (attempt_id, question_id, selected_option_id, is_correct, created_at) VALUES
         ($1, 'pre-q1', $3, true, '2026-12-02T03:14:00Z'),
         ($2, 'pre-q1', $4, false, '2026-12-05T03:14:00Z')`,
      [ATTEMPT_A, ATTEMPT_B, Q_OPT_A_CORRECT, Q_OPT_A_WRONG],
    );
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(() => {
    txLog = [];
    releaseSpy = vi.fn();
    mockGetDatabasePool.mockReturnValue({
      connect: async () => ({
        query: async (text: string, values?: unknown[]) => {
          const trimmed = text.trim();
          if (trimmed === "BEGIN READ ONLY" || trimmed === "COMMIT" || trimmed === "ROLLBACK") {
            txLog.push(trimmed);
          }
          return db.query(text, values);
        },
        release: releaseSpy,
      }),
    });
    vi.stubEnv("ANALYTICS_EXPORT_KEY", "test-secret-key-123");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const callGet = (query = "", headers: Record<string, string> = { Authorization: "Bearer test-secret-key-123" }) =>
    analyticsExportGet(new NextRequest(`http://localhost/api/analytics/export${query}`, { headers }));

  describe("authentication", () => {
    it("returns 404 when ANALYTICS_EXPORT_KEY is unset or blank", async () => {
      vi.stubEnv("ANALYTICS_EXPORT_KEY", "");
      const res = await callGet();
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "analytics_export_disabled" });

      vi.stubEnv("ANALYTICS_EXPORT_KEY", "   ");
      const resBlank = await callGet();
      expect(resBlank.status).toBe(404);
      expect(await resBlank.json()).toEqual({ error: "analytics_export_disabled" });
    });

    it("returns 401 when Authorization header is missing, malformed, or wrong", async () => {
      for (const headers of [
        {},
        { Authorization: "Basic dXNlcjpwYXNz" },
        { Authorization: "Bearer wrong-key" },
        { Authorization: "Bearer test-secret-key-123-extra" },
        { Authorization: "Bearer test-secret-key-12" },
      ]) {
        const res = await callGet("", headers);
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "unauthorized" });
      }
    });

    it("returns 200 when valid Bearer token is provided", async () => {
      const res = await callGet();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.dataset).toBe("action_logs");
      expect(body.count).toBe(4);
      expect(txLog).toEqual(["BEGIN READ ONLY", "COMMIT"]);
      expect(releaseSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("query validation", () => {
    it("rejects invalid dataset, date, app_mode, and format with 400", async () => {
      expect((await callGet("?dataset=unknown")).status).toBe(400);
      expect((await callGet("?from=not-a-date")).status).toBe(400);
      expect((await callGet("?to=2026-99-99")).status).toBe(400);
      expect((await callGet("?app_mode=staging")).status).toBe(400);
      expect((await callGet("?format=xml")).status).toBe(400);
    });
  });

  describe("dataset queries and formats", () => {
    it("exports sessions with app_mode, cohort_code, from/to filters in JSON and CSV", async () => {
      const res = await callGet("?dataset=sessions&app_mode=research&cohort_code=camt-dec&from=2026-12-01T00:00:00Z&to=2026-12-03T00:00:00Z");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.dataset).toBe("sessions");
      expect(body.count).toBe(1);
      expect(body.rows[0]).toMatchObject({
        id: S_RESEARCH_A,
        age_range: "60-69",
        role: "elder",
        location_consent: true,
        selected_district: "เมืองเชียงใหม่",
        selected_sub_district: "สุเทพ",
        app_mode: "research",
        cohort_code: "camt-dec",
      });

      const csvRes = await callGet("?dataset=sessions&format=csv&app_mode=normal");
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("content-type")).toBe("text/csv; charset=utf-8");
      expect(csvRes.headers.get("content-disposition")).toBe('attachment; filename="sessions.csv"');
      const csvRows = parseCsv(await csvRes.text());
      expect(csvRows).toHaveLength(1);
      expect(csvRows[0]).toMatchObject({ id: S_NORMAL, app_mode: "normal" });
    });

    it("exports action_logs joined with sessions and supports filters and CSV", async () => {
      const res = await callGet("?dataset=action_logs&app_mode=research&cohort_code=camt-dec&from=2026-12-02T03:02:00Z");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.count).toBe(1);
      expect(body.rows[0]).toMatchObject({
        session_id: S_RESEARCH_A,
        event_name: "play_video",
        app_mode: "research",
        cohort_code: "camt-dec",
      });

      const csvRes = await callGet("?dataset=action_logs&format=csv&cohort_code=camt-jan");
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("content-disposition")).toBe('attachment; filename="action_logs.csv"');
      const csvRows = parseCsv(await csvRes.text());
      expect(csvRows).toHaveLength(1);
      expect(csvRows[0]).toMatchObject({ session_id: S_RESEARCH_B, event_name: "landing_page_view", cohort_code: "camt-jan" });
    });

    it("filters every dataset by research track and rejects an unknown one", async () => {
      const total = async (query: string) => (await (await callGet(query)).json()).count;
      for (const dataset of ["sessions", "action_logs", "self_assessment", "quiz"]) {
        expect(await total(`?dataset=${dataset}&track=research`)).toBe(await total(`?dataset=${dataset}&app_mode=research`));
        expect(await total(`?dataset=${dataset}&track=elderly_research_v1`)).toBe(0);
      }
      expect((await callGet("?dataset=sessions&track=other")).status).toBe(400);
    });

    it("exports self_assessment joined rows with filters in JSON and CSV", async () => {
      const res = await callGet("?dataset=self_assessment&app_mode=research&cohort_code=camt-dec");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.dataset).toBe("self_assessment");
      expect(body.count).toBe(2);
      expect(body.rows.map((r: { item_id: string; value: number }) => [r.item_id, r.value])).toEqual([
        ["sa-01", 4],
        ["sa-02", 5],
      ]);

      const csvRes = await callGet("?dataset=self_assessment&format=csv&from=2026-12-09T00:00:00Z");
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("content-disposition")).toBe('attachment; filename="self_assessment.csv"');
      const csvRows = parseCsv(await csvRes.text());
      expect(csvRows).toHaveLength(1);
      expect(csvRows[0]).toMatchObject({
        session_id: S_RESEARCH_B,
        item_id: "sa-01",
        value: "2",
        cohort_code: "camt-jan",
      });
    });

    it("exports quiz joined rows with filters in JSON and CSV", async () => {
      const res = await callGet("?dataset=quiz&app_mode=research&cohort_code=camt-dec");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.dataset).toBe("quiz");
      expect(body.count).toBe(1);
      expect(body.rows[0]).toMatchObject({
        attempt_id: ATTEMPT_A,
        session_id: S_RESEARCH_A,
        test_type: "pretest",
        score: 1,
        question_id: "pre-q1",
        selected_option_text: "ตรวจสอบแหล่งที่มา",
        is_correct: true,
        app_mode: "research",
        cohort_code: "camt-dec",
      });

      const csvRes = await callGet("?dataset=quiz&format=csv&app_mode=normal");
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("content-disposition")).toBe('attachment; filename="quiz.csv"');
      const csvRows = parseCsv(await csvRes.text());
      expect(csvRows).toHaveLength(1);
      expect(csvRows[0]).toMatchObject({
        attempt_id: ATTEMPT_B,
        session_id: S_NORMAL,
        is_correct: "false",
        app_mode: "normal",
      });
    });

    it("returns header-only CSV with UTF-8 BOM when no rows match", async () => {
      const csvRes = await callGet("?dataset=sessions&format=csv&cohort_code=does-not-exist");
      expect(csvRes.status).toBe(200);
      const raw = Buffer.from(await csvRes.arrayBuffer());
      expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      const text = raw.toString("utf8");
      expect(text.startsWith("\uFEFFid,age_range,")).toBe(true);
      expect(parseCsv(text)).toEqual([]);
    });

    it("rolls back and returns 500 when the query fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mockGetDatabasePool.mockReturnValue({
        connect: async () => ({
          query: async (text: string) => {
            const trimmed = text.trim();
            if (trimmed === "BEGIN READ ONLY" || trimmed === "ROLLBACK") {
              txLog.push(trimmed);
              return { rows: [] };
            }
            throw new Error("db failure");
          },
          release: releaseSpy,
        }),
      });

      const res = await callGet("?dataset=sessions");
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "export_failed" });
      expect(txLog).toEqual(["BEGIN READ ONLY", "ROLLBACK"]);
      expect(releaseSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("POST /api/admin/export direct Postgres path", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://kong:8000");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role");
      vi.stubEnv("APP_MODE", "research");
      vi.stubEnv("DATABASE_URL", "postgres://postgres:pass@db:5432/postgres");
      mockCreateSupabaseServerClient.mockResolvedValue({});
      mockGetAdminIdentity.mockResolvedValue({ status: "ok", userId: "staff-1", email: "staff@example.com" });
    });

    const callPost = (body: unknown) =>
      adminExportPost(
        new NextRequest("http://localhost/api/admin/export", {
          method: "POST",
          headers: {
            host: "localhost",
            origin: "http://localhost",
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        }),
      );

    it("queries Postgres directly inside BEGIN READ ONLY when DATABASE_URL is set", async () => {
      const res = await callPost({ scope: { type: "all" }, groups: ["age"] });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
      const rows = parseCsv(await res.text());
      expect(rows).toHaveLength(3);
      expect(txLog).toEqual(["BEGIN READ ONLY", "COMMIT"]);
      expect(releaseSpy).toHaveBeenCalledTimes(1);
    });

    it("maps ExportError session_not_found to 404 and dataset_unavailable to 422", async () => {
      const notFound = await callPost({ scope: { type: "session", session_id: S_MISSING }, groups: ["age"] });
      expect(notFound.status).toBe(404);
      expect(await notFound.json()).toEqual({ error: "session_not_found" });

      const unavailable = await callPost({ scope: { type: "all" }, files: ["leaderboard"] });
      expect(unavailable.status).toBe(422);
      expect(await unavailable.json()).toEqual({ error: "dataset_unavailable" });
      expect(txLog).toEqual(["BEGIN READ ONLY", "ROLLBACK", "BEGIN READ ONLY", "ROLLBACK"]);
    });
  });

  describe("docs/analytics/scripts/export/export-action-logs.cjs HTTP mode", () => {
    it("fetches /api/analytics/export with Bearer key when ANALYTICS_BASE_URL + ANALYTICS_EXPORT_KEY are set and --http is passed", async () => {
      const execFileAsync = promisify(execFile);
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ml-export-script-"));
      const outPath = path.join(tmpDir, "out.csv");

      const server = http.createServer(async (req, res) => {
        const nextReq = new NextRequest(`http://127.0.0.1${req.url ?? "/"}`, {
          headers: { authorization: req.headers.authorization ?? "" },
        });
        const response = await analyticsExportGet(nextReq);
        const buf = Buffer.from(await response.arrayBuffer());
        res.statusCode = response.status;
        res.setHeader("content-type", response.headers.get("content-type") ?? "application/octet-stream");
        res.end(buf);
      });

      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Expected TCP server address");

      try {
        await execFileAsync(
          process.execPath,
          [
            path.join(root, "docs/analytics/scripts/export/export-action-logs.cjs"),
            "--http",
            "--event=play_video",
            "--from=2026-12-01",
            `--out=${outPath}`,
          ],
          {
            cwd: root,
            env: {
              ...process.env,
              DATABASE_URL: "postgres://ignored:ignored@127.0.0.1:1/ignored",
              ANALYTICS_BASE_URL: `http://127.0.0.1:${address.port}`,
              ANALYTICS_EXPORT_KEY: "test-secret-key-123",
            },
          },
        );
        const csvText = fs.readFileSync(outPath, "utf8");
        const rows = parseCsv(csvText);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ session_id: S_RESEARCH_A, event_name: "play_video" });
      } finally {
        await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });
});
