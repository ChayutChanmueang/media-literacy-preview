/**
 * Progress & Session Persistence Service (Hybrid LocalStorage & Cookie Backup)
 * Optimized for LINE In-App Browser to prevent data loss.
 */
import { apiClient } from "./apiClient";
import { getMeasuredTextZoom } from "@/lib/textFit";
import {
  assessmentStateOf,
  isLearnerPath,
  isOpenAfterExpiry,
  RESEARCH_EXPIRED_PATH,
  SELF_ASSESSMENT_DRAFT_KEY,
} from "@/lib/researchExpiry";
import type { SelfAssessmentPhase } from "@/lib/selfAssessmentPhase";
import { ELDERLY_RESEARCH, RESEARCH_V2, researchTrackOf, type ResearchTrack } from "@/lib/researchTrack";
import { UAParser } from "ua-parser-js";
import { LEADERBOARD_PLAYER_KEY } from "./leaderboardPlayerService";
import { LEADERBOARD_PENDING_SCORE_KEY } from "./leaderboardScoreService";
import { RESEARCH_MODE_MAX_AGE_MS } from "@/lib/appMode";

const SESSION_KEY = "naplab_ml_session";
const PROGRESS_KEY = "naplab_ml_progress";
// Legacy key from the removed dev mode-toggle — cleared so stale values don't linger.
const LEGACY_APP_MODE_KEY = "naplab_ml_app_mode";
const COOKIE_MAX_AGE_DAYS = 365;

export type AppMode = "normal" | "research";

export type DeviceMetadata = NonNullable<ReturnType<typeof progressService.getDeviceMetadata>>;

export interface SessionLocation {
  province: string;
  district: string;
  subdistrict: string;
  source: string;
  coordinates?: { latitude: number; longitude: number };
  [key: string]: unknown;
}

/** Anonymous session persisted in localStorage + cookie (naplab_ml_session). */
export interface UserSession {
  sessionId: string;
  ageGroup: string | null;
  consentGiven: boolean;
  role?: string;
  isTestingGroup?: boolean;
  /**
   * Set only on sessions started from a link with its own track (elderly_research_v1, research_v2), so they never mix
   * with another track (US-CF-60, US-CF-69). Unset = normal mode or ?code=research.
   */
  researchTrack?: CodedTrack;
  /** App mode captured when the session starts. Older sessions may not have this field. */
  appMode?: AppMode;
  /** Research sessions may not be restored after this timestamp. */
  modeExpiresAt?: number;
  location: SessionLocation;
  deviceMetadata: DeviceMetadata | null;
  createdAt: string;
  [key: string]: unknown;
}

/** Learning progress persisted in localStorage + cookie (naplab_ml_progress). */
export interface UserProgress {
  currentStep: string;
  completedLessons: string[];
  stars: Record<string, number>;
  currentLessonId?: string;
  lastUpdated: string;
  learningMode?: "flow" | "manual";
  /** สาย Flow ที่กำลังเล่น (learningMode "flow") — ไม่มีค่า = สายเดิม "รู้ทันสื่อ รู้ทันเอไอ" (ดู src/lib/flow.ts) */
  flowTrack?: "media-ai" | "online-scam" | ResearchTrack;
  pretest_completed?: boolean;
  posttest_completed?: boolean;
  selfAssessment?: Partial<Record<"pre" | "post", Record<string, number>>>;
  [key: string]: unknown;
}

// Set per deployment from APP_MODE or the runtime access-code cookie (read server-side in
// the root layout and handed to AppLayout, which calls configureAppMode during render so it
// is ready before any page's effects run).
let configuredAppMode: AppMode = "normal";
let configuredCohortCode: string | null = null;
let sessionTrackChecked = false;
let localModeResetApplied = false;
/** This page is being replaced by the one the expired session belongs on. */
let leavingExpiredPage = false;

/** Tracks recorded on the session: every research link except the original ?code=research. */
type CodedTrack = typeof ELDERLY_RESEARCH | typeof RESEARCH_V2;
const isCodedTrack = (track: unknown): track is CodedTrack => track === ELDERLY_RESEARCH || track === RESEARCH_V2;

