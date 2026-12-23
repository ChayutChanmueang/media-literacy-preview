// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { authorizeMonitorRequest, bearerToken, resetMonitorAuthState, tokenMatches } from "@/lib/monitorAuth";
import { readSelfAssessmentAggregate, readUsageAggregate, summarizeSelfAssessment, summarizeSelfAssessmentBySet, type AnswerRow } from "@/lib/monitorAggregates";
import { parseRange } from "@/lib/monitorRoute";

const TOKEN = "t".repeat(40);
const req = (headers: Record<string, string> = {}) => new NextRequest("http://localhost/api/monitor/live", { headers });

describe("monitor API token", () => {
  beforeEach(() => {
    resetMonitorAuthState();
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("answers 404 when no token is configured or it is too short", () => {
    vi.stubEnv("MONITOR_API_TOKEN", "");
    expect(authorizeMonitorRequest(req({ authorization: `Bearer ${TOKEN}` }))?.status).toBe(404);
    vi.stubEnv("MONITOR_API_TOKEN", "short");
    expect(authorizeMonitorRequest(req({ authorization: "Bearer short" }))?.status).toBe(404);
  });

  it("accepts only the exact bearer token", () => {
    vi.stubEnv("MONITOR_API_TOKEN", TOKEN);
    expect(authorizeMonitorRequest(req({ authorization: `Bearer ${TOKEN}` }))).toBeNull();
    expect(authorizeMonitorRequest(req({ authorization: `bearer ${TOKEN}` }))).toBeNull();
    expect(authorizeMonitorRequest(req())?.status).toBe(401);
    expect(authorizeMonitorRequest(req({ authorization: `Bearer ${TOKEN}x` }))?.status).toBe(401);
    expect(authorizeMonitorRequest(req({ authorization: TOKEN }))?.status).toBe(401);
  });

  it("blocks a client after repeated wrong tokens, even for the right token, until the window passes", () => {
    vi.stubEnv("MONITOR_API_TOKEN", TOKEN);
    const bad = () => req({ authorization: "Bearer nope", "x-forwarded-for": "1.2.3.4" });
    for (let i = 0; i < 10; i++) expect(authorizeMonitorRequest(bad(), 1000)?.status).toBe(401);
    expect(authorizeMonitorRequest(bad(), 2000)?.status).toBe(429);
    expect(authorizeMonitorRequest(req({ authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "1.2.3.4" }), 2000)?.status).toBe(429);
    // another client is not affected, and the block ends after a minute
    expect(authorizeMonitorRequest(req({ authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "5.6.7.8" }), 2000)).toBeNull();
    expect(authorizeMonitorRequest(req({ authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "1.2.3.4" }), 70_000)).toBeNull();
  });

  it("helpers", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
    expect(tokenMatches("a", "a")).toBe(true);
    expect(tokenMatches("a", "b")).toBe(false);
  });

  it("parseRange validates and caps the range", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(parseRange(new URLSearchParams(), now)?.from.toISOString()).toBe("2026-12-09T04:00:00.000Z");
    expect(parseRange(new URLSearchParams("from=nope"), now)).toBeNull();
    expect(parseRange(new URLSearchParams("from=2026-12-09T11:00:00Z"), now)).toBeNull();
    expect(parseRange(new URLSearchParams("from=2026-11-01T00:00:00Z"), now)).toBeNull();
  });
});

