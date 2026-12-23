import type { AppMode } from "@/services/progressService";
import { assessmentStateOf, isOpenAfterExpiry, SELF_ASSESSMENT_DRAFT_KEY } from "@/lib/researchExpiry";
import { ELDERLY_RESEARCH, RESEARCH_V2, isResearchTrack, researchTrackOf, type ResearchTrack } from "@/lib/researchTrack";

/**
 * Dev-only: cookie set by the mode switch in the drawer (AppLayout) to try the other mode without
 * restarting the server. Only honoured in dev builds or with NEXT_PUBLIC_ENABLE_DEV_HUB=true (same as
 * the other dev buttons, see devSkip.ts).
 */
export const DEV_APP_MODE_COOKIE = "naplab_ml_dev_app_mode";

/** Runtime mode cookie set by a research link (`/?code=…`) or the staff mode switch in the drawer. */
export const APP_MODE_COOKIE = "naplab_ml_app_mode";

/** Optional cohort identifier captured from `/?code=...` and stored on the session row. */
export const COHORT_CODE_COOKIE = "naplab_ml_cohort_code";

/** One-request marker consumed by AppLayout to clear client-only session and progress storage. */
export const MODE_RESET_COOKIE = "naplab_ml_mode_reset";

/**
 * Set by the proxy on the forwarded request only, never on the device: the session has expired but this page stays open
 * on its research link (US-CF-72).
 */
export const EXPIRED_PAGE_OPEN_COOKIE = "naplab_ml_expired_page_open";

/** HttpOnly flag unlocking the mode switch in the drawer for facilitators/staff (`?staff=1` or PIN). */
export const STAFF_MODE_COOKIE = "naplab_ml_staff_mode";

export const RESEARCH_MODE_MAX_AGE_SECONDS = 8 * 60 * 60;
export const RESEARCH_MODE_MAX_AGE_MS = RESEARCH_MODE_MAX_AGE_SECONDS * 1000;

function isDevModeSwitchEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ENABLE_DEV_HUB === "true";
}

/**
 * โหมดของแอปสำหรับ deployment นี้ อ่านจาก env `APP_MODE` ("research" | "normal")
 * - research = มีแบบทดสอบก่อน/หลังเรียน (pre-post test) + เข้าสายเนื้อเรื่องอัตโนมัติ
 * - normal   = ไม่มี pre-post test ผู้เล่นเลือกโหมดเนื้อเรื่อง/โหมดอิสระเอง (ค่าเริ่มต้น)
 *
 * เรียกจาก Server Component / proxy / Route Handler เท่านั้น
 */
export function getServerAppMode(devOverride?: string, modeCookie?: string): AppMode {
  if (isDevModeSwitchEnabled() && (devOverride === "research" || devOverride === "normal")) {
    return devOverride;
  }
  if (modeCookie === "research" || modeCookie === "normal") {
    return modeCookie;
  }
  return process.env.APP_MODE?.trim().toLowerCase() === "research" ? "research" : "normal";
}

/** The code of the original research link. */
const researchAccessCode = () => process.env.RESEARCH_ACCESS_CODE?.trim() || "research";

/**
 * The research link a `?code=` belongs to, in the one spelling that is stored as the cohort code, or null for an
 * unknown code. Case-insensitive: `RESEARCH_ACCESS_CODE` (defaults to `"research"`), `elderly_research_v1` or `research_v2`.
 */
export function matchResearchCode(code: string | null | undefined): string | null {
  const candidate = code?.trim().toLowerCase();
  if (!candidate) return null;
  return [ELDERLY_RESEARCH, RESEARCH_V2, researchAccessCode()].find((known) => known.toLowerCase() === candidate) ?? null;
}

export type ModeEntry =
  | { appMode: "normal" }
  | { appMode: "research"; cohortCode: string };

/** Parse one public `?code=` entry into a mode command. Normal is reserved for leaving research mode. */
export function matchModeCode(code: string | null | undefined): ModeEntry | null {
  const candidate = code?.trim().toLowerCase();
  if (candidate === "normal" || candidate === "public") return { appMode: "normal" };
  const cohortCode = matchResearchCode(candidate);
  return cohortCode ? { appMode: "research", cohortCode } : null;
}

/** Checks a staff unlock PIN against `STAFF_MODE_PIN`. Returns false when unset or empty. */
export function verifyStaffPin(pin: string): boolean {
  const expected = process.env.STAFF_MODE_PIN?.trim();
  if (!expected) return false;
  return pin.trim() === expected;
}

export interface SessionModeMeta {
  appMode: AppMode;
  cohortCode: string | null;
  /** Which research link's version of the app applies; null in normal mode. */
  researchTrack: ResearchTrack | null;
}

