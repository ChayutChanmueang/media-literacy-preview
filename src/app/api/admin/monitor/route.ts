import { NextRequest, NextResponse } from "next/server";
import { isDataExportEnabled } from "@/lib/adminAuth";
import { parseMonitorQuery, readMonitorSnapshot } from "@/lib/adminMonitor";
import { getDatabasePool } from "@/lib/database";
import { createSupabaseServerClient, getAdminIdentity } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function GET(request: NextRequest) {
  if (!isDataExportEnabled()) return new NextResponse(null, { status: 404, headers: BASE_HEADERS });

  const supabase = await createSupabaseServerClient();
  const identity = await getAdminIdentity(supabase, { fresh: false });
  if (identity.status === "anonymous") {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: BASE_HEADERS });
  }
  if (identity.status === "forbidden") {
    return NextResponse.json({ error: "forbidden" }, { status: 403, headers: BASE_HEADERS });
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ error: "database_not_configured" }, { status: 503, headers: BASE_HEADERS });
  }

  const query = parseMonitorQuery(request.nextUrl.searchParams);
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN READ ONLY");
    const snapshot = await readMonitorSnapshot(client, query);
    await client.query("COMMIT");
    return NextResponse.json(snapshot, { status: 200, headers: BASE_HEADERS });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[AdminMonitor] Failed to read live metrics:", error);
    return NextResponse.json({ error: "monitor_query_failed" }, { status: 500, headers: BASE_HEADERS });
  } finally {
    client.release();
  }
}
