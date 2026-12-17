// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ITEMS from "@/data/self-assessment-items.json";
import { ELDERLY_RESEARCH } from "@/lib/researchTrack";
import {
  findItemSetProblem,
  SELF_ASSESSMENT_ITEM_SETS,
  selfAssessmentItemSetFor,
  selfAssessmentItemsFor,
} from "@/lib/selfAssessmentPhase";
import { bindTestQuery } from "@/lib/dataApi";
import {
  getSelfAssessmentStatus,
  saveSelfAssessmentSubmission,
  type DbPool,
} from "@/lib/selfAssessmentStore";
import { selfAssessmentSubmissionSchema, type SelfAssessmentSubmissionInput } from "@/lib/validations";

// Most cases use the pre set (sa-v4, 9 items); the post set (sa-v4-post) adds the postOnly items sa4-10…sa4-13.
const SELF_ASSESSMENT_ITEM_SET = selfAssessmentItemSetFor("pre", ELDERLY_RESEARCH);
const ids = [...SELF_ASSESSMENT_ITEM_SETS[SELF_ASSESSMENT_ITEM_SET]];
const postIds = ITEMS.map((item) => item.id);
const shuffled = [...ids].reverse();
const SESSION = "11111111-1111-4111-8111-111111111111";
let counter = 0;

function submission(overrides: Partial<SelfAssessmentSubmissionInput> = {}): SelfAssessmentSubmissionInput {
  counter++;
  return {
    submission_uuid: `aaaaaaaa-aaaa-4aaa-8aaa-${String(counter).padStart(12, "0")}`,
    session_id: SESSION,
    phase: "pre",
    item_set: SELF_ASSESSMENT_ITEM_SET,
    answers: Object.fromEntries(ids.map((id) => [id, id === "sa4-07" ? 1 : 5])),
    item_order: shuffled,
    started_at: "2026-10-28T03:00:00.000Z",
    submitted_at: "2026-10-28T03:02:00.000Z",
    app_mode: "research",
    app_version: "0.24.0",
    is_dev_skip: false,
    ...overrides,
  };
}

