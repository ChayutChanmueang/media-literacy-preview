import { NextRequest } from "next/server";
import { readDbWorkloadSnapshot } from "@/lib/adminDbWorkload";
import { monitorReadOnly } from "@/lib/monitorRoute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/monitor/db-workload — connection, lock and query load (same as the admin page). */
export async function GET(request: NextRequest) {
  return monitorReadOnly(request, "db_workload", (db, pool) => readDbWorkloadSnapshot(db, pool));
}
