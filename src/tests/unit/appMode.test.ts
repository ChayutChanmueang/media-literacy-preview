// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSupabaseAuthConfig } from "@/lib/adminAuth";
import {
  APP_MODE_COOKIE,
  COHORT_CODE_COOKIE,
  DEV_APP_MODE_COOKIE,
  EXPIRED_PAGE_OPEN_COOKIE,
  getServerAppMode,
  getSessionModeFromCookies,
  isResearchModeExpired,
  matchModeCode,
  matchResearchCode,
  MODE_RESET_COOKIE,
  STAFF_MODE_COOKIE,
  verifyStaffPin,
} from "@/lib/appMode";
import { ELDERLY_RESEARCH, RESEARCH_V2 } from "@/lib/researchTrack";
import { proxy } from "@/proxy";

describe("appMode helpers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("getServerAppMode", () => {
    it("defaults to normal when env and cookies are unset", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV_HUB", "false");
      vi.stubEnv("APP_MODE", "");
      expect(getServerAppMode()).toBe("normal");
    });

    it("falls back to APP_MODE env when cookies are absent or invalid", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_MODE", "research");
      expect(getServerAppMode(undefined, "bogus")).toBe("research");

      vi.stubEnv("APP_MODE", "normal");
      expect(getServerAppMode(undefined, undefined)).toBe("normal");
    });

    it("honours modeCookie in production while ignoring devOverride", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV_HUB", "false");
      vi.stubEnv("APP_MODE", "normal");

      expect(getServerAppMode("research", undefined)).toBe("normal");
      expect(getServerAppMode("normal", "research")).toBe("research");
      expect(getServerAppMode(undefined, "normal")).toBe("normal");
    });

    it("lets devOverride take precedence when dev mode switch is enabled", () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("APP_MODE", "normal");

      expect(getServerAppMode("research", "normal")).toBe("research");
      expect(getServerAppMode("normal", "research")).toBe("normal");
      expect(getServerAppMode(undefined, "research")).toBe("research");
    });
  });

  describe("matchResearchCode", () => {
    it("knows both links, case-insensitively and trimmed, and returns one spelling", () => {
      vi.stubEnv("RESEARCH_ACCESS_CODE", "");
      expect(matchResearchCode("  ReSeArCh  ")).toBe("research");
      expect(matchResearchCode(" Elderly_Research_V1 ")).toBe("elderly_research_v1");
      for (const code of ["other", "elderly_research_v2", "", null, undefined]) expect(matchResearchCode(code)).toBeNull();
    });

    describe("matchModeCode", () => {
      it("parses research and normal entry links into one typed command", () => {
        vi.stubEnv("RESEARCH_ACCESS_CODE", "");
        expect(matchModeCode("normal")).toEqual({ appMode: "normal" });
        expect(matchModeCode(" Public ")).toEqual({ appMode: "normal" });
        expect(matchModeCode("research")).toEqual({ appMode: "research", cohortCode: "research" });
        expect(matchModeCode("elderly_research_v1")).toEqual({
          appMode: "research",
          cohortCode: ELDERLY_RESEARCH,
        });
        expect(matchModeCode("unknown")).toBeNull();
      });
    });

    it("follows a custom RESEARCH_ACCESS_CODE without changing the elderly link", () => {
      vi.stubEnv("RESEARCH_ACCESS_CODE", "  CAMT-2026 ");
      expect(matchResearchCode("camt-2026")).toBe("CAMT-2026");
      expect(matchResearchCode("research")).toBeNull();
      expect(matchResearchCode("elderly_research_v1")).toBe("elderly_research_v1");
    });
  });

  describe("verifyStaffPin", () => {
    it("returns false when STAFF_MODE_PIN is unset or empty", () => {
      vi.stubEnv("STAFF_MODE_PIN", "");
      expect(verifyStaffPin("")).toBe(false);
      expect(verifyStaffPin("1234")).toBe(false);
    });

    it("verifies trimmed PIN against STAFF_MODE_PIN", () => {
      vi.stubEnv("STAFF_MODE_PIN", " 2569 ");
      expect(verifyStaffPin("2569")).toBe(true);
      expect(verifyStaffPin(" 2569 ")).toBe(true);
      expect(verifyStaffPin("0000")).toBe(false);
    });
  });

  describe("getSessionModeFromCookies", () => {
    it("extracts effective appMode and trimmed cohortCode", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_MODE", "normal");
      const jar = new Map<string, { value: string }>([
        [DEV_APP_MODE_COOKIE, { value: "normal" }],
        [APP_MODE_COOKIE, { value: "research" }],
        [COHORT_CODE_COOKIE, { value: " camt-dec " }],
      ]);
      expect(getSessionModeFromCookies(jar)).toEqual({
        appMode: "research",
        cohortCode: "camt-dec",
        researchTrack: "research",
      });
    });

    const session = (extra: object) => encodeURIComponent(JSON.stringify({ sessionId: "s", consentGiven: true, ageGroup: "60-69", ...extra }));
    const resolveCookies = (cookies: Record<string, string>) => ({
      get: (name: string) => (name in cookies ? { value: cookies[name] } : undefined),
    });
    const resolve = (cookies: Record<string, string>) =>
      getSessionModeFromCookies(resolveCookies(cookies));

    it.each(["normal", "research"])("keeps an unexpired elderly session on its track once mode cookies are gone (APP_MODE=%s)", (env) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_MODE", env);
      const elderly = { appMode: "research", cohortCode: ELDERLY_RESEARCH, researchTrack: ELDERLY_RESEARCH };
      const active = {
        appMode: "research",
        researchTrack: ELDERLY_RESEARCH,
        modeExpiresAt: Date.now() + 60_000,
      };
      expect(resolve({ naplab_ml_session: session(active) })).toEqual(elderly);
      expect(resolve({ naplab_ml_session: decodeURIComponent(session(active)) })).toEqual(elderly);
      // any other session falls back to the deployment's mode, as before
      expect(resolve({ naplab_ml_session: session({}) }).appMode).toBe(env);
      expect(resolve({ naplab_ml_session: "not json" }).appMode).toBe(env);
    });

    it("keeps an unexpired research_v2 session on its track once mode cookies are gone (US-CF-69)", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_MODE", "normal");
      const naplab_ml_session = session({ appMode: "research", researchTrack: RESEARCH_V2, modeExpiresAt: Date.now() + 60_000 });
      expect(resolve({ naplab_ml_session })).toEqual({ appMode: "research", cohortCode: RESEARCH_V2, researchTrack: RESEARCH_V2 });
      const expired = session({ appMode: "research", researchTrack: RESEARCH_V2, modeExpiresAt: Date.now() - 1 });
      expect(resolve({ naplab_ml_session: expired }).appMode).toBe("normal");
    });

    it("a link or a staff switch wins over the session's track", () => {
      vi.stubEnv("NODE_ENV", "production");
      const naplab_ml_session = session({ researchTrack: ELDERLY_RESEARCH });
      expect(resolve({ naplab_ml_session, [APP_MODE_COOKIE]: "research", [COHORT_CODE_COOKIE]: "research" }).researchTrack).toBe("research");
      expect(resolve({ naplab_ml_session, [APP_MODE_COOKIE]: "normal" }).researchTrack).toBeNull();
    });

    it("does not restore an expired research session after mode cookies disappear", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_MODE", "normal");
      const expired = session({
        appMode: "research",
        researchTrack: ELDERLY_RESEARCH,
        modeExpiresAt: Date.now() - 1,
      });
      expect(isResearchModeExpired(resolveCookies({ naplab_ml_session: expired }))).toBe(true);
      expect(resolve({ naplab_ml_session: expired })).toEqual({
        appMode: "normal",
        cohortCode: null,
        researchTrack: null,
      });
    });
  });
});

