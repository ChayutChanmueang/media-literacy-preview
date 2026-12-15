import { NextRequest, NextResponse } from "next/server";
import { getActionLogAnalytics } from "@/lib/analytics";
import { getSessionModeFromCookies } from "@/lib/appMode";
import { enqueueActionLog, isActionLogBufferEnabled, writeActionLog } from "@/lib/actionLogBuffer";
import { isUuid } from "@/lib/sessionRows";
import { requireStaff } from "@/lib/staffAccess";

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

// Staff only: this returns usage totals (and per-session counts with ?session_id=), which participants never need.
// Participants only POST. Allowed with the monitor token or a signed-in /admin account.
export async function GET(req: NextRequest) {
  const denied = await requireStaff(req);
  if (denied) return denied;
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
    if (typeof event_name !== "string" || event_name === "") {
      return NextResponse.json({ error: "event_name is required" }, { status: 400 });
    }

    const row = {
      id: crypto.randomUUID(),
      session_id: isUuid(session_id) ? session_id : null,
      event_name,
      page_url: page_url || null,
      payload: payload ?? null,
      created_at: new Date().toISOString(), // when it arrived, not when the batch is written
    };
    const { appMode, cohortCode } = getSessionModeFromCookies(req.cookies);

    if (!isActionLogBufferEnabled()) {
      await writeActionLog(row, appMode, cohortCode);
    } else if (!enqueueActionLog(row, appMode, cohortCode)) {
      return NextResponse.json({ error: "busy" }, { status: 503 });
    }

    return NextResponse.json({ success: true, log: row }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/action-logs:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
