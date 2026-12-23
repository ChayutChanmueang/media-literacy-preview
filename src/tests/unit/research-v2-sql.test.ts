// @vitest-environment node
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { selectSessions, type Queryable } from "@/lib/export/queries";
import { asksOneQuestionPerPage, ELDERLY_RESEARCH, hasTextSizeControl, RESEARCH_V2 } from "@/lib/researchTrack";
import {
  SELF_ASSESSMENT_ITEM_SETS,
  selfAssessmentChoicesFor,
  selfAssessmentItemSetFor,
  selfAssessmentItemsFor,
} from "@/lib/selfAssessmentPhase";
import { saveSelfAssessmentSubmission, type DbPool } from "@/lib/selfAssessmentStore";
import { selfAssessmentSubmissionSchema } from "@/lib/validations";

const require = createRequire(import.meta.url);
const root = path.resolve(__dirname, "../../..");
const { readElderlySql, readResearchV2Sql } = require(path.join(root, "scripts/db/migrate-self-assessment.cjs"));
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

const RESEARCH = "11111111-1111-4111-8111-111111111111";
const V2 = "55555555-5555-4555-8555-555555555555";
const AT = "2026-12-22T03:00:00.000Z";
let n = 0;
const submission = (session_id: string, phase: "pre" | "post", item_set: keyof typeof SELF_ASSESSMENT_ITEM_SETS, extra = {}) => {
  const ids = [...SELF_ASSESSMENT_ITEM_SETS[item_set]];
  return selfAssessmentSubmissionSchema.parse({
    submission_uuid: `bbbbbbbb-bbbb-4bbb-8bbb-${String(++n).padStart(12, "0")}`,
    session_id,
    phase,
    item_set,
    // the 5-point scale: 2 and 4 are answers research_v2 can give, unlike elderly's 1/3/5
    answers: Object.fromEntries(ids.map((id, i) => [id, i % 2 ? 2 : 4])),
    item_order: ids,
    submitted_at: AT,
    app_mode: "research",
    is_dev_skip: false,
    ...extra,
  });
};

describe("research_v2 asks research's questions one per page with its 5-point scale (US-CF-69)", () => {
  it.each(["pre", "post"] as const)("%s: same items and item set as ?code=research", (phase) => {
    expect(selfAssessmentItemsFor(phase, RESEARCH_V2)).toEqual(selfAssessmentItemsFor(phase, "research"));
    expect(selfAssessmentItemSetFor(phase, RESEARCH_V2)).toBe(selfAssessmentItemSetFor(phase, "research"));
  });

  it("shows five choices, agree first, and the elderly screen and text size", () => {
    expect(selfAssessmentChoicesFor(RESEARCH_V2).map((c) => [c.value, c.label])).toEqual([
      [5, "เห็นด้วยอย่างยิ่ง"],
      [4, "เห็นด้วย"],
      [3, "ไม่แน่ใจ"],
      [2, "ไม่เห็นด้วย"],
      [1, "ไม่เห็นด้วยอย่างยิ่ง"],
    ]);
    expect(selfAssessmentChoicesFor(ELDERLY_RESEARCH).map((c) => c.value)).toEqual([5, 1, 3]);
    expect([RESEARCH_V2, ELDERLY_RESEARCH, "research", null].map((t) => [asksOneQuestionPerPage(t), hasTextSizeControl(t)])).toEqual([
      [true, true],
      [true, true],
      [false, false],
      [false, false],
    ]);
  });
});