describe("proxy mode and staff cookies", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sets APP_MODE_COOKIE and COHORT_CODE_COOKIE on request and response for /?code=research", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_MODE", "normal");
    vi.stubEnv("RESEARCH_ACCESS_CODE", "");

    const request = new NextRequest("http://localhost/?code=%20Research%20");
    const response = await proxy(request);

    expect(request.cookies.get(APP_MODE_COOKIE)?.value).toBe("research");
    expect(request.cookies.get(COHORT_CODE_COOKIE)?.value).toBe("research");

    expect(response.cookies.get(APP_MODE_COOKIE)).toMatchObject({
      name: APP_MODE_COOKIE,
      value: "research",
      path: "/",
      sameSite: "lax",
      maxAge: 28800,
    });
    expect(response.cookies.get(COHORT_CODE_COOKIE)).toMatchObject({
      name: COHORT_CODE_COOKIE,
      value: "research",
      path: "/",
      sameSite: "lax",
      maxAge: 28800,
    });
    expect(response.headers.get("x-middleware-request-cookie")).toContain(`${APP_MODE_COOKIE}=research`);
  });

  it("sets the research_v2 track for /?code=research_v2 in any letter case (US-CF-69)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(matchResearchCode(" Research_V2 ")).toBe(RESEARCH_V2);
    const request = new NextRequest("http://localhost/?code=Research_V2");
    const response = await proxy(request);
    expect(response.cookies.get(APP_MODE_COOKIE)?.value).toBe("research");
    expect(response.cookies.get(COHORT_CODE_COOKIE)?.value).toBe(RESEARCH_V2);
    expect(getSessionModeFromCookies(request.cookies).researchTrack).toBe(RESEARCH_V2);
  });

  it("a ?code= link wins over the dev switch's leftover override (US-CF-70)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const request = new NextRequest(`http://localhost/?code=${ELDERLY_RESEARCH}`, {
      headers: { cookie: `${APP_MODE_COOKIE}=normal; ${DEV_APP_MODE_COOKIE}=normal` },
    });
    const response = await proxy(request);
    expect(response.cookies.get(DEV_APP_MODE_COOKIE)).toMatchObject({ value: "", maxAge: 0 });
    expect(getSessionModeFromCookies(request.cookies).researchTrack).toBe(ELDERLY_RESEARCH);
  });

  it("sets the elderly track for /?code=elderly_research_v1 in any letter case", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new NextRequest("http://localhost/?code=Elderly_Research_V1");
    const response = await proxy(request);
    expect(response.cookies.get(APP_MODE_COOKIE)?.value).toBe("research");
    expect(response.cookies.get(COHORT_CODE_COOKIE)?.value).toBe(ELDERLY_RESEARCH);
    expect(getSessionModeFromCookies(request.cookies).researchTrack).toBe(ELDERLY_RESEARCH);
  });

  it.each(["normal", "public"])("switches /?code=%s to normal mode and requests a clean local session", async (code) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_MODE", "normal");
    const request = new NextRequest(`http://localhost/?code=${code}`, {
      headers: {
        cookie: `${APP_MODE_COOKIE}=research; ${COHORT_CODE_COOKIE}=${ELDERLY_RESEARCH}`,
      },
    });
    const response = await proxy(request);

    expect(request.cookies.get(APP_MODE_COOKIE)?.value).toBe("normal");
    expect(request.cookies.get(COHORT_CODE_COOKIE)).toBeUndefined();
    expect(response.cookies.get(APP_MODE_COOKIE)).toMatchObject({
      value: "normal",
      maxAge: 28800,
    });
    expect(response.cookies.get(COHORT_CODE_COOKIE)?.maxAge).toBe(0);
    expect(response.cookies.get(MODE_RESET_COOKIE)?.value).toBe("1");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/");
  });

  it("starts a fresh research session when a research link replaces an expired one", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const expired = encodeURIComponent(JSON.stringify({
      sessionId: "old",
      appMode: "research",
      researchTrack: ELDERLY_RESEARCH,
      modeExpiresAt: Date.now() - 1,
    }));
    const request = new NextRequest(`http://localhost/?code=${ELDERLY_RESEARCH}`, {
      headers: { cookie: `naplab_ml_session=${expired}` },
    });
    const response = await proxy(request);

    expect(getSessionModeFromCookies(request.cookies).researchTrack).toBe(ELDERLY_RESEARCH);
    expect(request.cookies.get("naplab_ml_session")).toBeUndefined();
    expect(response.cookies.get(MODE_RESET_COOKIE)?.value).toBe("1");
  });

  it("ignores mismatched code or non-root paths for ?code=", async () => {
    vi.stubEnv("RESEARCH_ACCESS_CODE", "camt");

    const wrongCodeReq = new NextRequest("http://localhost/?code=research");
    const wrongCodeRes = await proxy(wrongCodeReq);
    expect(wrongCodeRes.cookies.get(APP_MODE_COOKIE)).toBeUndefined();
    expect(wrongCodeRes.cookies.get(COHORT_CODE_COOKIE)).toBeUndefined();

    const nonRootReq = new NextRequest("http://localhost/consent?code=camt");
    const nonRootRes = await proxy(nonRootReq);
    expect(nonRootRes.cookies.get(APP_MODE_COOKIE)).toBeUndefined();
    expect(nonRootRes.cookies.get(COHORT_CODE_COOKIE)).toBeUndefined();
  });

  it("sets httpOnly STAFF_MODE_COOKIE when ?staff=1 on public and learner routes", async () => {
    const landingReq = new NextRequest("http://localhost/?staff=1");
    const landingRes = await proxy(landingReq);
    expect(landingReq.cookies.get(STAFF_MODE_COOKIE)?.value).toBe("1");
    expect(landingRes.cookies.get(STAFF_MODE_COOKIE)).toMatchObject({
      name: STAFF_MODE_COOKIE,
      value: "1",
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      maxAge: 86400,
    });

    // Also preserved when redirecting an un-onboarded learner from /lessons?staff=1 -> /consent
    const learnerReq = new NextRequest("http://localhost/lessons?staff=1");
    const learnerRes = await proxy(learnerReq);
    expect(learnerRes.status).toBe(307);
    expect(learnerRes.cookies.get(STAFF_MODE_COOKIE)?.value).toBe("1");
  });

  it("applies research-mode routing when APP_MODE_COOKIE is set to research", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_MODE", "normal");

    const session = encodeURIComponent(JSON.stringify({ consentGiven: true, ageGroup: "60-69" }));
    const req = new NextRequest("http://localhost/pretest", {
      headers: {
        cookie: `${APP_MODE_COOKIE}=research; naplab_ml_session=${session}`,
      },
    });
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/self-assessment/pre");
  });
});

