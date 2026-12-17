import { NextRequest } from "next/server";
import { readUsageAggregate } from "@/lib/monitorAggregates";
import { badRequest, excludeCohortParam, monitorReadOnly, parseRange } from "@/lib/monitorRoute";
import { parseTrackFilter } from "@/lib/researchTrack";
import { authorizeMonitorRequest } from "@/lib/monitorAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/monitor/usage?from=&to=&excludeCohort=&track= — sessions, funnel and 5-minute activity from the event log (counts only). */
export async function GET(request: NextRequest) {
  const denied = authorizeMonitorRequest(request);
  if (denied) return denied;
  const range = parseRange(request.nextUrl.searchParams);
  const track = parseTrackFilter(request.nextUrl.searchParams.get("track"));
  if (!range || track === undefined) return badRequest();
  const excludeCohort = excludeCohortParam(request.nextUrl.searchParams);
  return monitorReadOnly(request, "usage", (db) => readUsageAggregate(db, { ...range, excludeCohort, track }));
}
