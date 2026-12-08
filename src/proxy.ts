import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isDataExportEnabled } from "@/lib/adminAuth";
import {
  APP_MODE_COOKIE,
  COHORT_CODE_COOKIE,
  DEV_APP_MODE_COOKIE,
  getServerAppMode,
  matchesResearchAccessCode,
  STAFF_MODE_COOKIE,
} from "@/lib/appMode";
import { createSupabaseProxyClient } from "@/lib/supabase/server";

const MODE_COOKIE_MAX_AGE = 86400;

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

  const pendingCookies: PendingCookie[] = [];
  const code = searchParams.get("code");
  if (pathname === "/" && matchesResearchAccessCode(code)) {
    const trimmedCode = code!.trim();
    request.cookies.set(APP_MODE_COOKIE, "research");
    request.cookies.set(COHORT_CODE_COOKIE, trimmedCode);
    pendingCookies.push(
      {
        name: APP_MODE_COOKIE,
        value: "research",
        options: { maxAge: MODE_COOKIE_MAX_AGE, path: "/", sameSite: "lax" },
      },
      {
        name: COHORT_CODE_COOKIE,
        value: trimmedCode,
        options: { maxAge: MODE_COOKIE_MAX_AGE, path: "/", sameSite: "lax" },
      },
    );
  }

  if (searchParams.get("staff") === "1") {
    request.cookies.set(STAFF_MODE_COOKIE, "1");
    pendingCookies.push({
      name: STAFF_MODE_COOKIE,
      value: "1",
      options: { httpOnly: true, path: "/", sameSite: "lax", maxAge: MODE_COOKIE_MAX_AGE },
    });
  }

  const finalize = (response: NextResponse): NextResponse => {
    for (const cookie of pendingCookies) {
      response.cookies.set(cookie.name, cookie.value, cookie.options);
    }
    return response;
  };

  const isResearch =
    getServerAppMode(
      request.cookies.get(DEV_APP_MODE_COOKIE)?.value,
      request.cookies.get(APP_MODE_COOKIE)?.value,
    ) === "research";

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