describe("summarizeSelfAssessment", () => {
  const rows: AnswerRow[] = [];
  const reg = new Map<string, { age_range: string; province: string; district: string }>();
  const add = (s: string, phase: "pre" | "post", values: Record<string, number>) =>
    Object.entries(values).forEach(([item_id, value]) => rows.push({ session_id: s, phase, item_set: phase === "pre" ? "sa-v2" : "sa-v2-post", item_id, value }));
  beforeAll(() => {
    for (let i = 0; i < 6; i++) {
      const s = `s${i}`;
      reg.set(s, { age_range: i < 5 ? "60-69" : "50-59", province: "ลำพูน", district: i < 5 ? "บ้านโฮ่ง" : "ป่าซาง" });
      add(s, "pre", { a: 3, b: 4 });
      add(s, "post", { a: 5, b: 5, c: 4 });
    }
    reg.set("s6", { age_range: "50-59", province: "ลำพูน", district: "ป่าซาง" });
    add("s6", "pre", { a: 5, b: 5 }); // pre only
  });

  it("separates pre and post and pairs people on the common items", () => {
    const r = summarizeSelfAssessment(rows, reg, [{ item_id: "a", text: "ข้อ a" }]);
    expect(r.commonItems).toEqual(["a", "b"]);
    expect(r.pre.sessions).toBe(7);
    expect(r.post.sessions).toBe(6);
    expect([r.both, r.preOnly, r.postOnly]).toEqual([6, 1, 0]);
    expect(r.paired).toMatchObject({ n: 6, preMean: 3.5, postMean: 5, delta: 1.5, up: 6, same: 0, down: 0 });
    expect(r.post.allFive).toBe(6); // judged on the common items a, b only (c is post-only)
    const c = r.items.find((i) => i.itemId === "c")!;
    expect(c.postOnly).toBe(true);
    expect(c.pre).toBeNull();
    expect(c.pairedDelta).toBeNull();
    expect(r.items.find((i) => i.itemId === "a")).toMatchObject({ text: "ข้อ a", pairedDelta: 2 });
  });

  it("hides groups smaller than the minimum", () => {
    const r = summarizeSelfAssessment(rows, reg, []);
    const old = r.byAge.find((g) => g.group === "60-69")!;
    expect(old).toMatchObject({ preN: 5, pairN: 5, pairedDelta: 1.5 });
    const young = r.byAge.find((g) => g.group === "50-59")!;
    expect(young.preN).toBe(2); // s5 and s6
    expect(young.preMean).toBeNull();
    expect(young.pairedDelta).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/"s\d"/); // no session ids leak
  });

  it("summarizes each question set on its own, newest first", () => {
    const row = (session_id: string, phase: "pre" | "post", item_set: string, item_id: string, value: number): AnswerRow => ({ session_id, phase, item_set, item_id, value });
    const mixed = [
      row("old", "pre", "sa-v2", "sa2-01", 4), row("old", "post", "sa-v2-post", "sa2-01", 5),
      row("new", "pre", "sa-v3", "sa3-01", 1), row("new", "post", "sa-v3-post", "sa3-01", 5),
      row("crossed", "pre", "sa-v2", "sa2-01", 2), row("crossed", "post", "sa-v3-post", "sa3-01", 3),
    ];
    const r = summarizeSelfAssessmentBySet(mixed, new Map(), [], 1);
    expect(r.itemSet).toBe("sa-v3");
    expect(r.paired).toMatchObject({ n: 1, preMean: 1, postMean: 5 });
    expect([r.pre.sessions, r.post.sessions]).toEqual([1, 2]);
    expect(r.otherSets.map((o) => o.itemSet)).toEqual(["sa-v2"]);
    expect(r.otherSets[0].paired).toMatchObject({ n: 1, preMean: 4, postMean: 5 });
    expect(summarizeSelfAssessmentBySet([], new Map(), [])).toMatchObject({ itemSet: null, otherSets: [] });
  });

  it("does not count everyone as all-five when there is no common item yet (pre only)", () => {
    const preOnly: AnswerRow[] = [];
    for (const s of ["x1", "x2", "x3"]) {
      preOnly.push({ session_id: s, phase: "pre", item_set: "sa-v2", item_id: "a", value: 3 });
      preOnly.push({ session_id: s, phase: "pre", item_set: "sa-v2", item_id: "b", value: 4 });
    }
    const r = summarizeSelfAssessment(preOnly, new Map(), []);
    expect(r.commonItems).toEqual([]);
    expect(r.pre.sessions).toBe(3);
    expect(r.pre.allFive).toBe(0);
    expect(r.pre.straightLine).toBe(0);
  });

  it("is empty-safe", () => {
    const r = summarizeSelfAssessment([], new Map(), []);
    expect(r.paired).toBeNull();
    expect(r.items).toEqual([]);
    expect(r.pre.sessions).toBe(0);
  });
});

