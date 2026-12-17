import type { SelfAssessmentPhase } from "@/lib/selfAssessmentPhase";
import type { SelfAssessmentSubmissionInput } from "@/lib/validations";

// Server-side reads/writes for the research pre/post self-assessment tables
// (self_assessment_submissions + self_assessment_answers, and the elderly_* pair for elderly_research_v1;
// DDL in docs/supabase-schema.sql). The database function picks the pair from research_track.

export interface DbResult<Row> {
  rows: Row[];
}

export interface DbClient {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<DbResult<Row>>;
  release(): void;
}

/** The subset of pg.Pool used here (tests pass a PGlite-backed stand-in). */
export interface DbPool {
  connect(): Promise<DbClient>;
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<DbResult<Row>>;
}

export interface SavedSubmission {
  submission_uuid: string;
  phase: SelfAssessmentPhase;
  received_at: string;
}

export type DuplicateReason = "same_submission" | "phase_already_done";

export type SaveResult =
  | { status: "created"; submission: SavedSubmission }
  | { status: "duplicate"; reason: DuplicateReason };

export type SelfAssessmentStatus = Record<SelfAssessmentPhase, boolean>;

/**
 * Saves one submission and its answers in a single transaction, so a submission row never
 * exists without its answers. Expects input already checked by selfAssessmentSubmissionSchema
 * and findItemSetProblem().
 *
 * Resending the same submission_uuid, or a second non-dev-skip submission for a phase the
 * session already did, saves nothing and reports a duplicate (uq_sa_submissions_once_per_phase).
 */
export async function saveSelfAssessmentSubmission(
  pool: DbPool,
  input: SelfAssessmentSubmissionInput,
): Promise<SaveResult> {
  // The transaction, the duplicate rules, and the clock check live in
  // public.save_self_assessment_submission so the HTTPS API and these tests share one implementation.
  const result = await pool.query<{ result: SaveResult | string }>(
    "SELECT public.save_self_assessment_submission($1::jsonb) AS result",
    [JSON.stringify(input)],
  );
  const value = result.rows[0]?.result;
  if (value == null) throw new Error("save_self_assessment_submission returned nothing");
  return typeof value === "string" ? (JSON.parse(value) as SaveResult) : value;
}

/** Which phases a session has already submitted (dev-skip rows don't count; backfilled rows do). */
export async function getSelfAssessmentStatus(
  pool: DbPool,
  sessionId: string,
): Promise<SelfAssessmentStatus> {
  const result = await pool.query<{ phase: SelfAssessmentPhase }>(
    `SELECT DISTINCT phase FROM self_assessment_all_submissions
     WHERE session_id = $1 AND NOT is_dev_skip`,
    [sessionId],
  );
  const done = new Set(result.rows.map((row) => row.phase));
  return { pre: done.has("pre"), post: done.has("post") };
}
