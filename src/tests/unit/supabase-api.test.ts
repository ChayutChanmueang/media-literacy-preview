// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bindTestQuery, callRpc } from "@/lib/dataApi";
import { exportPageMetaFromFacts, type ExportMetaFacts } from "@/lib/export/run";
import type { LeaderboardEntry } from "@/lib/leaderboard";

const { gameLookup } = vi.hoisted(() => ({ gameLookup: vi.fn() }));

vi.mock("@/lib/dataApi", async () => {
  const actual = await vi.importActual<typeof import("@/lib/dataApi")>("@/lib/dataApi");
  return { ...actual, selectMaybe: gameLookup };
});

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const PLAYER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const PLAYER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const PLAYER_C = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";

describe("Supabase API functions (PGlite)", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(fs.readFileSync(path.resolve(__dirname, "../../../docs/supabase-schema.sql"), "utf8"));
    await db.exec("SET TIME ZONE 'UTC'");
    bindTestQuery((text, values) => db.query(text, values) as never);
  });

  afterAll(async () => {
    bindTestQuery(null);
    await db.close();
  });

  beforeEach(async () => {
    gameLookup.mockReset();
    gameLookup.mockResolvedValue({ gid: "G19", name: "เรียงผลไม้" });
    await db.exec(`
      DELETE FROM lesson_progress;
      DELETE FROM action_logs;
      DELETE FROM player_info;
      DELETE FROM sessions;
    `);
  });

  async function addSession(id: string) {
    await db.query("INSERT INTO sessions (id, age_range) VALUES ($1, '60-69')", [id]);
  }

  async function addScore(input: {
    name: string;
    gid: string;
    score: number;
    player: string;
    attempt: string;
    at: string;
    sessionId?: string | null;
  }) {
    await db.query(
      `INSERT INTO player_info (name, gid, score, player_uuid, attempt_uuid, created_at, session_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [input.name, input.gid, input.score, input.player, input.attempt, input.at, input.sessionId ?? null],
    );
  }

  describe("lesson progress", () => {
    const post = async (body: Record<string, unknown>) => {
      const { POST } = await import("@/app/api/lesson-progress/route");
      const response = await POST(new NextRequest("http://localhost/api/lesson-progress", { method: "POST", body: JSON.stringify(body) }));
      return { status: response.status, body: await response.json() };
    };

    it("keeps a video timestamp when a later save only has the game timestamp", async () => {
      await addSession(S1);
      const video = "2026-03-01T04:00:00.000Z";
      const game = "2026-03-01T04:10:00.000Z";

      expect((await post({ session_id: S1, lesson_id: "topic-1", video_completed_at: video })).status).toBe(200);
      const second = await post({ session_id: S1, lesson_id: "topic-1", video_completed_at: "", game_completed_at: game });

      expect(second.status).toBe(200);
      expect(new Date(second.body.progress.video_completed_at).toISOString()).toBe(video);
      expect(new Date(second.body.progress.game_completed_at).toISOString()).toBe(game);
      const rows = await db.query<{ lesson_id: string }>("SELECT lesson_id FROM lesson_progress WHERE session_id = $1", [S1]);
      expect(rows.rows).toEqual([{ lesson_id: "topic-1" }]);
    });

    it("does not wipe a game timestamp when the next save only finishes the video", async () => {
      await addSession(S1);
      const game = "2026-03-02T04:00:00.000Z";
      const video = "2026-03-02T05:00:00.000Z";
      await post({ session_id: S1, lesson_id: "topic-2", game_completed_at: game });
      const second = await post({ session_id: S1, lesson_id: "topic-2", video_completed_at: video });
      expect(new Date(second.body.progress.video_completed_at).toISOString()).toBe(video);
      expect(new Date(second.body.progress.game_completed_at).toISOString()).toBe(game);
    });
  });

  describe("leaderboard", () => {
    async function seedBoard() {
      await addSession(S1);
      await addScore({ name: "หนึ่ง", gid: "G19", score: 40, player: PLAYER_A, attempt: "a1000000-0000-4000-8000-000000000001", at: "2026-01-01T00:00:00.000Z", sessionId: S1 });
      await addScore({ name: "สอง", gid: "G19", score: 40, player: PLAYER_B, attempt: "a1000000-0000-4000-8000-000000000002", at: "2026-01-02T00:00:00.000Z", sessionId: S1 });
      await addScore({ name: "สาม", gid: "G19", score: 10, player: PLAYER_C, attempt: "a1000000-0000-4000-8000-000000000003", at: "2026-01-03T00:00:00.000Z" });
      await addScore({ name: "สาม", gid: "G19", score: 15, player: PLAYER_C, attempt: "a1000000-0000-4000-8000-000000000004", at: "2026-01-04T00:00:00.000Z" });
      await addScore({ name: "อื่น", gid: "G18", score: 99, player: PLAYER_A, attempt: "a1000000-0000-4000-8000-000000000005", at: "2026-01-01T00:00:00.000Z" });
    }

    it("ranks ties together, orders the older row first, and still finds a player outside the page", async () => {
      await seedBoard();
      const board = await callRpc<{ entries: LeaderboardEntry[]; currentPlayer: LeaderboardEntry | null }>("get_leaderboard", {
        gid: "G19",
        limit: 2,
        player_uuid: PLAYER_C,
      });

      expect(board.entries.map((entry) => [entry.rank, entry.name, entry.score, entry.is_current_player])).toEqual([
        [1, "หนึ่ง", 40, false],
        [1, "สอง", 40, false],
      ]);
      expect(board.currentPlayer).toMatchObject({ rank: 2, name: "สาม", score: 15, is_current_player: true });
    });

    it("returns no current player when the request does not name one", async () => {
      await seedBoard();
      const board = await callRpc<{ currentPlayer: LeaderboardEntry | null }>("get_leaderboard", {
        gid: "G19",
        limit: 10,
        player_uuid: null,
      });
      expect(board.currentPlayer).toBeNull();
    });

    it("GET /api/leaderboard returns that board, and rejects a bad gid, limit, or player", async () => {
      await seedBoard();
      const { GET } = await import("@/app/api/leaderboard/route");
      const send = async (query: string) => {
        const response = await GET(new NextRequest(`http://localhost/api/leaderboard${query}`));
        return { status: response.status, body: await response.json(), cache: response.headers.get("cache-control") };
      };

      const ok = await send(`?gid=g19&limit=2&player_uuid=${PLAYER_C}`);
      expect(ok.status).toBe(200);
      expect(ok.cache).toBe("no-store");
      expect(ok.body.game).toEqual({ gid: "G19", name: "เรียงผลไม้" });
      expect(ok.body.entries).toHaveLength(2);
      expect(ok.body.currentPlayer).toMatchObject({ rank: 2, score: 15 });

      expect((await send("?gid=G15")).status).toBe(400);
      expect((await send("?gid=G19&limit=51")).status).toBe(400);
      expect((await send("?gid=G19&player_uuid=nope")).status).toBe(400);
      expect(gameLookup).toHaveBeenCalledTimes(1);

      gameLookup.mockResolvedValueOnce(null);
      expect(await send("?gid=G19")).toMatchObject({ status: 404 });
    });
  });

  describe("action log analytics", () => {
    beforeEach(async () => {
      await addSession(S1);
      await addSession(S2);
      const logs: [string, string, string, string][] = [
        [S1, "consent_submitted", "/consent", "2026-03-01T01:00:00.000Z"],
        [S1, "skip_video", "/lessons/1", "2026-03-01T12:00:00.000Z"],
        [S1, "skip_video", "/lessons/1", "2026-03-02T12:00:00.000Z"],
        [S2, "toggle_audio", "/lessons/2", "2026-03-02T15:00:00.000Z"],
      ];
      for (const [sessionId, eventName, pageUrl, at] of logs) {
        await db.query(
          "INSERT INTO action_logs (session_id, event_name, page_url, created_at) VALUES ($1, $2, $3, $4)",
          [sessionId, eventName, pageUrl, at],
        );
      }
    });

    it("counts events and groups them, then applies each filter", async () => {
      const { GET } = await import("@/app/api/action-logs/route");
      const staffToken = "s".repeat(40);
      vi.stubEnv("MONITOR_API_TOKEN", staffToken);
      const get = async (query: string, headers: Record<string, string> = { authorization: `Bearer ${staffToken}` }) => {
        const response = await GET(new NextRequest(`http://localhost/api/action-logs${query}`, { headers }));
        return { status: response.status, body: await response.json() };
      };

      // not public any more: no credentials, or the wrong token, is turned away
      expect((await get("", {})).status).toBe(401);
      expect((await get("", { authorization: "Bearer wrong" })).status).toBe(401);

      const all = await get("");
      expect(all.status).toBe(200);
      expect(all.body.totalEvents).toBe(4);
      expect(all.body.byEventName[0]).toEqual({ event_name: "skip_video", count: 2 });
      expect(all.body.byEventName).toEqual(
        expect.arrayContaining([
          { event_name: "consent_submitted", count: 1 },
          { event_name: "toggle_audio", count: 1 },
        ]),
      );
      expect(all.body.byPageUrl).toContainEqual({ page_url: "/lessons/1", count: 2 });
      expect(all.body.byDay).toEqual([
        { day: "2026-03-01", count: 2 },
        { day: "2026-03-02", count: 2 },
      ]);

      expect((await get("?from=2026-03-02T00:00:00.000Z")).body.totalEvents).toBe(2);
      expect((await get("?event_name=skip_video")).body.byEventName).toEqual([{ event_name: "skip_video", count: 2 }]);
      expect((await get(`?session_id=${S2}`)).body).toMatchObject({ totalEvents: 1, byEventName: [{ event_name: "toggle_audio", count: 1 }] });
      expect((await get("?from=not-a-date")).status).toBe(400);
      vi.unstubAllEnvs();
    });
  });

  describe("export page meta", () => {
    it("counts each session once, and the page hides unlinked scores when leaderboard export is off", async () => {
      await addSession(S1);
      await addSession(S2);
      await db.query(
        "INSERT INTO action_logs (session_id, event_name, created_at) VALUES ($1, 'consent_submitted', '2026-04-01T00:00:00.000Z'), ($1, 'skip_video', '2026-04-01T01:00:00.000Z')",
        [S1],
      );
      await addScore({ name: "มีเซสชัน", gid: "G19", score: 3, player: PLAYER_A, attempt: "b1000000-0000-4000-8000-000000000001", at: "2026-04-01T00:00:00.000Z", sessionId: S1 });
      await addScore({ name: "ไม่มี", gid: "G19", score: 4, player: PLAYER_B, attempt: "b1000000-0000-4000-8000-000000000002", at: "2026-04-01T00:00:00.000Z" });

      const facts = await callRpc<ExportMetaFacts>("export_page_meta");
      expect(facts).toMatchObject({
        hasSelfAssessment: true,
        hasLeaderboardSessionColumn: true,
        sessionCount: 2,
        eventCount: 2,
        leaderboardWithoutSession: 1,
      });

      const research = exportPageMetaFromFacts("research", facts, "2026-04-02T00:00:00.000Z");
      expect(research.dbMatchesMode).toBe(true);
      expect(research.leaderboardWithoutSession).toBeNull();
      expect(research.datasets.find((dataset) => dataset.id === "leaderboard")).toMatchObject({ available: false, reason: "other_mode" });

      const normal = exportPageMetaFromFacts("normal", facts, "2026-04-02T00:00:00.000Z");
      expect(normal.leaderboardWithoutSession).toBe(1);
      expect(normal.datasets.find((dataset) => dataset.id === "self_assessment")).toMatchObject({ available: false, reason: "other_mode" });
    });
  });
});