/** This page's coded track, or null (normal mode or ?code=research). */
const pageCodedTrack = (): CodedTrack | null => {
  const track = researchTrackOf(configuredAppMode, configuredCohortCode);
  return isCodedTrack(track) ? track : null;
};

/** A stored value from localStorage, or its cookie copy. */
function readStored(key: string) {
  try {
    const stored = localStorage.getItem(key);
    if (stored) return JSON.parse(stored);
  } catch {}
  return getCookie(key);
}

/** The stored session, without creating one. */
const readStoredSession = (): UserSession | null => readStored(SESSION_KEY);

const isExpiredResearch = (session: UserSession | null): session is UserSession =>
  session?.appMode === "research" && typeof session.modeExpiresAt === "number" && session.modeExpiresAt <= Date.now();

const draftKeyOf = (phase: SelfAssessmentPhase) => `${SELF_ASSESSMENT_DRAFT_KEY}_${phase}`;

const assessmentOf = (session: UserSession) => (phase: SelfAssessmentPhase) =>
  assessmentStateOf(phase, session.sessionId, readStored(draftKeyOf(phase)), readStored(PROGRESS_KEY));

// Helper to set cookie (also used by selfAssessmentService)
export function setCookie(name: string, value: unknown, days: number) {
  const date = new Date();
  date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
  const expires = "; expires=" + date.toUTCString();
  // SameSite=Lax
  document.cookie = `${name}=${encodeURIComponent(JSON.stringify(value))}${expires}; path=/; SameSite=Lax`;
}

// Helper to get cookie
export function getCookie(name: string) {
  const nameEQ = name + "=";
  if (typeof document === "undefined") return null;
  const ca = document.cookie.split(";");
  for (let i = 0; i < ca.length; i++) {
    let c = ca[i];
    while (c.charAt(0) === " ") c = c.substring(1, c.length);
    if (c.indexOf(nameEQ) === 0) {
      try {
        return JSON.parse(decodeURIComponent(c.substring(nameEQ.length, c.length)));
      } catch (e) {
        return null;
      }
    }
  }
  return null;
}

