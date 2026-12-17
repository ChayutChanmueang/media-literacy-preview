// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSupabaseAuthConfig } from "@/lib/adminAuth";
import {
  APP_MODE_COOKIE,
  COHORT_CODE_COOKIE,
  DEV_APP_MODE_COOKIE,
  getServerAppMode,
  getSessionModeFromCookies,
  matchResearchCode,
  STAFF_MODE_COOKIE,
  verifyStaffPin,
} from "@/lib/appMode";
import { ELDERLY_RESEARCH } from "@/lib/researchTrack";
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
    const resolve = (cookies: Record<string, string>) =>
      getSessionModeFromCookies({ get: (name) => (name in cookies ? { value: cookies[name] } : undefined) });

    it.each(["normal", "research"])("keeps an elderly session on its track once the 24-hour cookies are gone (APP_MODE=%s)", (env) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_MODE", env);
      const elderly = { appMode: "research", cohortCode: ELDERLY_RESEARCH, researchTrack: ELDERLY_RESEARCH };
      expect(resolve({ naplab_ml_session: session({ researchTrack: ELDERLY_RESEARCH }) })).toEqual(elderly);
      expect(resolve({ naplab_ml_session: decodeURIComponent(session({ researchTrack: ELDERLY_RESEARCH })) })).toEqual(elderly);
      // any other session falls back to the deployment's mode, as before
      expect(resolve({ naplab_ml_session: session({}) }).appMode).toBe(env);
      expect(resolve({ naplab_ml_session: "not json" }).appMode).toBe(env);
    });

    it("a link or a staff switch wins over the session's track", () => {
      vi.stubEnv("NODE_ENV", "production");
      const naplab_ml_session = session({ researchTrack: ELDERLY_RESEARCH });
      expect(resolve({ naplab_ml_session, [APP_MODE_COOKIE]: "research", [COHORT_CODE_COOKIE]: "research" }).researchTrack).toBe("research");
      expect(resolve({ naplab_ml_session, [APP_MODE_COOKIE]: "normal" }).researchTrack).toBeNull();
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
      maxAge: 86400,
    });
    expect(response.cookies.get(COHORT_CODE_COOKIE)).toMatchObject({
      name: COHORT_CODE_COOKIE,
      value: "research",
      path: "/",
      sameSite: "lax",
      maxAge: 86400,
    });
    expect(response.headers.get("x-middleware-request-cookie")).toContain(`${APP_MODE_COOKIE}=research`);
  });

  it("sets the elderly track for /?code=elderly_research_v1 in any letter case", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new NextRequest("http://localhost/?code=Elderly_Research_V1");
    const response = await proxy(request);
    expect(response.cookies.get(APP_MODE_COOKIE)?.value).toBe("research");
    expect(response.cookies.get(COHORT_CODE_COOKIE)?.value).toBe(ELDERLY_RESEARCH);
    expect(getSessionModeFromCookies(request.cookies).researchTrack).toBe(ELDERLY_RESEARCH);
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
