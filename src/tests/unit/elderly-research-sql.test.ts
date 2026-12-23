// @vitest-environment node
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readSelfAssessment, readSelfAssessmentItems, selectSessions, type Queryable } from "@/lib/export/queries";
import { readSelfAssessmentAggregate, readUsageAggregate } from "@/lib/monitorAggregates";
import { ELDERLY_RESEARCH, parseTrackFilter } from "@/lib/researchTrack";
import { SELF_ASSESSMENT_ITEM_SETS } from "@/lib/selfAssessmentPhase";
import { getSelfAssessmentStatus, saveSelfAssessmentSubmission, type DbPool } from "@/lib/selfAssessmentStore";
import { selfAssessmentSubmissionSchema } from "@/lib/validations";

const require = createRequire(import.meta.url);
const root = path.resolve(__dirname, "../../..");
const { readElderlySql } = require(path.join(root, "scripts/db/migrate-self-assessment.cjs"));
const { longQuery, toWide } = require(path.join(root, "scripts/export/export-self-assessment.cjs"));
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const pasteSql = read("docs/sql/elderly-research-v1.sql");

const RESEARCH = "11111111-1111-4111-8111-111111111111";
const ELDERLY = "22222222-2222-4222-8222-222222222222";
const OLD_QUEUE = "33333333-3333-4333-8333-333333333333";
const NORMAL = "44444444-4444-4444-8444-444444444444";
const AT = "2026-12-17T03:00:00.000Z";
let n = 0;
const submission = (session_id: string, phase: "pre" | "post", item_set: keyof typeof SELF_ASSESSMENT_ITEM_SETS, extra = {}) => {
  const ids = [...SELF_ASSESSMENT_ITEM_SETS[item_set]];
  return selfAssessmentSubmissionSchema.parse({
    submission_uuid: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++n).padStart(12, "0")}`,
    session_id,
    phase,
    item_set,
    answers: Object.fromEntries(ids.map((id) => [id, 5])),
    item_order: ids,
    submitted_at: AT,
    app_mode: "research",
    is_dev_skip: false,
    ...extra,
  });
};
const elderly = { research_track: ELDERLY_RESEARCH };

describe("elderly_research_v1 answers in their own tables (US-CF-63)", () => {
  let db: PGlite;
  let pool: DbPool;
  let q: Queryable;
  const rows = async <T>(sql: string, values: unknown[] = []) => (await db.query<T>(sql, values)).rows;
  const count = async (table: string) => (await rows<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`))[0].n;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(read("docs/supabase-schema.sql"));
    const query = (text: string, values?: unknown[]) => db.query(text, values) as never;
    pool = { query, connect: async () => ({ query, release: () => {} }) };
    q = { query: (text, values) => db.query(text, values as unknown[]) };
    await db.query(
      `INSERT INTO sessions (id, age_range, app_mode, cohort_code, created_at) VALUES
         ($1, '60-69', 'research', 'research', $5), ($2, '70-79', 'research', 'elderly_research_v1', $5),
         ($3, '60-69', 'research', NULL, $5), ($4, '60-69', 'normal', NULL, $5)`,
      [RESEARCH, ELDERLY, OLD_QUEUE, NORMAL, AT],
    );
    for (const id of [RESEARCH, ELDERLY, NORMAL]) {
      await db.query("INSERT INTO action_logs (session_id, event_name, created_at) VALUES ($1, 'game_complete', $2)", [id, AT]);
    }
    await saveSelfAssessmentSubmission(pool, submission(RESEARCH, "pre", "sa-v2", { research_track: "research" }));
    await saveSelfAssessmentSubmission(pool, submission(RESEARCH, "post", "sa-v2-post", { research_track: "research" }));
    await saveSelfAssessmentSubmission(pool, submission(OLD_QUEUE, "pre", "sa-v2")); // queued by 0.32.5: no track
    await saveSelfAssessmentSubmission(pool, submission(ELDERLY, "pre", "sa-v4", elderly));
    await saveSelfAssessmentSubmission(pool, submission(ELDERLY, "post", "sa-v4-post", elderly));
  });
  afterAll(() => db.close());

  it("the SQL to paste into Supabase is the one generated from the schema", () => {
    expect(pasteSql).toBe(readElderlySql());
  });

  it("running the pasted SQL on a database with answers changes none of them", async () => {
    const tables = ["self_assessment_submissions", "self_assessment_answers", "elderly_self_assessment_submissions", "elderly_self_assessment_answers"];
    const dump = async () => Promise.all(tables.map((t) => rows(`SELECT * FROM ${t} ORDER BY 1, 2, 3`)));
    const before = await dump();
    await db.exec(pasteSql);
    await db.exec(pasteSql);
    expect(await dump()).toEqual(before);
  });

  it.each(["submissions", "answers"])("has the same columns and rules as self_assessment_%s", async (kind) => {
    const columns = (table: string) =>
      rows(
        `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
        [table],
      );
    const rules = async (table: string) =>
      (
        await rows<{ def: string }>(
          `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = $1::regclass AND contype <> 'n'
           UNION ALL SELECT regexp_replace(indexdef, 'INDEX \\S+ ON', 'INDEX ON') FROM pg_indexes WHERE tablename = $1::text`,
          [table],
        )
      )
        .map((r) => r.def.replaceAll("elderly_", ""))
        .sort();
    // research_track tells research_v2 apart in the original table only (US-CF-69): elderly rows are all one track
    const original = (await columns(`self_assessment_${kind}`)).filter((c) => c.column_name !== "research_track");
    const originalRules = (await rules(`self_assessment_${kind}`)).filter((def) => !def.includes("research_track"));
    expect(await columns(`elderly_self_assessment_${kind}`)).toEqual(original);
    expect(await rules(`elderly_self_assessment_${kind}`)).toEqual(originalRules);
  });

  it("puts each track's answers in its own tables; a submission without a track goes to the original ones", async () => {
    expect(await rows("SELECT session_id, item_set FROM self_assessment_submissions ORDER BY 1, 2")).toEqual([
      { session_id: RESEARCH, item_set: "sa-v2" },
      { session_id: RESEARCH, item_set: "sa-v2-post" },
      { session_id: OLD_QUEUE, item_set: "sa-v2" },
    ]);
    expect(await rows("SELECT DISTINCT session_id FROM elderly_self_assessment_submissions")).toEqual([{ session_id: ELDERLY }]);
    expect(await count("self_assessment_answers")).toBe(13 + 17 + 13);
    expect(await count("elderly_self_assessment_answers")).toBe(9 + 13);
    expect(await rows("SELECT session_id, pre_total::int, post_total::int FROM elderly_self_assessment_pairs")).toEqual([
      { session_id: ELDERLY, pre_total: 45, post_total: 65 },
    ]);
    expect(await rows("SELECT session_id FROM self_assessment_pairs")).toEqual([{ session_id: RESEARCH }]);
  });

  it("applies the once-per-phase and resend rules to the elderly tables, and reports their status", async () => {
    const first = submission(NORMAL, "pre", "sa-v4", elderly);
    expect(await saveSelfAssessmentSubmission(pool, first)).toMatchObject({ status: "created" });
    expect(await saveSelfAssessmentSubmission(pool, first)).toEqual({ status: "duplicate", reason: "same_submission" });
    expect(await saveSelfAssessmentSubmission(pool, submission(NORMAL, "pre", "sa-v4", elderly))).toEqual({
      status: "duplicate",
      reason: "phase_already_done",
    });
    const rpc = await rows<{ s: unknown }>("SELECT get_self_assessment_status($1) AS s", [JSON.stringify({ session_id: NORMAL })]);
    expect(rpc[0].s).toEqual({ pre: true, post: false });
    expect(await getSelfAssessmentStatus(pool, NORMAL)).toEqual({ pre: true, post: false });
    await db.query("DELETE FROM elderly_self_assessment_submissions WHERE session_id = $1", [NORMAL]);
    expect(await count("elderly_self_assessment_answers")).toBe(22); // answers go with their submission
  });

  it("knows the track of every session, even after staff rename its cohort", async () => {
    const tracks = async () =>
      Object.fromEntries((await rows<{ session_id: string; research_track: string }>("SELECT * FROM research_session_tracks")).map((r) => [r.session_id, r.research_track]));
    const expected = { [RESEARCH]: "research", [OLD_QUEUE]: "research", [ELDERLY]: ELDERLY_RESEARCH, [NORMAL]: null };
    expect(await tracks()).toEqual(expected);
    await db.query("UPDATE sessions SET cohort_code = 'lamphun-2' WHERE id = $1", [ELDERLY]);
    expect(await tracks()).toEqual(expected);
  });

  it("exports one track without the other's people, answers or events", async () => {
    const filter = { sessionId: null, registeredOnly: false, pairOnly: false };
    expect(await selectSessions(q, { ...filter, track: ELDERLY_RESEARCH })).toEqual([ELDERLY]);
    expect(await selectSessions(q, { ...filter, track: "research" })).toEqual([RESEARCH, OLD_QUEUE]);
    expect(await selectSessions(q, { ...filter, track: null })).toHaveLength(4);
    expect(await selectSessions(q, { ...filter, pairOnly: true, track: null })).toEqual([RESEARCH, ELDERLY]);

    const items = await readSelfAssessmentItems(q);
    const all = await readSelfAssessment(q, [RESEARCH, ELDERLY], items, { includeItems: false });
    expect(all.values.get(RESEARCH)).toMatchObject({ sa_research_track: "research", sa_pre_total: 65, sa_has_pair: true });
    expect(all.values.get(ELDERLY)).toMatchObject({ sa_research_track: ELDERLY_RESEARCH, sa_pre_total: 45, sa_has_pair: true });
    const one = await readSelfAssessment(q, [RESEARCH, ELDERLY], items, { includeItems: true, track: ELDERLY_RESEARCH });
    expect(one.values.get(ELDERLY)).toMatchObject({ sa_pre_total: 45 });
    expect(one.values.get(RESEARCH)).toEqual({ sa_has_pair: false }); // no answers

    const long = await rows<Record<string, unknown>>(longQuery(), [null, null, ELDERLY_RESEARCH]);
    expect(long).toHaveLength(22);
    const wide = toWide(long, SELF_ASSESSMENT_ITEM_SETS).rows;
    expect(wide).toHaveLength(1);
    expect(wide[0]).toMatchObject({ session_id: ELDERLY, research_track: ELDERLY_RESEARCH });
  });

  it("filters the monitor aggregates by track", async () => {
    const from = new Date("2026-12-17T00:00:00Z");
    const opts = { from, excludeCohort: null, minGroup: 1 };
    expect(await readSelfAssessmentAggregate(q, { ...opts, track: ELDERLY_RESEARCH })).toMatchObject({ itemSet: "sa-v4", otherSets: [] });
    expect(await readSelfAssessmentAggregate(q, { ...opts, track: "research" })).toMatchObject({ itemSet: "sa-v2", otherSets: [] });
    const to = new Date("2026-12-18T00:00:00Z");
    expect(await readUsageAggregate(q, { from, to, excludeCohort: null, track: ELDERLY_RESEARCH })).toMatchObject({ sessions: 1, funnel: { game_complete: 1 } });
    expect(await readUsageAggregate(q, { from, to, excludeCohort: null })).toMatchObject({ sessions: 3 });
  });

  it("reads the track parameter", () => {
    expect([null, "", "all", "research", " Elderly_Research_V1 ", "other"].map(parseTrackFilter)).toEqual([
      null, null, null, "research", ELDERLY_RESEARCH, undefined,
    ]);
  });
});