// Helper to generate a valid RFC4122 v4 UUID
export function generateUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const progressService = {
  /**
   * Helper to parse and retrieve device metadata using UAParser.js
   */
  getDeviceMetadata() {
    if (typeof window === "undefined") return null;
    try {
      const parser = new UAParser();
      const device = parser.getDevice();
      const os = parser.getOS();
      const browser = parser.getBrowser();
      const textZoom = getMeasuredTextZoom();
      return {
        device_vendor: device.vendor || "Unknown",
        device_model: device.model || "Unknown",
        device_type: device.type || "mobile",
        os_name: os.name || "Unknown",
        os_version: os.version || "Unknown",
        browser_name: browser.name || "Unknown",
        browser_version: browser.version || "Unknown",
        screen_resolution: `${window.screen.width}x${window.screen.height}`,
        // elderly_research_v1 only (US-CF-53): the phone's font-size multiplier, 1 = none
        ...(textZoom === null ? {} : { text_zoom: textZoom }),
      };
    } catch (e) {
      console.error("Failed to parse user agent:", e);
      return null;
    }
  },

  /**
   * Initializes or retrieves the session data (anonymous user session).
   */
  getOrCreateSession() {
    if (typeof window === "undefined") return null;

    // 1. Try to load from LocalStorage
    let session: UserSession | null = null;
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      if (stored) session = JSON.parse(stored);
    } catch (e) {
      console.error("Error reading localStorage session", e);
    }

    // 2. Try to load from Cookie
    const cookieSession = getCookie(SESSION_KEY);

    // 3. Reconcile
    if (session && !cookieSession) {
      // Sync LocalStorage to Cookie
      setCookie(SESSION_KEY, session, COOKIE_MAX_AGE_DAYS);
    } else if (!session && cookieSession) {
      // Sync Cookie to LocalStorage
      session = cookieSession;
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } catch (e) {}
    }

    // 4. Create new if not exists anywhere
    if (!session) {
      session = {
        sessionId: generateUUID(),
        ageGroup: null,
        consentGiven: false,
        location: {
          province: "",
          district: "",
          subdistrict: "",
          source: "none",
        },
        deviceMetadata: this.getDeviceMetadata(),
        createdAt: new Date().toISOString(),
        appMode: configuredAppMode,
        ...(configuredAppMode === "research" ? { modeExpiresAt: Date.now() + RESEARCH_MODE_MAX_AGE_MS } : {}),
        ...(pageCodedTrack() ? { researchTrack: pageCodedTrack() ?? undefined } : {}),
      };
      this.saveSession(session);
    } else {
      let changed = false;
      if (!session.deviceMetadata) {
        session.deviceMetadata = this.getDeviceMetadata();
        changed = true;
      }
      if (!session.appMode || (configuredAppMode === "research" && session.appMode === "normal")) {
        session.appMode = configuredAppMode;
        changed = true;
      }
      if (configuredAppMode === "research" && session.modeExpiresAt === undefined) {
        session.modeExpiresAt = Date.now() + RESEARCH_MODE_MAX_AGE_MS;
        changed = true;
      }
      if (!changed) return session;
      this.saveSession(session);
    }

    return session;
  },

  /**
   * Saves session details.
   */
  async saveSession(session: UserSession) {
    if (typeof window === "undefined") return;

    // Save to LocalStorage
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      console.error("Failed to write session to localStorage", e);
    }
    // Save to Cookie
    setCookie(SESSION_KEY, session, COOKIE_MAX_AGE_DAYS);

    // Sync session to backend if consent is given and age group is selected
    if (session.consentGiven && session.ageGroup) {
      try {
        await apiClient.saveSession(session, {
          appMode: configuredAppMode,
          cohortCode: configuredCohortCode,
        });
        console.log("[ProgressService] Session synced to backend successfully.");
      } catch (err) {
        console.error("[ProgressService] Network error syncing session:", err);
      }
    }
  },

  /**
   * Initializes or retrieves progress information.
   */
  getProgress() {
    if (typeof window === "undefined") {
      return {
        currentStep: "landing",
        completedLessons: [],
        stars: {},
        currentLessonId: "topic-1",
        lastUpdated: new Date().toISOString(),
      };
    }

    let progress: UserProgress | null = null;
    try {
      const stored = localStorage.getItem(PROGRESS_KEY);
      if (stored) progress = JSON.parse(stored);
    } catch (e) {}

    const cookieProgress = getCookie(PROGRESS_KEY);

    if (progress && !cookieProgress) {
      setCookie(PROGRESS_KEY, progress, COOKIE_MAX_AGE_DAYS);
    } else if (!progress && cookieProgress) {
      progress = cookieProgress;
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
      } catch (e) {}
    }

    if (!progress) {
      progress = {
        currentStep: "landing", // 'landing' | 'consent' | 'video' | 'game' | 'reward'
        completedLessons: [], // list of lesson IDs completed
        stars: {}, // { lessonId: numberOfStars }
        currentLessonId: "topic-1", // active lesson
        lastUpdated: new Date().toISOString(),
      };
      this.saveProgress(progress);
    }

    return progress;
  },

  /**
   * Saves progress details.
   */
  saveProgress(progress: UserProgress) {
    if (typeof window === "undefined") return;
    progress.lastUpdated = new Date().toISOString();
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch (e) {}
    setCookie(PROGRESS_KEY, progress, COOKIE_MAX_AGE_DAYS);
  },

  /**
   * Sets the app mode and optional cohort code for this request (read server-side). Called by AppLayout only.
   */
  configureAppMode(mode: AppMode, cohortCode?: string | null, resetLocalSession = false) {
    configuredAppMode = mode;
    if (cohortCode !== undefined) {
      configuredCohortCode = cohortCode;
    }
    if (resetLocalSession) {
      if (!localModeResetApplied) {
        this.resetAll();
        localModeResetApplied = true;
      }
      sessionTrackChecked = true;
      return;
    }
    localModeResetApplied = false;
    this.keepSessionOnItsTrack();
  },

  /**
   * Once per page load: a session belongs to the track it started on (US-CF-60). Opening the other research link
   * starts a new session with no progress, so one session never holds data from both. Answers still queued by
   * selfAssessmentService keep their own session id and are not touched.
   */
  keepSessionOnItsTrack() {
    if (typeof window === "undefined" || sessionTrackChecked) return;
    sessionTrackChecked = true;
    if (this.isSessionOnTrack()) return;

    // A coded-track session (elderly_research_v1, research_v2) the server couldn't see: the cookies were cleared (LINE
    // does this) but localStorage was not. Nobody chose another mode, so put the session cookie back and load the page
    // again on its own track.
    const stored = readStoredSession();
    const restoreTrack =
      stored?.appMode === "research" &&
      isCodedTrack(stored.researchTrack) &&
      typeof stored.modeExpiresAt === "number" &&
      stored.modeExpiresAt > Date.now()
        ? stored.researchTrack
        : null;
    if (
      restoreTrack &&
      pageCodedTrack() !== restoreTrack &&
      !document.cookie.includes(`${LEGACY_APP_MODE_KEY}=`) &&
      !getCookie(SESSION_KEY)
    ) {
      setCookie(SESSION_KEY, stored, COOKIE_MAX_AGE_DAYS);
      if (getCookie(SESSION_KEY)) {
        configuredAppMode = "research";
        configuredCohortCode = restoreTrack;
        window.location.reload();
        return;
      }
    }
    if (isExpiredResearch(stored) && isLearnerPath(window.location.pathname) && this.leaveExpiredPage(stored)) return;
    this.resetAll();
  },

  /**
   * The session's 8 hours are over but the server couldn't see it, because the cookies were cleared (LINE) and
   * localStorage was not: puts the cookies back and opens the unfinished self-assessment, or the "time is up" page
   * (US-CF-72). False when cookies can't be written.
   */
  leaveExpiredPage(session: UserSession): boolean {
    setCookie(SESSION_KEY, session, COOKIE_MAX_AGE_DAYS);
    if (!getCookie(SESSION_KEY)) return false;
    const unfinished = (["post", "pre"] as const).find((phase) => assessmentOf(session)(phase).hasDraft);
    if (unfinished) setCookie(draftKeyOf(unfinished), readStored(draftKeyOf(unfinished)), COOKIE_MAX_AGE_DAYS);
    leavingExpiredPage = true;
    window.location.replace(unfinished ? `/self-assessment/${unfinished}/questions` : RESEARCH_EXPIRED_PATH);
    return true;
  },

  /** The stored research session is past its 8 hours and this page is not one it may still show (researchExpiry.ts). */
  isPageExpired(): boolean {
    if (typeof window === "undefined" || leavingExpiredPage) return false;
    const session = readStoredSession();
    return isExpiredResearch(session) && !isOpenAfterExpiry(window.location.pathname, assessmentOf(session));
  },

  /** False when the stored session was started on another track than this page (e.g. the other link opened in a second tab). */
  isSessionOnTrack(): boolean {
    const session = readStoredSession();
    if (!session) return true;
    if (session.appMode) {
      if (session.appMode === "normal" && this.getResearchTrack() === "research") return true;
      if (session.appMode !== configuredAppMode) return false;
      if (session.appMode === "research") {
        if (typeof session.modeExpiresAt !== "number" || this.isPageExpired()) return false;
        return (session.researchTrack ?? "research") === (this.getResearchTrack() ?? "research");
      }
      return true;
    }
    return (isCodedTrack(session.researchTrack) ? session.researchTrack : null) === pageCodedTrack();
  },

  /**
   * The app mode of this session ("normal" | "research").
   */
  getAppMode(): AppMode {
    return configuredAppMode;
  },

  /** Which research link's version of the app this is; null in normal mode (src/lib/researchTrack.ts). */
  getResearchTrack(): ResearchTrack | null {
    return researchTrackOf(configuredAppMode, configuredCohortCode);
  },

  /**
   * Removes the legacy localStorage mode key; the `naplab_ml_app_mode` cookie is now actively
   * managed by proxy.ts (`APP_MODE_COOKIE`) and must not be deleted here.
   */
  clearLegacyAppMode() {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem(LEGACY_APP_MODE_KEY);
    } catch (e) {}
  },

  /**
   * Resets all progress (useful for testing or starting over).
   */
  resetAll() {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(PROGRESS_KEY);
      localStorage.removeItem(LEADERBOARD_PLAYER_KEY);
      sessionStorage.removeItem(LEADERBOARD_PENDING_SCORE_KEY);
    } catch (e) {}
    document.cookie = `${SESSION_KEY}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    document.cookie = `${PROGRESS_KEY}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
  },
};
