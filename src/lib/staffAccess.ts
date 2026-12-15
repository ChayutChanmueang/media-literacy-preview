import { NextRequest, NextResponse } from "next/server";
import { isDataExportEnabled } from "@/lib/adminAuth";
import { checkMonitorToken, MONITOR_HEADERS, tooManyAttempts } from "@/lib/monitorAuth";
import { createSupabaseServerClient, getAdminIdentity } from "@/lib/supabase/server";

/**
 * Staff-only gate for routes that return aggregate data (GET /api/action-logs). Passes with either the
 * monitor token (Authorization: Bearer, docs/software/14) or a signed-in /admin account.
 * Returns null to continue, or the response to send (401 / 403 / 429).
 */
export async function requireStaff(request: NextRequest): Promise<NextResponse | null> {
  const token = checkMonitorToken(request);
  if (token === "ok") return null;
  if (token === "limited") return tooManyAttempts();

  if (isDataExportEnabled()) {
    const identity = await getAdminIdentity(await createSupabaseServerClient(), { fresh: false });
    if (identity.status === "forbidden") return NextResponse.json({ error: "forbidden" }, { status: 403, headers: MONITOR_HEADERS });
    if (identity.status !== "anonymous") return null;
  }
  return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: MONITOR_HEADERS });
}
