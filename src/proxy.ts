import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isDataExportEnabled } from "@/lib/adminAuth";
import {
  APP_MODE_COOKIE,
  COHORT_CODE_COOKIE,
  DEV_APP_MODE_COOKIE,
  EXPIRED_PAGE_OPEN_COOKIE,
  getSessionModeFromCookies,
  isPageOpenAfterExpiry,
  isResearchModeExpired,
  matchModeCode,
  MODE_RESET_COOKIE,
  RESEARCH_MODE_MAX_AGE_SECONDS,
  STAFF_MODE_COOKIE,
} from "@/lib/appMode";
import { isLearnerPath, RESEARCH_EXPIRED_PATH } from "@/lib/researchExpiry";
import { createSupabaseProxyClient } from "@/lib/supabase/server";

const STAFF_COOKIE_MAX_AGE = 86400;

interface PendingCookie {
  name: string;
  value: string;
  options: {
    httpOnly?: boolean;
    maxAge: number;
    path: string;
    sameSite: "lax";
  };
}

const withAdminHeaders = (response: NextResponse) => {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
};

/**
 * Staff-only /admin (docs/software/12): refresh the Supabase session and send signed-out visitors to
 * the login page. Role checks happen in the pages and API; when Supabase isn't configured the pages
 * answer 404 themselves. Learner cookies are never read or written here.
 */
