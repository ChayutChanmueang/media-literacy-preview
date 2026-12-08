import { NextRequest, NextResponse } from "next/server";
import { getActionLogAnalytics } from "@/lib/analytics";
import { getSessionModeFromCookies } from "@/lib/appMode";
import { ensureSession, insertRow } from "@/lib/dataApi";
import { isUuid } from "@/lib/sessionRows";

const isValidIsoDate = (value: string) => !Number.isNaN(new Date(value).getTime());

const UNFILTERED_CACHE_TTL_MS = 15_000;
let cachedUnfiltered: { data: Awaited<ReturnType<typeof getActionLogAnalytics>>; expiresAt: number } | null = null;
let inflightUnfiltered: Promise<Awaited<ReturnType<typeof getActionLogAnalytics>>> | null = null;

async function getUnfilteredAnalyticsCached() {
  const now = Date.now();
  if (cachedUnfiltered && cachedUnfiltered.expiresAt > now) {
    return cachedUnfiltered.data;
  }
  if (!inflightUnfiltered) {
    inflightUnfiltered = getActionLogAnalytics({})
      .then((data) => {
        cachedUnfiltered = { data, expiresAt: Date.now() + UNFILTERED_CACHE_TTL_MS };
        return data;
      })
      .finally(() => {
        inflightUnfiltered = null;
      });
  }
  return inflightUnfiltered;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const eventName = searchParams.get("event_name") || undefined;
    const sessionId = searchParams.get("session_id") || undefined;

    if ((from && !isValidIsoDate(from)) || (to && !isValidIsoDate(to))) {
      return NextResponse.json({ error: "Invalid 'from' or 'to' date" }, { status: 400 });
    }

    const analytics =
      !from && !to && !eventName && !sessionId
        ? await getUnfilteredAnalyticsCached()
        : await getActionLogAnalytics({ from, to, eventName, sessionId });

    return NextResponse.json(analytics);
  } catch (error) {
    console.error("Error in GET /api/action-logs:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { session_id, event_name, page_url, payload } = body;

    if (isUuid(session_id)) await ensureSession(session_id, getSessionModeFromCookies(req.cookies));

    const rows = await insertRow<Record<string, unknown>[]>("action_logs", {
      session_id: isUuid(session_id) ? session_id : null,
      event_name,
      page_url: page_url || null,
      payload: payload ?? null,
    });

    return NextResponse.json({ success: true, log: rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/action-logs:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
