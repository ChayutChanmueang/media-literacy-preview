import { NextRequest, NextResponse } from "next/server";
import { recordClientIssue, type ClientIssueInput } from "@/lib/clientIssues";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 1024;
const LIMIT = 30;
const WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

/** POST /api/client-issues — reports from the inline notice script (no session, no user data). */
export async function POST(request: NextRequest) {
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const h = hits.get(key);
  if (h && h.resetAt > now) {
    if (++h.count > LIMIT) return new NextResponse(null, { status: 429 });
  } else hits.set(key, { count: 1, resetAt: now + WINDOW_MS });

  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!body || typeof body !== "object" || !recordClientIssue(body as ClientIssueInput)) {
    return new NextResponse(null, { status: 400 });
  }
  return new NextResponse(null, { status: 204 });
}
