import { NextRequest } from "next/server";
import { readUsageAggregate } from "@/lib/monitorAggregates";
import { badRequest, excludeCohortParam, monitorReadOnly, parseRange } from "@/lib/monitorRoute";
import { authorizeMonitorRequest } from "@/lib/monitorAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/monitor/usage?from=&to=&excludeCohort= — sessions, funnel and 5-minute activity from the event log (counts only). */
export async function GET(request: NextRequest) {
  const denied = authorizeMonitorRequest(request);
  if (denied) return denied;
  const range = parseRange(request.nextUrl.searchParams);
  if (!range) return badRequest();
  const excludeCohort = excludeCohortParam(request.nextUrl.searchParams);
  return monitorReadOnly(request, "usage", (db) => readUsageAggregate(db, { ...range, excludeCohort }));
}