describe("proxy after the research session's 8 hours (US-CF-72)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const json = (value: unknown) => encodeURIComponent(JSON.stringify(value));
  const open = (path: string, { track, draft, done, cookies = {}, modeExpiresAt = Date.now() - 1000 }: {
    track?: string;
    draft?: { phase: "pre" | "post"; sessionId?: string };
    done?: "pre" | "post";
    cookies?: Record<string, string>;
    modeExpiresAt?: number;
  } = {}) => {
    const request = new NextRequest(`https://example.com${path}`);
    const session = { sessionId: "s1", appMode: "research", modeExpiresAt, consentGiven: true, ageGroup: "61-69" };
    request.cookies.set("naplab_ml_session", json({ ...session, researchTrack: track }));
    if (draft) {
      request.cookies.set(
        `naplab_ml_sa_draft_${draft.phase}`,
        json({ session_id: draft.sessionId ?? "s1", answers: { "sa2-01": 3 } }),
      );
    }
    if (done) request.cookies.set("naplab_ml_progress", json({ selfAssessment: { [done]: { q1: 3 } } }));
    for (const [name, value] of Object.entries(cookies)) request.cookies.set(name, value);
    return proxy(request).then((response) => ({
      location: response.headers.get("location")?.replace("https://example.com", "") ?? null,
      mode: getSessionModeFromCookies(request.cookies),
      response,
    }));
  };

  it.each([
    [undefined, "research"],
    [ELDERLY_RESEARCH, ELDERLY_RESEARCH],
    [RESEARCH_V2, RESEARCH_V2],
  ])("keeps the unfinished self-assessment on its link (%s)", async (track, cohortCode) => {
    for (const phase of ["pre", "post"] as const) {
      const { location, mode, response } = await open(`/self-assessment/${phase}/questions`, { track, draft: { phase } });
      expect(location).toBeNull();
      expect(mode).toMatchObject({ appMode: "research", cohortCode });
      expect(response.cookies.getAll()).toEqual([]); // nothing changes on the device
    }
  });

  it("does not take a cohort cookie left by another link", async () => {
    const { mode } = await open("/self-assessment/pre/questions", {
      track: ELDERLY_RESEARCH,
      draft: { phase: "pre" },
      cookies: { [COHORT_CODE_COOKIE]: RESEARCH_V2 },
    });
    expect(mode.cohortCode).toBe(ELDERLY_RESEARCH);
  });

  it("keeps the pages after a submission", async () => {
    expect((await open("/self-assessment/pre/complete", { done: "pre" })).location).toBeNull();
    expect((await open("/self-assessment/post/complete", { done: "post" })).location).toBeNull();
    expect((await open("/lessons/complete", { done: "post" })).location).toBeNull();
  });

  it("sends every other learner page to the time-is-up page without resetting the session", async () => {
    const cases: [string, Parameters<typeof open>[1]?][] = [
      ["/lessons"],
      ["/lessons/g16/game"],
      ["/consent"],
      ["/lessons/complete", { done: "pre" }],
      ["/self-assessment/pre/questions"],
      ["/self-assessment/post/questions", { draft: { phase: "pre" } }],
      ["/self-assessment/pre/questions", { draft: { phase: "pre", sessionId: "someone-else" } }],
      // A request can't open a page by sending the proxy's own marker
      ["/lessons", { cookies: { [EXPIRED_PAGE_OPEN_COOKIE]: "1" } }],
    ];
    for (const [path, options] of cases) {
      const { location, response } = await open(path, options);
      expect(location, path).toBe("/session-expired");
      expect(response.cookies.getAll()).toEqual([]);
    }
    expect((await open("/session-expired")).location).toBeNull();
  });

  it("the home page still leaves research mode", async () => {
    const { location, mode, response } = await open("/", { draft: { phase: "pre" } });
    expect(location).toBeNull();
    expect(mode.appMode).toBe("normal");
    expect(response.cookies.get(MODE_RESET_COOKIE)?.value).toBe("1");
  });

  it("the time-is-up page is only for an expired session", async () => {
    expect((await open("/session-expired", { modeExpiresAt: Date.now() + 60_000 })).location).toBe("/");
    const visitor = await proxy(new NextRequest("https://example.com/session-expired"));
    expect(visitor.headers.get("location")).toBe("https://example.com/");
  });

  it("normal mode never opens the self-assessment", async () => {
    vi.stubEnv("APP_MODE", "normal");
    const request = new NextRequest("https://example.com/self-assessment/pre/questions");
    request.cookies.set("naplab_ml_session", json({ appMode: "normal", consentGiven: true, ageGroup: "61-69" }));
    expect((await proxy(request)).headers.get("location")).toBe("https://example.com/lessons");
  });
});

