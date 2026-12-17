import type { AppMode } from "@/services/progressService";
import { ELDERLY_RESEARCH, researchTrackOf, type ResearchTrack } from "@/lib/researchTrack";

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

/** HttpOnly flag unlocking the mode switch in the drawer for facilitators/staff (`?staff=1` or PIN). */
export const STAFF_MODE_COOKIE = "naplab_ml_staff_mode";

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

/**
 * The research link a `?code=` belongs to, in the one spelling that is stored as the cohort code, or null for an
 * unknown code. Case-insensitive: `RESEARCH_ACCESS_CODE` (defaults to `"research"`) or `elderly_research_v1`.
 */
export function matchResearchCode(code: string | null | undefined): string | null {
  const candidate = code?.trim().toLowerCase();
  if (!candidate) return null;
  const accessCode = process.env.RESEARCH_ACCESS_CODE?.trim() || "research";
  return [ELDERLY_RESEARCH, accessCode].find((known) => known.toLowerCase() === candidate) ?? null;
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

/** Whether the session cookie was created on the elderly research track (progressService.getOrCreateSession). */
function isElderlySessionCookie(value: string | undefined): boolean {
  if (!value) return false;
  for (const read of [(v: string) => v, decodeURIComponent]) {
    try {
      return JSON.parse(read(value))?.researchTrack === ELDERLY_RESEARCH;
    } catch {}
  }
  return false;
}

/**
 * Resolves the effective mode from any Next.js cookie jar.
 *
 * The mode and cohort cookies last 24 hours but the session lasts a year, so once they are gone a session from the
 * elderly link keeps its own track instead of falling to the deployment's default mode halfway through.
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
  if (modeIsOpen && isElderlySessionCookie(cookies.get("naplab_ml_session")?.value)) {
    appMode = "research";
    cohortCode = ELDERLY_RESEARCH;
  }
  return { appMode, cohortCode, researchTrack: researchTrackOf(appMode, cohortCode) };
}
