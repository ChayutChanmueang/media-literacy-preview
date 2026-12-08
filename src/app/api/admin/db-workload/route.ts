import { NextResponse } from "next/server";
import { isDataExportEnabled } from "@/lib/adminAuth";
import { readDbWorkloadSnapshot } from "@/lib/adminDbWorkload";
import { getDatabasePool } from "@/lib/database";
import { createSupabaseServerClient, getAdminIdentity } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function GET() {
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

  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const snapshot = await readDbWorkloadSnapshot(client, {
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    });
    await client.query("COMMIT");
    return NextResponse.json(snapshot, { status: 200, headers: BASE_HEADERS });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[AdminDbWorkload] Failed to read DB workload:", error);
    return NextResponse.json({ error: "db_workload_query_failed" }, { status: 500, headers: BASE_HEADERS });
  } finally {
    client.release();
  }
}
