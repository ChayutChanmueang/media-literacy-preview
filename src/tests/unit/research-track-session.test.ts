import { beforeEach, describe, expect, it, vi } from "vitest";
import { ELDERLY_RESEARCH, researchTrackOf } from "@/lib/researchTrack";

vi.mock("@/services/apiClient", () => ({ apiClient: { saveSession: vi.fn().mockResolvedValue({}) } }));

/** progressService as after a full page load, with the mode the server resolved. */
async function load(appMode: "normal" | "research", cohortCode: string | null) {
  vi.resetModules();
  const { progressService } = await import("@/services/progressService");
  progressService.configureAppMode(appMode, cohortCode);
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
  });

  it.each(["research", ELDERLY_RESEARCH])("opening %s again keeps the session and progress", async (code) => {
    const id = await play(code);
    const again = await load("research", code);
    expect(again.getOrCreateSession()!.sessionId).toBe(id);
    expect(again.getProgress().stars).toEqual({ g16: 3 });
  });

  it.each([
    ["research", ELDERLY_RESEARCH],
    [ELDERLY_RESEARCH, "research"],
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

  it("puts an elderly session back when only its cookies were cleared", async () => {
    const id = await play(ELDERLY_RESEARCH);
    clearCookies();
    const service = await load("normal", null); // what the server sees without cookies
    expect(service.getResearchTrack()).toBe(ELDERLY_RESEARCH);
    expect(service.getOrCreateSession()!.sessionId).toBe(id);
    expect(service.getProgress().stars).toEqual({ g16: 3 });
    expect(document.cookie).toContain("naplab_ml_session=");
  });

  it("notices when another tab switched to the other link", async () => {
    await play(ELDERLY_RESEARCH);
    const thisTab = await load("research", ELDERLY_RESEARCH);
    expect(thisTab.isSessionOnTrack()).toBe(true);
    await play("research");
    expect(thisTab.isSessionOnTrack()).toBe(false);
  });
});
