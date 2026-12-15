import { NextRequest } from "next/server";
import { parseMonitorQuery, readMonitorSnapshot } from "@/lib/adminMonitor";
import { monitorReadOnly } from "@/lib/monitorRoute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/monitor/live?windowMinutes=15|60|360|1440 — same numbers as the admin monitor, without the recent-event list. */
export async function GET(request: NextRequest) {
  return monitorReadOnly(request, "monitor_live", async (db) => {
    const snapshot = await readMonitorSnapshot(db, parseMonitorQuery(request.nextUrl.searchParams));
    return { ...snapshot, recentEvents: undefined }; // the recent-event list carries session ids
  });
}