describe("aggregates on a real schema (PGlite)", () => {
  const root = path.resolve(__dirname, "../../..");
  const schema = fs.readFileSync(path.join(root, "docs/supabase-schema.sql"), "utf8");
  const S = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(schema);
    // the schema already seeds sa-v2 / sa-v2-post and their items (ids sa2-01.., post-only sa2-14..)
    // sessions 1..2 real (research cohort "real"), 3 is the test cohort, 4 only landed before the window
    await db.query(
      `INSERT INTO sessions (id, age_range, app_mode, cohort_code, created_at) VALUES
        ($1,'60-69','research','real','2026-12-09T05:00:00Z'), ($2,'50-59','research','real','2026-12-09T05:00:00Z'),
        ($3,'60-69','research','zz-test','2026-12-09T05:00:00Z'), ($4,'60-69','research','real','2026-12-09T01:00:00Z')`,
      [S(1), S(2), S(3), S(4)],
    );
    const log = (s: string, e: string, at: string) => db.query("INSERT INTO action_logs (session_id, event_name, created_at) VALUES ($1,$2,$3)", [s, e, at]);
    for (const s of [S(1), S(2)]) await log(s, "landing_page_view", "2026-12-09T05:01:00Z");
    await log(S(1), "game_start", "2026-12-09T05:02:00Z");
    await log(S(1), "game_start", "2026-12-09T05:07:00Z");
    await log(S(3), "landing_page_view", "2026-12-09T05:01:00Z");
    await log(S(4), "landing_page_view", "2026-12-09T01:01:00Z");

    let n = 0;
    const submit = async (s: string, phase: "pre" | "post", set: string, values: Record<string, number>, at: string, devSkip = false) => {
      const id = `10000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
      await db.query(
        `INSERT INTO self_assessment_submissions (submission_uuid, session_id, phase, item_set, submitted_at, app_mode, is_dev_skip)
         VALUES ($1,$2,$3,$4,$5,'research',$6)`,
        [id, s, phase, set, at, devSkip],
      );
      let pos = 0;
      for (const [item, value] of Object.entries(values)) {
        await db.query("INSERT INTO self_assessment_answers VALUES ($1,$2,$3,$4,$5)", [id, set, item, value, ++pos]);
      }
    };
    await submit(S(1), "pre", "sa-v2", { "sa2-01": 3, "sa2-02": 4 }, "2026-12-09T05:10:00Z");
    await submit(S(1), "post", "sa-v2-post", { "sa2-01": 5, "sa2-02": 5, "sa2-14": 4 }, "2026-12-09T05:30:00Z");
    await submit(S(2), "pre", "sa-v2", { "sa2-01": 4, "sa2-02": 4 }, "2026-12-09T05:11:00Z");
    await submit(S(3), "pre", "sa-v2", { "sa2-01": 1, "sa2-02": 1 }, "2026-12-09T05:12:00Z");
    await submit(S(4), "pre", "sa-v2", { "sa2-01": 2, "sa2-02": 2 }, "2026-12-09T01:10:00Z"); // before the window
  });

  it("usage counts sessions and the funnel inside the window, excluding the test cohort", async () => {
    const u = await readUsageAggregate(db, { from: new Date("2026-12-09T04:00:00Z"), to: new Date("2026-12-09T08:00:00Z"), excludeCohort: "zz-test" });
    expect(u.sessions).toBe(2);
    expect(u.events).toBe(4);
    expect(u.funnel.landing_page_view).toBe(2);
    expect(u.funnel.game_start).toBe(1); // one session, two events
    expect(u.funnel.generate_certificate).toBe(0);
    expect(u.peakActiveSessions5min).toBe(2);
    const withTest = await readUsageAggregate(db, { from: new Date("2026-12-09T04:00:00Z"), to: new Date("2026-12-09T08:00:00Z"), excludeCohort: null });
    expect(withTest.sessions).toBe(3);
  });

  it("self-assessment aggregate uses the tables, skips the test cohort and rows before the window", async () => {
    const r = await readSelfAssessmentAggregate(db, { from: new Date("2026-12-09T04:00:00Z"), excludeCohort: "zz-test", minGroup: 1 });
    expect(r.pre.sessions).toBe(2);
    expect(r.post.sessions).toBe(1);
    expect(r.both).toBe(1);
    expect(r.paired).toMatchObject({ n: 1, preMean: 3.5, postMean: 5, delta: 1.5 });
    expect(r.items.find((i) => i.itemId === "sa2-14")?.postOnly).toBe(true);
    expect(r.items.find((i) => i.itemId === "sa2-01")?.text).toMatch(/\S/);
    expect(r.byAge.map((g) => g.group).sort()).toEqual(["50-59", "60-69"]);
    const all = await readSelfAssessmentAggregate(db, { from: new Date("2026-12-09T04:00:00Z"), excludeCohort: null, minGroup: 1 });
    expect(all.pre.sessions).toBe(3);
  });
});
