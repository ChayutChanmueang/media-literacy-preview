import { beforeEach, describe, expect, it, vi } from "vitest";
import { readDbWorkloadSnapshot } from "@/lib/adminDbWorkload";

const mockAuthState = vi.hoisted(() => ({
  enabled: true,
  identity: { status: "anonymous" as const } as
    | { status: "anonymous" }
    | { status: "forbidden"; userId: string }
    | { status: "admin"; userId: string; email: string | null },
  poolStats: { totalCount: 4, idleCount: 3, waitingCount: 0 },
  queryMock: vi.fn(),
  releaseMock: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({
  isDataExportEnabled: () => mockAuthState.enabled,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({})),
  getAdminIdentity: vi.fn(async () => mockAuthState.identity),
}));

vi.mock("@/lib/database", () => ({
  getDatabasePool: () => ({
    totalCount: mockAuthState.poolStats.totalCount,
    idleCount: mockAuthState.poolStats.idleCount,
    waitingCount: mockAuthState.poolStats.waitingCount,
    connect: vi.fn(async () => ({
      query: mockAuthState.queryMock,
      release: mockAuthState.releaseMock,
    })),
  }),
}));

describe("admin DB workload", () => {
  beforeEach(() => {
    mockAuthState.enabled = true;
    mockAuthState.identity = { status: "anonymous" };
    mockAuthState.queryMock.mockReset();
    mockAuthState.releaseMock.mockReset();
    process.env.DATABASE_URL = "postgres://postgres:postgres@localhost:5432/postgres";
  });

  it("computes cache hit ratio, table stats, and active queries cleanly", async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({
        rows: [{ max_connections: 100, total: 12, active: 2, idle: 10, idle_in_transaction: 0, waiting: 0 }],
      })
      .mockResolvedValueOnce({
        rows: [{
          db_size: "52428800",
          xact_commit: "1500",
          xact_rollback: "2",
          blks_read: "50",
          blks_hit: "9950",
          tup_returned: "40000",
          tup_fetched: "12000",
          tup_inserted: "300",
          tup_updated: "20",
          tup_deleted: "5",
          deadlocks: "0",
        }],
      })
      .mockResolvedValueOnce({
        rows: [{
          table_name: "action_logs",
          live_rows: "77074",
          seq_scan: "12",
          idx_scan: "450",
          inserts: "77074",
          updates: "0",
          deletes: "0",
          total_bytes: "20971520",
        }],
      })
      .mockResolvedValueOnce({
        rows: [{
          pid: 42,
          username: "postgres",
          application_name: "node",
          state: "active",
          wait_event: null,
          duration_ms: 15,
          query: "SELECT count(*) FROM public.action_logs",
        }],
      });

    const snap = await readDbWorkloadSnapshot({ query }, { totalCount: 4, idleCount: 3, waitingCount: 0 });
    expect(snap.connections.maxConnections).toBe(100);
    expect(snap.connections.active).toBe(2);
    expect(snap.stats.cacheHitRatio).toBe(99.5);
    expect(snap.tables[0].tableName).toBe("action_logs");
    expect(snap.activeQueries[0].pid).toBe(42);
  });

  it("enforces /admin auth and returns 200 JSON from GET /api/admin/db-workload", async () => {
    const { GET } = await import("@/app/api/admin/db-workload/route");

    const unauth = await GET();
    expect(unauth.status).toBe(401);

    mockAuthState.identity = { status: "admin", userId: "u1", email: "staff@camt.cmu.ac.th" };
    mockAuthState.queryMock
      .mockResolvedValueOnce({ rows: [] }) // BEGIN READ ONLY
      .mockResolvedValueOnce({ rows: [{ max_connections: 100, total: 5, active: 1, idle: 4, idle_in_transaction: 0, waiting: 0 }] })
      .mockResolvedValueOnce({ rows: [{ db_size: "1024", xact_commit: "10", xact_rollback: "0", blks_read: "0", blks_hit: "100", tup_returned: "0", tup_fetched: "0", tup_inserted: "0", tup_updated: "0", tup_deleted: "0", deadlocks: "0" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const ok = await GET();
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.pool).toEqual({ totalCount: 4, idleCount: 3, waitingCount: 0 });
    expect(body.connections.total).toBe(5);
    expect(mockAuthState.releaseMock).toHaveBeenCalledOnce();
  });
});