/** A JSON cookie, stored as is or URL-encoded; null when missing or broken. */
function parseJsonCookie(value: string | undefined): Record<string, unknown> | null {
  if (!value) return null;
  for (const read of [(v: string) => v, decodeURIComponent]) {
    try {
      const parsed = JSON.parse(read(value));
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {}
  }
  return null;
}

/** The mode, research track and expiry the session cookie was created with (progressService.getOrCreateSession). */
function parseSessionCookie(value: string | undefined): {
  sessionId?: string;
  appMode?: AppMode;
  researchTrack?: ResearchTrack;
  modeExpiresAt?: number;
} | null {
  const parsed = parseJsonCookie(value);
  if (!parsed) return null;
  const sessionId = typeof parsed.sessionId === "string" ? parsed.sessionId : undefined;
  const appMode = parsed.appMode === "normal" || parsed.appMode === "research" ? parsed.appMode : undefined;
  const researchTrack = isResearchTrack(parsed.researchTrack) ? parsed.researchTrack : undefined;
  const modeExpiresAt =
    typeof parsed.modeExpiresAt === "number" && Number.isFinite(parsed.modeExpiresAt)
      ? parsed.modeExpiresAt
      : undefined;
  return { sessionId, appMode, researchTrack, modeExpiresAt };
}

function isStoredResearchActive(cookies: { get(name: string): { value: string } | undefined }, now: number) {
  const session = parseSessionCookie(cookies.get("naplab_ml_session")?.value);
  return session?.appMode === "research" &&
    typeof session.modeExpiresAt === "number" &&
    session.modeExpiresAt > now;
}

export function isResearchModeExpired(
  cookies: { get(name: string): { value: string } | undefined },
  now = Date.now(),
): boolean {
  const session = parseSessionCookie(cookies.get("naplab_ml_session")?.value);
  return session?.appMode === "research" &&
    typeof session.modeExpiresAt === "number" &&
    session.modeExpiresAt <= now;
}

/** For the proxy: whether an expired research session may still show this page (researchExpiry.ts). */
export function isPageOpenAfterExpiry(
  pathname: string,
  cookies: { get(name: string): { value: string } | undefined },
): boolean {
  const sessionId = parseSessionCookie(cookies.get("naplab_ml_session")?.value)?.sessionId;
  const read = (name: string) => parseJsonCookie(cookies.get(name)?.value);
  return isOpenAfterExpiry(pathname, (phase) =>
    assessmentStateOf(phase, sessionId, read(`${SELF_ASSESSMENT_DRAFT_KEY}_${phase}`), read("naplab_ml_progress")),
  );
}

/**
 * Resolves the effective mode from any Next.js cookie jar.
 *
 * Mode and cohort cookies last eight hours. An active session of a coded track (elderly_research_v1, research_v2) may
 * restore those cookies from localStorage while its own mode expiry is still in the future. After the expiry only the
 * pages the proxy marked with EXPIRED_PAGE_OPEN_COOKIE keep the session's research link.
 */
export function getSessionModeFromCookies(cookies: {
  get(name: string): { value: string } | undefined;
}): SessionModeMeta {
  const devOverride = cookies.get(DEV_APP_MODE_COOKIE)?.value;
  const modeCookie = cookies.get(APP_MODE_COOKIE)?.value;
  const isMode = (value: string | undefined) => value === "research" || value === "normal";
  const chosen = isMode(modeCookie) || (isDevModeSwitchEnabled() && isMode(devOverride));

  let appMode = getServerAppMode(devOverride, modeCookie);
  let cohortCode = cookies.get(COHORT_CODE_COOKIE)?.value?.trim() || null;
  const modeIsOpen = !chosen || (appMode === "research" && !cohortCode);
  const expired = isResearchModeExpired(cookies);
  if (expired && cookies.get(EXPIRED_PAGE_OPEN_COOKIE)) {
    const track = parseSessionCookie(cookies.get("naplab_ml_session")?.value)?.researchTrack ?? "research";
    appMode = "research";
    // The cohort cookie may be gone, or hold another link by now
    if (!cohortCode || researchTrackOf(appMode, cohortCode) !== track) {
      cohortCode = track === "research" ? researchAccessCode() : track;
    }
  } else if (expired) {
    appMode = "normal";
    cohortCode = null;
  } else if (modeIsOpen && isStoredResearchActive(cookies, Date.now())) {
    const sessionTrack = parseSessionCookie(cookies.get("naplab_ml_session")?.value)?.researchTrack;
    if (sessionTrack === ELDERLY_RESEARCH || sessionTrack === RESEARCH_V2) {
      appMode = "research";
      cohortCode = sessionTrack;
    }
  }
  return { appMode, cohortCode, researchTrack: researchTrackOf(appMode, cohortCode) };
}
