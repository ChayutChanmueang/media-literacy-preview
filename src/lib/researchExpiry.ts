/**
 * What a research participant may still open once the session's 8 hours are over (US-CF-72).
 *
 * The expired session is kept as it is until the participant opens a link or the home page, so an unfinished pre/post
 * self-assessment is finished and sent on the session, questions and research link it was started on. Every other
 * learner page leads to RESEARCH_EXPIRED_PATH. The proxy (cookies) and progressService (localStorage) share these rules.
 */
import type { SelfAssessmentPhase } from "@/lib/selfAssessmentPhase";

/** "Time is up, open the link or QR again" */
export const RESEARCH_EXPIRED_PATH = "/session-expired";

/** Suffixed with the phase: naplab_ml_sa_draft_pre / _post, in localStorage and as a cookie. */
export const SELF_ASSESSMENT_DRAFT_KEY = "naplab_ml_sa_draft";

/** What this device knows about one phase of the expired session. */
export interface AssessmentState {
  /** Answers given but not submitted */
  hasDraft: boolean;
  submitted: boolean;
}

/** Pages of a participant's visit; not the home page, staff pages or developer pages. */
export const isLearnerPath = (pathname: string) =>
  pathname !== "/" && !["/facilitator", "/dev", "/admin"].some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Whether an expired session may still show `pathname`. */
export function isOpenAfterExpiry(pathname: string, assessment: (phase: SelfAssessmentPhase) => AssessmentState): boolean {
  if (pathname === RESEARCH_EXPIRED_PATH) return true;
  // The course end, reached from the thank-you page of the post-test
  if (pathname === "/lessons/complete") return assessment("post").submitted;
  const phase = /^\/self-assessment\/(pre|post)(?:\/|$)/.exec(pathname)?.[1] as SelfAssessmentPhase | undefined;
  if (!phase) return false;
  const { hasDraft, submitted } = assessment(phase);
  return hasDraft || submitted;
}

/** Reads the state from the stored draft and progress, whichever storage they come from. */
export function assessmentStateOf(
  phase: SelfAssessmentPhase,
  sessionId: string | undefined,
  draft: unknown,
  progress: unknown,
): AssessmentState {
  const stored = draft as { session_id?: unknown; answers?: unknown } | null | undefined;
  const done = (progress as { selfAssessment?: Record<string, unknown> } | null | undefined)?.selfAssessment;
  return {
    hasDraft: !!sessionId && stored?.session_id === sessionId && Object.keys(stored.answers ?? {}).length > 0,
    submitted: !!done?.[phase],
  };
}