describe("self-assessment submission validation", () => {
  it("accepts a full 9-item submission", () => {
    const input = submission();
    expect(selfAssessmentSubmissionSchema.safeParse(input).success).toBe(true);
    expect(findItemSetProblem(input.item_set, input.answers, input.item_order)).toBeNull();
  });

  it("elderly_research_v1 uses sa-v4 (9 items) for pre and sa-v4-post (those 9 + sa4-10…sa4-13) for post", () => {
    expect(selfAssessmentItemSetFor("pre", ELDERLY_RESEARCH)).toBe("sa-v4");
    expect(selfAssessmentItemSetFor("post", ELDERLY_RESEARCH)).toBe("sa-v4-post");
    expect(ids).toHaveLength(9);
    expect(SELF_ASSESSMENT_ITEM_SETS["sa-v4-post"]).toEqual([...ids, "sa4-10", "sa4-11", "sa4-12", "sa4-13"]);
    const post = submission({
      phase: "post",
      item_set: "sa-v4-post",
      answers: Object.fromEntries(postIds.map((id) => [id, 5])),
      item_order: [...postIds].reverse(),
    });
    expect(findItemSetProblem(post.item_set, post.answers, post.item_order)).toBeNull();
    // the post set needs the 4 extra items
    expect(findItemSetProblem("sa-v4-post", submission().answers, shuffled)).toMatch(/item_order/);
  });

  it("?code=research and normal mode keep sa-v2 (13 items) and sa-v2-post (17) with all five answers", () => {
    for (const track of ["research", null] as const) {
      expect(selfAssessmentItemSetFor("pre", track)).toBe("sa-v2");
      expect(selfAssessmentItemSetFor("post", track)).toBe("sa-v2-post");
      for (const [phase, count] of [["pre", 13], ["post", 17]] as const) {
        const shown = selfAssessmentItemsFor(phase, track).map((item) => item.id);
        expect(shown).toHaveLength(count);
        const answers = Object.fromEntries(shown.map((id, i) => [id, (i % 5) + 1]));
        expect(findItemSetProblem(selfAssessmentItemSetFor(phase, track), answers, shown)).toBeNull();
      }
    }
  });

  it("still accepts the retired sa-v1 / sa-v1-post sets for submissions queued before sa-v2", () => {
    const v1 = [...SELF_ASSESSMENT_ITEM_SETS["sa-v1"]];
    const v1Post = [...SELF_ASSESSMENT_ITEM_SETS["sa-v1-post"]];
    expect(v1).toHaveLength(12);
    expect(v1Post).toEqual([...v1, "sa-13", "sa-14", "sa-15"]);
    const answersFor = (list: string[]) => Object.fromEntries(list.map((id) => [id, 3]));
    expect(findItemSetProblem("sa-v1", answersFor(v1), [...v1].reverse())).toBeNull();
    expect(findItemSetProblem("sa-v1-post", answersFor(v1Post), v1Post)).toBeNull();
    // sa-v1 ids don't satisfy sa-v4 and vice versa
    expect(findItemSetProblem("sa-v4", answersFor(v1), v1)).toMatch(/item_order/);
    expect(findItemSetProblem("sa-v1", submission().answers, shuffled)).toMatch(/item_order/);
  });

  it("still accepts sa-v2 / sa-v2-post with every value from 1 to 5 (submissions queued before sa-v3)", () => {
    const v2 = [...SELF_ASSESSMENT_ITEM_SETS["sa-v2"]];
    const v2Post = [...SELF_ASSESSMENT_ITEM_SETS["sa-v2-post"]];
    expect(v2).toHaveLength(13);
    expect(v2Post).toHaveLength(17);
    const answersFor = (list: string[]) => Object.fromEntries(list.map((id, i) => [id, (i % 5) + 1]));
    expect(findItemSetProblem("sa-v2", answersFor(v2), v2)).toBeNull();
    expect(findItemSetProblem("sa-v2-post", answersFor(v2Post), v2Post)).toBeNull();
    expect(findItemSetProblem("sa-v4", answersFor(v2), v2)).toMatch(/item_order/);
  });

  it("still accepts sa-v3 / sa-v3-post, with 1, 3 and 5 only (submissions queued before sa-v4)", () => {
    const v3 = [...SELF_ASSESSMENT_ITEM_SETS["sa-v3"]];
    const v3Post = [...SELF_ASSESSMENT_ITEM_SETS["sa-v3-post"]];
    expect(v3).toHaveLength(13);
    expect(v3Post).toEqual([...v3, "sa3-14", "sa3-15", "sa3-16", "sa3-17"]);
    const answersFor = (list: string[], value: number) => Object.fromEntries(list.map((id) => [id, value]));
    expect(findItemSetProblem("sa-v3", answersFor(v3, 3), v3)).toBeNull();
    expect(findItemSetProblem("sa-v3-post", answersFor(v3Post, 5), v3Post)).toBeNull();
    expect(findItemSetProblem("sa-v3", answersFor(v3, 4), v3)).toMatch(/not a choice/);
  });

  it.each([2, 4])("rejects the value %s for the 3-choice sets", (value) => {
    const input = submission({ answers: { ...submission().answers, "sa4-01": value } });
    expect(findItemSetProblem("sa-v4", input.answers, input.item_order)).toMatch(/not a choice/);
    const post = Object.fromEntries(postIds.map((id) => [id, value]));
    expect(findItemSetProblem("sa-v4-post", post, postIds)).toMatch(/not a choice/);
  });

  it.each([0, 6, 3.5])("rejects the value %s", (value) => {
    const input = submission({ answers: { ...submission().answers, "sa4-01": value } });
    expect(selfAssessmentSubmissionSchema.safeParse(input).success).toBe(false);
  });

  it("rejects bad uuids and unknown phases", () => {
    expect(selfAssessmentSubmissionSchema.safeParse(submission({ submission_uuid: "x" })).success).toBe(false);
    expect(selfAssessmentSubmissionSchema.safeParse({ ...submission(), phase: "mid" }).success).toBe(false);
  });

  it("rejects answers that are missing, extra, or keyed by position", () => {
    const { "sa4-08": _dropped, ...missing } = submission().answers;
    expect(findItemSetProblem(SELF_ASSESSMENT_ITEM_SET, missing, ids)).toMatch(/answers/);
    expect(findItemSetProblem(SELF_ASSESSMENT_ITEM_SET, { ...submission().answers, "sa4-10": 3 }, ids)).toMatch(/answers/);
    const byPosition = Object.fromEntries(ids.map((_, i) => [String(i + 1), 3]));
    expect(findItemSetProblem(SELF_ASSESSMENT_ITEM_SET, byPosition, ids)).toMatch(/answers/);
  });

  it("rejects an item_order with repeats or the wrong ids, and unknown item sets", () => {
    const answers = submission().answers;
    expect(findItemSetProblem(SELF_ASSESSMENT_ITEM_SET, answers, [...ids.slice(1), ids[1]])).toMatch(/duplicate/);
    expect(findItemSetProblem(SELF_ASSESSMENT_ITEM_SET, answers, ids.slice(1))).toMatch(/item_order/);
    expect(findItemSetProblem("sa-v0", answers, ids)).toMatch(/unknown item_set/);
  });
});

