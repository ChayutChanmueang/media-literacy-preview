import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ELDERLY_RESEARCH, RESEARCH_V2, researchTrackOf } from "@/lib/researchTrack";

vi.mock("@/services/apiClient", () => ({ apiClient: { saveSession: vi.fn().mockResolvedValue({}) } }));

/** progressService as after a full page load, with the mode the server resolved. */
async function load(appMode: "normal" | "research", cohortCode: string | null) {
  vi.resetModules();
  const { progressService } = await import("@/services/progressService");
  progressService.configureAppMode(appMode, cohortCode);
  return progressService;
}

async function loadWithModeReset(appMode: "normal" | "research", cohortCode: string | null) {
  vi.resetModules();
  const { progressService } = await import("@/services/progressService");
  progressService.configureAppMode(appMode, cohortCode, true);
  return progressService;
}

const clearCookies = () => {
  for (const name of document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter(Boolean)) {
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
  }
};

/** Starts a session on a link and plays one game. */
async function play(cohortCode: string | null, appMode: "normal" | "research" = "research") {
  document.cookie = `naplab_ml_app_mode=${appMode}; path=/`;
  const service = await load(appMode, cohortCode);
  const id = service.getOrCreateSession()!.sessionId;
  service.saveProgress({ ...service.getProgress(), stars: { g16: 3 } });
  return id;
}

describe("a session stays on the research link it started on (US-CF-60)", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCookies();
  });

  it("reads the track from the mode and the cohort code", () => {
    expect(researchTrackOf("normal", ELDERLY_RESEARCH)).toBeNull();
    expect(researchTrackOf("research", null)).toBe("research");
    expect(researchTrackOf("research", "camt-dec")).toBe("research");
    expect(researchTrackOf("research", " Elderly_Research_v1 ")).toBe(ELDERLY_RESEARCH);
    expect(researchTrackOf("research", "RESEARCH_V2")).toBe(RESEARCH_V2);
    expect(researchTrackOf("normal", RESEARCH_V2)).toBeNull();
  });

  it.each(["research", ELDERLY_RESEARCH, RESEARCH_V2])("opening %s again keeps the session and progress", async (code) => {
    const id = await play(code);
    const again = await load("research", code);
    expect(again.getOrCreateSession()!.sessionId).toBe(id);
    expect(again.getProgress().stars).toEqual({ g16: 3 });
  });

  it.each([
    ["research", ELDERLY_RESEARCH],
    [ELDERLY_RESEARCH, "research"],
    ["research", RESEARCH_V2],
    [RESEARCH_V2, "research"],
    [ELDERLY_RESEARCH, RESEARCH_V2],
    [RESEARCH_V2, ELDERLY_RESEARCH],
  ])("from %s to %s starts a new session with no progress", async (from, to) => {
    const id = await play(from);
    const other = await load("research", to);
    expect(other.getOrCreateSession()!.sessionId).not.toBe(id);
    expect(other.getProgress().stars).toEqual({});
    expect(other.isSessionOnTrack()).toBe(true);
  });

  it("a normal-mode session does not carry its stars into the elderly link, but still does into ?code=research as before", async () => {
    const id = await play(null, "normal");
    expect((await load("research", "research")).getOrCreateSession()!.sessionId).toBe(id);
    expect((await load("research", ELDERLY_RESEARCH)).getOrCreateSession()!.sessionId).not.toBe(id);
  });

  it.each([ELDERLY_RESEARCH, RESEARCH_V2])("puts a %s session back when only its cookies were cleared", async (code) => {
    const id = await play(code);
    clearCookies();
    const service = await load("normal", null); // what the server sees without cookies
    expect(service.getResearchTrack()).toBe(code);
    expect(service.getOrCreateSession()!.sessionId).toBe(id);
    expect(service.getProgress().stars).toEqual({ g16: 3 });
    expect(document.cookie).toContain("naplab_ml_session=");
  });

  it("starts a research session with an eight-hour mode expiry", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T09:00:00+07:00"));
    const service = await load("research", ELDERLY_RESEARCH);
    const session = service.getOrCreateSession()!;
    expect(session.appMode).toBe("research");
    expect(session.modeExpiresAt).toBe(new Date("2026-12-21T17:00:00+07:00").getTime());
    vi.useRealTimers();
  });

  it("an explicit mode reset starts a fresh normal session", async () => {
    const oldId = await play(ELDERLY_RESEARCH);
    const service = await loadWithModeReset("normal", null);
    const session = service.getOrCreateSession()!;
    expect(session.sessionId).not.toBe(oldId);
    expect(session.appMode).toBe("normal");
    expect(session.modeExpiresAt).toBeUndefined();
    expect(service.getProgress().stars).toEqual({});
    service.configureAppMode("normal", null, true);
    expect(service.getOrCreateSession()!.sessionId).toBe(session.sessionId);
  });

  it("notices when another tab switched to the other link", async () => {
    await play(ELDERLY_RESEARCH);
    const thisTab = await load("research", ELDERLY_RESEARCH);
    expect(thisTab.isSessionOnTrack()).toBe(true);
    await play("research");
    expect(thisTab.isSessionOnTrack()).toBe(false);
  });
});

describe("the page after the 8 hours (US-CF-72)", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCookies();
    window.history.replaceState(null, "", "/");
  });
  afterEach(() => window.history.replaceState(null, "", "/"));

  /** Lets the stored session expire, optionally with unsent pre-test answers. */
  function expire(withDraft: boolean) {
    const session = { ...JSON.parse(localStorage.getItem("naplab_ml_session")!), modeExpiresAt: Date.now() - 1000 };
    localStorage.setItem("naplab_ml_session", JSON.stringify(session));
    document.cookie = `naplab_ml_session=${encodeURIComponent(JSON.stringify(session))}; path=/`;
    if (withDraft) {
      const draft = { session_id: session.sessionId, answers: { "sa4-01": 5 } };
      localStorage.setItem("naplab_ml_sa_draft_pre", JSON.stringify(draft));
    }
  }

  it("the unfinished questions keep their session", async () => {
    const id = await play(ELDERLY_RESEARCH);
    expire(true);
    window.history.replaceState(null, "", "/self-assessment/pre/questions");
    const service = await load("research", ELDERLY_RESEARCH);
    expect(service.isPageExpired()).toBe(false);
    expect(service.isSessionOnTrack()).toBe(true);
    expect(service.getOrCreateSession()!.sessionId).toBe(id);
  });

  it("the time-is-up page is stable and any other page is expired", async () => {
    const id = await play(ELDERLY_RESEARCH);
    expire(false);
    window.history.replaceState(null, "", "/session-expired");
    const service = await load("research", ELDERLY_RESEARCH);
    expect(service.isSessionOnTrack()).toBe(true);
    expect(service.getOrCreateSession()!.sessionId).toBe(id);
    window.history.replaceState(null, "", "/lessons");
    expect(service.isPageExpired()).toBe(true);
    expect(service.isSessionOnTrack()).toBe(false);
  });

  it("the home page starts a new session", async () => {
    const id = await play(ELDERLY_RESEARCH);
    expire(true);
    const service = await load("normal", null);
    expect(service.getOrCreateSession()!.sessionId).not.toBe(id);
  });
});
