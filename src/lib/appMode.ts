import type { AppMode } from "@/services/progressService";

/**
 * Dev-only: cookie set by the mode switch in the drawer (AppLayout) to try the other mode without
 * restarting the server. Only honoured in dev builds or with NEXT_PUBLIC_ENABLE_DEV_HUB=true (same as
 * the other dev buttons, see devSkip.ts).
 */
export const DEV_APP_MODE_COOKIE = "naplab_ml_dev_app_mode";

/** Runtime mode cookie set by `/?code=research` or the staff mode switch in the drawer. */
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

/** Case-insensitive match against `RESEARCH_ACCESS_CODE` (defaults to `"research"`). */
export function matchesResearchAccessCode(code: string | null | undefined): boolean {
  const candidate = code?.trim().toLowerCase();
  if (!candidate) return false;
  const expected = (process.env.RESEARCH_ACCESS_CODE?.trim() || "research").toLowerCase();
  return candidate === expected;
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
}

/** Resolves the effective `{ appMode, cohortCode }` from any Next.js cookie jar. */
export function getSessionModeFromCookies(cookies: {
  get(name: string): { value: string } | undefined;
}): SessionModeMeta {
  return {
    appMode: getServerAppMode(
      cookies.get(DEV_APP_MODE_COOKIE)?.value,
      cookies.get(APP_MODE_COOKIE)?.value,
    ),
    cohortCode: cookies.get(COHORT_CODE_COOKIE)?.value?.trim() || null,
  };
}