describe("self-assessment store and API (real schema on PGlite)", () => {
  let db: PGlite;
  let pool: DbPool;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(fs.readFileSync(path.resolve(__dirname, "../../../docs/supabase-schema.sql"), "utf8"));
    const query = (text: string, values?: unknown[]) => db.query(text, values) as never;
    pool = { query, connect: async () => ({ query, release: () => {} }) };
    bindTestQuery(query);
  });

  afterAll(async () => {
    bindTestQuery(null);
    await db.close();
  });

  beforeEach(async () => {
    await db.exec("DELETE FROM self_assessment_submissions; DELETE FROM sessions;");
  });

  const rows = async <T>(sql: string, values: unknown[] = []) => (await db.query<T>(sql, values)).rows;

  it("saves the submission and one answer row per item, keyed by item id with its on-screen position", async () => {
    const input = submission();
    const result = await saveSelfAssessmentSubmission(pool, input);

    expect(result).toMatchObject({ status: "created", submission: { submission_uuid: input.submission_uuid, phase: "pre" } });
    const answers = await rows<{ item_id: string; value: number; shown_position: number }>(
      "SELECT item_id, value, shown_position FROM self_assessment_answers WHERE submission_uuid = $1",
      [input.submission_uuid],
    );
    expect(answers).toHaveLength(9);
    expect(answers.find((a) => a.item_id === "sa4-07")).toEqual({
      item_id: "sa4-07",
      value: 1,
      shown_position: shuffled.indexOf("sa4-07") + 1,
    });
    // the session row is created on the fly (consent may not have synced yet)
    expect(await rows("SELECT age_range FROM sessions WHERE id = $1", [SESSION])).toEqual([{ age_range: "unknown" }]);
  });

  it("saves a 13-item sa-v4-post post-test and pairs it with the sa-v4 pre-test, totals over each set", async () => {
    await saveSelfAssessmentSubmission(pool, submission()); // pre: 8×5 + 1 = 41
    const post = submission({
      phase: "post",
      item_set: "sa-v4-post",
      answers: Object.fromEntries(postIds.map((id) => [id, 5])), // 13×5 = 65
      item_order: [...postIds].reverse(),
      submitted_at: "2026-10-28T04:00:00.000Z",
      started_at: "2026-10-28T03:58:00.000Z",
    });
    expect(await saveSelfAssessmentSubmission(pool, post)).toMatchObject({ status: "created" });
    expect(await rows("SELECT 1 FROM self_assessment_answers WHERE submission_uuid = $1", [post.submission_uuid])).toHaveLength(13);
    expect(
      await rows("SELECT phase, item_set, answered::int, total::int, is_complete FROM self_assessment_scores ORDER BY phase DESC"),
    ).toEqual([
      { phase: "pre", item_set: "sa-v4", answered: 9, total: 41, is_complete: true },
      { phase: "post", item_set: "sa-v4-post", answered: 13, total: 65, is_complete: true },
    ]);
    expect(await rows("SELECT item_set, post_item_set, pre_total::int, post_total::int, diff::int FROM self_assessment_pairs")).toEqual([
      { item_set: "sa-v4", post_item_set: "sa-v4-post", pre_total: 41, post_total: 65, diff: 24 },
    ]);
  });

  it("does not pair a retired sa-v1 pre-test with a sa-v4-post post-test (wording differs)", async () => {
    const v1 = [...SELF_ASSESSMENT_ITEM_SETS["sa-v1"]];
    await saveSelfAssessmentSubmission(pool, {
      ...submission(),
      item_set: "sa-v1",
      answers: Object.fromEntries(v1.map((id) => [id, 3])),
      item_order: v1,
    });
    await saveSelfAssessmentSubmission(pool, submission({
      phase: "post",
      item_set: "sa-v4-post",
      answers: Object.fromEntries(postIds.map((id) => [id, 5])),
      item_order: postIds,
      submitted_at: "2026-10-28T04:00:00.000Z",
      started_at: "2026-10-28T03:58:00.000Z",
    }));
    expect(await rows("SELECT item_set, answered::int, is_complete FROM self_assessment_scores ORDER BY phase DESC")).toEqual([
      { item_set: "sa-v1", answered: 12, is_complete: true },
      { item_set: "sa-v4-post", answered: 13, is_complete: true },
    ]);
    expect(await rows("SELECT 1 FROM self_assessment_pairs")).toEqual([]);
  });

  it("does not pair a 5-point sa-v2 pre-test with a 3-choice sa-v4-post post-test", async () => {
    const v2 = [...SELF_ASSESSMENT_ITEM_SETS["sa-v2"]];
    await saveSelfAssessmentSubmission(pool, {
      ...submission(),
      item_set: "sa-v2",
      answers: Object.fromEntries(v2.map((id) => [id, 4])),
      item_order: v2,
    });
    await saveSelfAssessmentSubmission(pool, submission({
      phase: "post",
      item_set: "sa-v4-post",
      answers: Object.fromEntries(postIds.map((id) => [id, 5])),
      item_order: postIds,
      submitted_at: "2026-10-28T04:00:00.000Z",
      started_at: "2026-10-28T03:58:00.000Z",
    }));
    expect(await rows("SELECT item_set FROM self_assessment_scores WHERE is_complete ORDER BY phase DESC")).toEqual([
      { item_set: "sa-v2" },
      { item_set: "sa-v4-post" },
    ]);
    expect(await rows("SELECT 1 FROM self_assessment_pairs")).toEqual([]);
  });

  it("seeds the same items and wording as self-assessment-items.json", async () => {
    const seeded = await rows("SELECT item_id AS id, text FROM self_assessment_items WHERE item_set = 'sa-v4-post' ORDER BY sort_order");
    expect(seeded).toEqual(ITEMS.map(({ id, text }) => ({ id, text })));
    const pre = await rows("SELECT item_id AS id, text FROM self_assessment_items WHERE item_set = 'sa-v4' ORDER BY sort_order");
    expect(pre).toEqual(ITEMS.filter((item) => !item.postOnly).map(({ id, text }) => ({ id, text })));
  });

  it("does not pair sets whose items differ", async () => {
    await db.exec(`INSERT INTO self_assessment_item_sets (item_set, item_count) VALUES ('sa-test', 1) ON CONFLICT DO NOTHING;
      INSERT INTO self_assessment_items (item_set, item_id, text, sort_order) VALUES ('sa-test', 'sa-01', 'other text', 1)
      ON CONFLICT DO NOTHING;`);
    await saveSelfAssessmentSubmission(pool, submission());
    await saveSelfAssessmentSubmission(pool, {
      ...submission({ phase: "post", submitted_at: "2026-10-28T04:00:00.000Z", started_at: "2026-10-28T03:58:00.000Z" }),
      item_set: "sa-test",
      answers: { "sa-01": 5 },
      item_order: ["sa-01"],
    });
    expect(await rows("SELECT 1 FROM self_assessment_pairs")).toEqual([]);
  });

  it("treats a resend of the same submission_uuid as a duplicate", async () => {
    const input = submission();
    await saveSelfAssessmentSubmission(pool, input);
    expect(await saveSelfAssessmentSubmission(pool, input)).toEqual({ status: "duplicate", reason: "same_submission" });
    expect(await rows("SELECT 1 FROM self_assessment_answers")).toHaveLength(9);
  });

  it("allows each phase once per session, but dev-skip runs on top", async () => {
    await saveSelfAssessmentSubmission(pool, submission());
    expect(await saveSelfAssessmentSubmission(pool, submission())).toEqual({
      status: "duplicate",
      reason: "phase_already_done",
    });
    expect((await saveSelfAssessmentSubmission(pool, submission({ is_dev_skip: true }))).status).toBe("created");
    expect((await saveSelfAssessmentSubmission(pool, submission({ phase: "post" }))).status).toBe("created");
  });

  it("keeps the answers when the device clock puts started_at after submitted_at", async () => {
    const input = submission({ started_at: "2026-10-28T04:00:00.000Z" });
    expect((await saveSelfAssessmentSubmission(pool, input)).status).toBe("created");
    expect(await rows("SELECT started_at FROM self_assessment_submissions")).toEqual([{ started_at: null }]);
  });

  it("rolls the submission back when an answer row fails", async () => {
    const input = submission({ item_set: "sa-v9" }); // not seeded: FK on the submission row fails
    await expect(saveSelfAssessmentSubmission(pool, input)).rejects.toThrow();
    const broken = submission();
    broken.answers = { ...broken.answers, "sa4-01": 9 }; // bypasses zod: CHECK on the answer row fails
    await expect(saveSelfAssessmentSubmission(pool, broken)).rejects.toThrow();
    expect(await rows("SELECT 1 FROM self_assessment_submissions")).toHaveLength(0);
  });

  it("reports which phases a session has done, ignoring dev-skip rows", async () => {
    expect(await getSelfAssessmentStatus(pool, SESSION)).toEqual({ pre: false, post: false });
    await saveSelfAssessmentSubmission(pool, submission());
    await saveSelfAssessmentSubmission(pool, submission({ phase: "post", is_dev_skip: true }));
    expect(await getSelfAssessmentStatus(pool, SESSION)).toEqual({ pre: true, post: false });
  });

  describe("route /api/self-assessment", () => {
    const post = async (body: unknown) => {
      const { POST } = await import("@/app/api/self-assessment/route");
      const response = await POST(
        new NextRequest("http://localhost/api/self-assessment", {
          method: "POST",
          body: typeof body === "string" ? body : JSON.stringify(body),
        }),
      );
      return { status: response.status, body: await response.json() };
    };
    const get = async (query: string) => {
      const { GET } = await import("@/app/api/self-assessment/route");
      const response = await GET(new NextRequest(`http://localhost/api/self-assessment${query}`));
      return { status: response.status, body: await response.json() };
    };

    it("POST returns 201, then 200 duplicate for the same body", async () => {
      const input = submission();
      expect(await post(input)).toMatchObject({ status: 201, body: { submission: { submission_uuid: input.submission_uuid } } });
      expect(await post(input)).toEqual({ status: 200, body: { duplicate: true, reason: "same_submission" } });
    });

    it("POST returns 400 for bad JSON, schema errors and incomplete answer sets", async () => {
      expect((await post("{")).status).toBe(400);
      expect((await post({ ...submission(), phase: "mid" })).status).toBe(400);
      const { "sa4-03": _dropped, ...answers } = submission().answers;
      expect(await post(submission({ answers }))).toMatchObject({ status: 400, body: { reason: expect.stringMatching(/answers/) } });
      expect(await rows("SELECT 1 FROM self_assessment_submissions")).toHaveLength(0);
    });

    it("POST returns 500 without details when the database fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await db.exec("ALTER TABLE self_assessment_answers RENAME TO self_assessment_answers_off");
      try {
        expect(await post(submission())).toEqual({ status: 500, body: { error: "ไม่สามารถบันทึกแบบทดสอบได้" } });
      } finally {
        await db.exec("ALTER TABLE self_assessment_answers_off RENAME TO self_assessment_answers");
      }
      expect(await rows("SELECT 1 FROM self_assessment_submissions")).toHaveLength(0);
    });

    it("GET returns the phase status and rejects a missing or invalid session_id", async () => {
      await post(submission());
      expect(await get(`?session_id=${SESSION}`)).toEqual({ status: 200, body: { status: { pre: true, post: false } } });
      expect((await get("")).status).toBe(400);
      expect((await get("?session_id=nope")).status).toBe(400);
    });
  });
});