async function adminProxy(request: NextRequest): Promise<NextResponse> {
  if (!isDataExportEnabled()) return withAdminHeaders(NextResponse.next());

  let response = NextResponse.next({ request });
  let signedIn = false;
  try {
    const supabase = createSupabaseProxyClient(request, () => (response = NextResponse.next({ request })));
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
  } catch (error) {
    console.error("[DataExport] Session check failed in proxy:", error);
  }

  const { pathname } = request.nextUrl;
  if (!signedIn && pathname !== "/admin/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    url.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return withAdminHeaders(redirect);
  }
  return withAdminHeaders(response);
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return adminProxy(request);

  // Let APIs and static files pass through without touching learner/staff cookies
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/supabase/") ||
    pathname.includes(".") // matches files like /favicon.ico, manifest.json, sw.js, etc.
  ) {
    return NextResponse.next();
  }

  request.cookies.delete(EXPIRED_PAGE_OPEN_COOKIE); // only this function sets it
  const isExpired = isResearchModeExpired(request.cookies);
  const isOpenAfterExpiry = isExpired && isPageOpenAfterExpiry(pathname, request.cookies);

  const pendingCookies: PendingCookie[] = [];
  const modeEntry = pathname === "/" ? matchModeCode(searchParams.get("code")) : null;
  const shouldResetMode = modeEntry?.appMode === "normal";
  const shouldReplaceExpiredResearch = modeEntry?.appMode === "research" && isExpired;
  if (modeEntry) {
    // A `?code=` link is an explicit choice: drop the dev builds' ☰ switch override (1 year), which would otherwise win
    // over the mode cookie and open the link in the other mode (US-CF-70).
    request.cookies.delete(DEV_APP_MODE_COOKIE);
    pendingCookies.push({ name: DEV_APP_MODE_COOKIE, value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } });
  }
  if (modeEntry?.appMode === "research") {
    request.cookies.set(APP_MODE_COOKIE, "research");
    request.cookies.set(COHORT_CODE_COOKIE, modeEntry.cohortCode);
    pendingCookies.push(
      {
        name: APP_MODE_COOKIE,
        value: "research",
        options: { maxAge: RESEARCH_MODE_MAX_AGE_SECONDS, path: "/", sameSite: "lax" },
      },
      {
        name: COHORT_CODE_COOKIE,
        value: modeEntry.cohortCode,
        options: { maxAge: RESEARCH_MODE_MAX_AGE_SECONDS, path: "/", sameSite: "lax" },
      },
    );
    if (shouldReplaceExpiredResearch) {
      request.cookies.delete("naplab_ml_session");
      request.cookies.delete("naplab_ml_progress");
      request.cookies.set(MODE_RESET_COOKIE, "1");
      pendingCookies.push(
        { name: "naplab_ml_session", value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } },
        { name: "naplab_ml_progress", value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } },
        { name: MODE_RESET_COOKIE, value: "1", options: { maxAge: 60, path: "/", sameSite: "lax" } },
      );
    }
  } else if (shouldResetMode) {
    request.cookies.set(APP_MODE_COOKIE, "normal");
    request.cookies.delete(COHORT_CODE_COOKIE);
    request.cookies.delete("naplab_ml_session");
    request.cookies.delete("naplab_ml_progress");
    request.cookies.set(MODE_RESET_COOKIE, "1");
    pendingCookies.push(
      {
        name: APP_MODE_COOKIE,
        value: "normal",
        options: { maxAge: RESEARCH_MODE_MAX_AGE_SECONDS, path: "/", sameSite: "lax" },
      },
      { name: COHORT_CODE_COOKIE, value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } },
      { name: "naplab_ml_session", value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } },
      { name: "naplab_ml_progress", value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } },
      { name: MODE_RESET_COOKIE, value: "1", options: { maxAge: 60, path: "/", sameSite: "lax" } },
    );
  } else if (isOpenAfterExpiry) {
    request.cookies.set(EXPIRED_PAGE_OPEN_COOKIE, "1");
  } else if (isExpired && !isLearnerPath(pathname)) {
    request.cookies.set(APP_MODE_COOKIE, "normal");
    request.cookies.delete(COHORT_CODE_COOKIE);
    request.cookies.set(MODE_RESET_COOKIE, "1");
    pendingCookies.push(
      {
        name: APP_MODE_COOKIE,
        value: "normal",
        options: { maxAge: RESEARCH_MODE_MAX_AGE_SECONDS, path: "/", sameSite: "lax" },
      },
      { name: COHORT_CODE_COOKIE, value: "", options: { maxAge: 0, path: "/", sameSite: "lax" } },
      { name: MODE_RESET_COOKIE, value: "1", options: { maxAge: 60, path: "/", sameSite: "lax" } },
    );
  }

  if (searchParams.get("staff") === "1") {
    request.cookies.set(STAFF_MODE_COOKIE, "1");
    pendingCookies.push({
      name: STAFF_MODE_COOKIE,
      value: "1",
      options: { httpOnly: true, path: "/", sameSite: "lax", maxAge: STAFF_COOKIE_MAX_AGE },
    });
  }

  const finalize = (response: NextResponse): NextResponse => {
    for (const cookie of pendingCookies) {
      response.cookies.set(cookie.name, cookie.value, cookie.options);
    }
    return response;
  };

  if (shouldResetMode && searchParams.has("code")) {
    const cleanUrl = request.nextUrl.clone();
    cleanUrl.searchParams.delete("code");
    return finalize(NextResponse.redirect(cleanUrl));
  }

  // US-CF-72: the 8 hours are over. The session stays untouched until a link or the home page is opened.
  if (isExpired && isLearnerPath(pathname) && !isOpenAfterExpiry) {
    return finalize(NextResponse.redirect(new URL(RESEARCH_EXPIRED_PATH, request.url)));
  }
  if (pathname === RESEARCH_EXPIRED_PATH) {
    return finalize(isExpired ? NextResponse.next({ request }) : NextResponse.redirect(new URL("/", request.url)));
  }

  const isResearch = getSessionModeFromCookies(request.cookies).appMode === "research";

  // Let public pages pass through without session guards
  if (
    pathname === "/" ||
    pathname.startsWith("/facilitator") ||
    pathname.startsWith("/dev") // internal QA hub (US-03-R4); the page itself gates on ENABLE_DEV_HUB
  ) {
    return finalize(NextResponse.next({ request }));
  }

  // 1. Session / Onboarding Guard
  const sessionCookie = request.cookies.get("naplab_ml_session");
  let hasSession = false;
  let isTestingGroup = false;
  if (sessionCookie?.value) {
    try {
      const session = JSON.parse(decodeURIComponent(sessionCookie.value));
      if (session.consentGiven && session.ageGroup) {
        hasSession = true;
        isTestingGroup = !!session.isTestingGroup;
      }
    } catch (e) {
      console.error("Middleware failed to parse session cookie:", e);
    }
  }

  // If trying to access protected paths and no valid onboarding exists, redirect to /consent
  // (registration is two steps: /consent = age, /consent/location = address + PDPA)
  if (!hasSession && !pathname.startsWith("/consent")) {
    const url = request.nextUrl.clone();
    url.pathname = "/consent";
    // If they tried to access /pretest, remember it so we can route them back after consent
    // (normal mode only: research mode has no multiple-choice test, consent leads to the pre self-assessment)
    if (pathname === "/pretest" && !isResearch) {
      url.searchParams.set("redirect", "/pretest");
    }
    return finalize(NextResponse.redirect(url));
  }

  // If already onboarded and trying to go back to registration, redirect to lessons selector
  if (hasSession && pathname.startsWith("/consent")) {
    const url = request.nextUrl.clone();
    url.pathname = "/lessons";
    return finalize(NextResponse.redirect(url));
  }

  // Research mode: the pre/post self-assessment replaces the multiple-choice /pretest and /posttest
  // (US-DATA-03 Task-14), so the testing-group guards below never apply — even to a stale isTestingGroup cookie.
  if (isResearch) {
    if (pathname === "/pretest" || pathname === "/posttest") {
      const url = request.nextUrl.clone();
      url.pathname = pathname === "/pretest" ? "/self-assessment/pre" : "/lessons";
      url.search = "";
      return finalize(NextResponse.redirect(url));
    }
    return finalize(NextResponse.next({ request }));
  }

  // The self-assessment belongs to a research link; its answers must not be saved as normal mode (US-CF-72)
  if (pathname.startsWith("/self-assessment")) {
    const url = request.nextUrl.clone();
    url.pathname = "/lessons";
    url.search = "";
    return finalize(NextResponse.redirect(url));
  }

  // Auto-register as testing group if accessing test routes directly
  if ((pathname === "/pretest" || pathname === "/posttest") && hasSession && !isTestingGroup) {
    try {
      const session = JSON.parse(decodeURIComponent(sessionCookie!.value));
      session.isTestingGroup = true;
      isTestingGroup = true;
      const response = NextResponse.next({ request });
      response.cookies.set("naplab_ml_session", encodeURIComponent(JSON.stringify(session)), {
        path: "/",
        maxAge: 31536000,
        sameSite: "lax",
      });
      return finalize(response);
    } catch (e) {
      console.error("Middleware failed to update session cookie for testing group:", e);
    }
  }

  // 2. Pre-test completion Guard (Only enforced for testing group)
  if (isTestingGroup) {
    const pretestCompletedCookie = request.cookies.get("naplab_ml_pretest_completed");
    const isPretestCompleted = pretestCompletedCookie?.value === "true";

    const isProtectedLearningPath = 
      pathname === "/lessons" || 
      pathname.startsWith("/lessons/") || 
      pathname === "/posttest" || 
      pathname === "/certificate";

    if (isProtectedLearningPath && !isPretestCompleted && pathname !== "/pretest") {
      const url = request.nextUrl.clone();
      url.pathname = "/pretest";
      return finalize(NextResponse.redirect(url));
    }
  }

  // 3. Post-test completion Guard (Only enforced for testing group, for Certificate page access)
  if (pathname === "/certificate" && isTestingGroup) {
    const posttestCompletedCookie = request.cookies.get("naplab_ml_posttest_completed");
    const isPosttestCompleted = posttestCompletedCookie?.value === "true";

    if (!isPosttestCompleted) {
      const url = request.nextUrl.clone();
      url.pathname = "/posttest";
      return finalize(NextResponse.redirect(url));
    }
  }

  return finalize(NextResponse.next({ request }));
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * 1. /api routes และ /supabase (reverse proxy ไป Kong — ต้องไม่ถูกบังคับ consent/redirect)
     * 2. /_next/static (static assets)
     * 3. /_next/image (image optimization files)
     * 4. /favicon.ico, manifest.json, sw.js, audio/sprites files
     */
    "/((?!api|supabase/|_next/static|_next/image|favicon.ico|manifest.json|sw.js|audio/|.*\\.png$|.*\\.jpg$|.*\\.mp3$).*)",
  ],
};
