import { NextRequest } from "next/server";
import { readSelfAssessmentAggregate } from "@/lib/monitorAggregates";
import { authorizeMonitorRequest } from "@/lib/monitorAuth";
import { parseTrackFilter } from "@/lib/researchTrack";
import { badRequest, excludeCohortParam, monitorReadOnly, parseRange } from "@/lib/monitorRoute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/monitor/self-assessment?from=&excludeCohort=&track= — pre/post summary per item, by age and area.
 * Averages and counts only; groups smaller than 5 are null.
 */
export async function GET(request: NextRequest) {
  const denied = authorizeMonitorRequest(request);
  if (denied) return denied;
  const range = parseRange(request.nextUrl.searchParams);
  const track = parseTrackFilter(request.nextUrl.searchParams.get("track"));
  if (!range || track === undefined) return badRequest();
  const excludeCohort = excludeCohortParam(request.nextUrl.searchParams);
  return monitorReadOnly(request, "self_assessment", (db) => readSelfAssessmentAggregate(db, { from: range.from, excludeCohort, track }));
}
