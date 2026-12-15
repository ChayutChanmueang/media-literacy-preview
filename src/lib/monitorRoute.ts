import { NextRequest, NextResponse } from "next/server";
import { getDatabasePool } from "@/lib/database";
import type { Queryable } from "@/lib/export/queries";
import { authorizeMonitorRequest, MONITOR_HEADERS } from "@/lib/monitorAuth";

/** Shared wrapper for the token-protected /api/monitor/* routes: auth, DB check, read-only transaction. */
export async function monitorReadOnly<T>(
  request: NextRequest,
  label: string,
  work: (db: Queryable, pool: { totalCount: number; idleCount: number; waitingCount: number }) => Promise<T>,
): Promise<NextResponse> {
  const denied = authorizeMonitorRequest(request);
  if (denied) return denied;

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ error: "database_not_configured" }, { status: 503, headers: MONITOR_HEADERS });
  }
  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const body = await work(client, { totalCount: pool.totalCount, idleCount: pool.idleCount, waitingCount: pool.waitingCount });
    await client.query("COMMIT");
    return NextResponse.json(body, { status: 200, headers: MONITOR_HEADERS });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`[MonitorApi] ${label} failed:`, error);
    return NextResponse.json({ error: `${label}_failed` }, { status: 500, headers: MONITOR_HEADERS });
  } finally {
    client.release();
  }
}

const MAX_RANGE_MS = 7 * 24 * 3600_000;

/** `from` / `to` as ISO timestamps (default: the last 6 hours). Returns null when invalid or longer than 7 days. */
export function parseRange(params: URLSearchParams, now: Date = new Date()): { from: Date; to: Date } | null {
  const to = params.get("to") ? new Date(params.get("to")!) : now;
  const from = params.get("from") ? new Date(params.get("from")!) : new Date(to.getTime() - 6 * 3600_000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to || to.getTime() - from.getTime() > MAX_RANGE_MS) return null;
  return { from, to };
}

export const excludeCohortParam = (params: URLSearchParams) => params.get("excludeCohort")?.trim().slice(0, 100) || null;

export const badRequest = () => NextResponse.json({ error: "bad_request" }, { status: 400, headers: MONITOR_HEADERS });
