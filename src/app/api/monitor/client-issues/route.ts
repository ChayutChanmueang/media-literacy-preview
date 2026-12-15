import { NextRequest, NextResponse } from "next/server";
import { readClientIssues } from "@/lib/clientIssues";
import { authorizeMonitorRequest, MONITOR_HEADERS } from "@/lib/monitorAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/monitor/client-issues — how many devices could not run the app, by reason and OS/browser (this process only). */
export async function GET(request: NextRequest) {
  const denied = authorizeMonitorRequest(request);
  if (denied) return denied;
  return NextResponse.json(readClientIssues(), { status: 200, headers: MONITOR_HEADERS });
}
