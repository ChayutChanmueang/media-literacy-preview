import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

/**
 * Token auth for the read-only monitoring API (/api/monitor/*, docs/software/14-monitor-api.md).
 * Server code only. The token lives in the container env as MONITOR_API_TOKEN (from `.secrets/config`),
 * never in the repo. The routes answer 404 when it is missing or shorter than MIN_TOKEN_LENGTH, so a
 * deployment that did not opt in exposes nothing.
 */

export const MIN_TOKEN_LENGTH = 32;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 60_000;
const MAX_TRACKED_CLIENTS = 1000;

export const MONITOR_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

const failures = new Map<string, { count: number; resetAt: number }>();
let warnedDisabled = false;

function configuredToken(): string | null {
  const token = process.env.MONITOR_API_TOKEN?.trim() ?? "";
  if (token.length >= MIN_TOKEN_LENGTH) return token;
  if (!warnedDisabled) {
    warnedDisabled = true;
    console.info(`[MonitorApi] MONITOR_API_TOKEN not set or shorter than ${MIN_TOKEN_LENGTH} characters — /api/monitor is disabled.`);
  }
  return null;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Constant-time comparison; hashing first makes both sides the same length. */
export function tokenMatches(presented: string, expected: string): boolean {
  return timingSafeEqual(digest(presented), digest(expected));
}

export function bearerToken(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

function clientKey(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

/** Test hook. */
export function resetMonitorAuthState(): void {
  failures.clear();
  warnedDisabled = false;
}

export type TokenCheck = "ok" | "off" | "bad" | "limited";

/** Checks the bearer token and keeps the per-client failure count. Shared by the monitor routes and the staff-only GET /api/action-logs. */
export function checkMonitorToken(request: NextRequest, now: number = Date.now()): TokenCheck {
  const expected = configuredToken();
  if (!expected) return "off";

  const key = clientKey(request);
  const entry = failures.get(key);
  if (entry && entry.resetAt > now && entry.count >= MAX_FAILURES) return "limited";

  const presented = bearerToken(request.headers.get("authorization"));
  if (presented && tokenMatches(presented, expected)) {
    failures.delete(key);
    return "ok";
  }
  // a request without any bearer header is just an anonymous visitor, not a guess at the token
  if (presented) {
    if (failures.size >= MAX_TRACKED_CLIENTS) failures.clear();
    const current = entry && entry.resetAt > now ? entry : { count: 0, resetAt: now + FAILURE_WINDOW_MS };
    current.count += 1;
    failures.set(key, current);
  }
  return "bad";
}

export const tooManyAttempts = () =>
  NextResponse.json({ error: "too_many_attempts" }, { status: 429, headers: { ...MONITOR_HEADERS, "Retry-After": "60" } });

/**
 * Returns null when the request may continue, otherwise the response to send:
 * 404 (feature off), 429 (too many wrong tokens from this client), 401 (missing/wrong token).
 */
export function authorizeMonitorRequest(request: NextRequest, now: number = Date.now()): NextResponse | null {
  const result = checkMonitorToken(request, now);
  if (result === "ok") return null;
  if (result === "off") return new NextResponse(null, { status: 404, headers: MONITOR_HEADERS });
  if (result === "limited") return tooManyAttempts();
  return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: MONITOR_HEADERS });
}