describe("research_v2 answers share research's tables, told apart by research_track (US-CF-69)", () => {
  let db: PGlite;
  let pool: DbPool;
  let q: Queryable;
  const rows = async <T>(sql: string, values: unknown[] = []) => (await db.query<T>(sql, values)).rows;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;");
    await db.exec(read("docs/supabase-schema.sql"));
    const query = (text: string, values?: unknown[]) => db.query(text, values) as never;
    pool = { query, connect: async () => ({ query, release: () => {} }) };
    q = { query: (text, values) => db.query(text, values as unknown[]) };
    await db.query(
      `INSERT INTO sessions (id, age_range, app_mode, cohort_code, created_at) VALUES
         ($1, '60-69', 'research', 'research', $3), ($2, '70-79', 'research', 'research_v2', $3)`,
      [RESEARCH, V2, AT],
    );
    await saveSelfAssessmentSubmission(pool, submission(RESEARCH, "pre", "sa-v2", { research_track: "research" }));
    await saveSelfAssessmentSubmission(pool, submission(RESEARCH, "post", "sa-v2-post", { research_track: "research" }));
    await saveSelfAssessmentSubmission(pool, submission(V2, "pre", "sa-v2", { research_track: RESEARCH_V2 }));
    await saveSelfAssessmentSubmission(pool, submission(V2, "post", "sa-v2-post", { research_track: RESEARCH_V2 }));
  });
  afterAll(() => db.close());

  it("the SQL to paste into Supabase is the one generated from the schema", () => {
    expect(read("docs/sql/research-v2.sql")).toBe(readResearchV2Sql());
    expect(read("docs/sql/elderly-research-v1.sql")).toBe(readElderlySql());
  });

  it("stores research_v2 in the original tables with its tag, and research untagged as before", async () => {
    expect(
      await rows("SELECT session_id, phase, research_track FROM self_assessment_submissions ORDER BY session_id, phase DESC"),
    ).toEqual([
      { session_id: RESEARCH, phase: "pre", research_track: null },
      { session_id: RESEARCH, phase: "post", research_track: null },
      { session_id: V2, phase: "pre", research_track: RESEARCH_V2 },
      { session_id: V2, phase: "post", research_track: RESEARCH_V2 },
    ]);
    expect(await rows("SELECT count(*)::int AS n FROM elderly_self_assessment_submissions")).toEqual([{ n: 0 }]);
  });

  it("reports each track in the combined views, so export and monitor filters keep them apart", async () => {
    expect(
      await rows("SELECT DISTINCT session_id, research_track FROM self_assessment_all_submissions ORDER BY session_id"),
    ).toEqual([
      { session_id: RESEARCH, research_track: "research" },
      { session_id: V2, research_track: RESEARCH_V2 },
    ]);
    expect(await rows("SELECT session_id, research_track FROM research_session_tracks ORDER BY session_id")).toEqual([
      { session_id: RESEARCH, research_track: "research" },
      { session_id: V2, research_track: RESEARCH_V2 },
    ]);
    const filter = { sessionId: null, registeredOnly: false, pairOnly: false };
    expect(await selectSessions(q, { ...filter, track: RESEARCH_V2 })).toEqual([V2]);
    expect(await selectSessions(q, { ...filter, track: "research" })).toEqual([RESEARCH]);
    expect(await rows("SELECT session_id FROM self_assessment_pairs ORDER BY session_id")).toEqual([
      { session_id: RESEARCH },
      { session_id: V2 },
    ]);
  });

  it("a session is research_v2 by its cohort before it has answered", async () => {
    const fresh = "66666666-6666-4666-8666-666666666666";
    await db.query("INSERT INTO sessions (id, age_range, app_mode, cohort_code, created_at) VALUES ($1, '60-69', 'research', ' Research_V2 ', $2)", [fresh, AT]);
    expect(await rows("SELECT research_track FROM research_session_tracks WHERE session_id = $1", [fresh])).toEqual([
      { research_track: RESEARCH_V2 },
    ]);
  });

  it("only takes research_v2 as a tag", async () => {
    await expect(db.query("UPDATE self_assessment_submissions SET research_track = 'research' WHERE session_id = $1", [RESEARCH])).rejects.toThrow();
  });

  it("running the pasted SQL again changes no answers", async () => {
    const dump = () => rows("SELECT * FROM self_assessment_submissions ORDER BY submission_uuid");
    const before = await dump();
    await db.exec(read("docs/sql/research-v2.sql"));
    await db.exec(read("docs/sql/research-v2.sql"));
    expect(await dump()).toEqual(before);
  });
});