describe("POST /api/staff/unlock", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns 404 when STAFF_MODE_PIN is unconfigured", async () => {
    vi.stubEnv("STAFF_MODE_PIN", "");
    const { POST } = await import("@/app/api/staff/unlock/route");
    const res = await POST(
      new NextRequest("http://localhost/api/staff/unlock", {
        method: "POST",
        body: JSON.stringify({ pin: "1234" }),
      }),
    );
    expect(res.status).toBe(404);
  });

  it("returns 401 on invalid PIN and 200 with httpOnly cookie on valid PIN", async () => {
    vi.stubEnv("STAFF_MODE_PIN", "9876");
    const { POST } = await import("@/app/api/staff/unlock/route");

    const badRes = await POST(
      new NextRequest("http://localhost/api/staff/unlock", {
        method: "POST",
        body: JSON.stringify({ pin: "0000" }),
      }),
    );
    expect(badRes.status).toBe(401);
    expect(badRes.cookies.get(STAFF_MODE_COOKIE)).toBeUndefined();

    const okRes = await POST(
      new NextRequest("http://localhost/api/staff/unlock", {
        method: "POST",
        body: JSON.stringify({ pin: "9876" }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.cookies.get(STAFF_MODE_COOKIE)).toMatchObject({
      name: STAFF_MODE_COOKIE,
      value: "1",
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      maxAge: 86400,
    });
  });
});

describe("getSupabaseAuthConfig URL precedence", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("resolves SUPABASE_INTERNAL_URL -> SUPABASE_URL -> NEXT_PUBLIC_SUPABASE_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://public.example");
    expect(getSupabaseAuthConfig()).toEqual({ url: "https://public.example", key: "anon" });

    vi.stubEnv("SUPABASE_URL", "http://kong:8000");
    expect(getSupabaseAuthConfig()).toEqual({ url: "http://kong:8000", key: "anon" });

    vi.stubEnv("SUPABASE_INTERNAL_URL", "http://internal-kong:8000");
    expect(getSupabaseAuthConfig()).toEqual({ url: "http://internal-kong:8000", key: "anon" });
  });
});
