import type { Queryable } from "@/lib/export/queries";

export interface AppPoolStats {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
}

export interface DbConnectionsSummary {
  maxConnections: number;
  total: number;
  active: number;
  idle: number;
  idleInTransaction: number;
  waiting: number;
}

export interface DbThroughputStats {
  databaseSizeBytes: number;
  xactCommit: number;
  xactRollback: number;
  blksRead: number;
  blksHit: number;
  cacheHitRatio: number;
  tupReturned: number;
  tupFetched: number;
  tupInserted: number;
  tupUpdated: number;
  tupDeleted: number;
  deadlocks: number;
}

export interface DbTableStat {
  tableName: string;
  liveRows: number;
  seqScan: number;
  idxScan: number;
  inserts: number;
  updates: number;
  deletes: number;
  totalBytes: number;
}

export interface DbActiveQuery {
  pid: number;
  username: string;
  applicationName: string;
  state: string;
  waitEvent: string | null;
  durationMs: number;
  query: string;
}

export interface DbWorkloadSnapshot {
  generatedAt: string;
  pool: AppPoolStats;
  connections: DbConnectionsSummary;
  stats: DbThroughputStats;
  tables: DbTableStat[];
  activeQueries: DbActiveQuery[];
}

export async function readDbWorkloadSnapshot(
  client: Queryable,
  pool: AppPoolStats,
): Promise<DbWorkloadSnapshot> {
  const [connRes, dbRes, tableRes, activityRes] = await Promise.all([
    client.query(`
      SELECT
        current_setting('max_connections')::int AS max_connections,
        count(*)::int AS total,
        count(*) FILTER (WHERE state = 'active')::int AS active,
        count(*) FILTER (WHERE state = 'idle')::int AS idle,
        count(*) FILTER (WHERE state LIKE 'idle in transaction%')::int AS idle_in_transaction,
        count(*) FILTER (WHERE wait_event_type IS NOT NULL AND state = 'active')::int AS waiting
      FROM pg_stat_activity
      WHERE datname = current_database()
    `),
    client.query(`
      SELECT
        pg_database_size(current_database())::text AS db_size,
        xact_commit::text,
        xact_rollback::text,
        blks_read::text,
        blks_hit::text,
        tup_returned::text,
        tup_fetched::text,
        tup_inserted::text,
        tup_updated::text,
        tup_deleted::text,
        deadlocks::text
      FROM pg_stat_database
      WHERE datname = current_database()
    `),
    client.query(`
      SELECT
        relname AS table_name,
        n_live_tup::text AS live_rows,
        coalesce(seq_scan, 0)::text AS seq_scan,
        coalesce(idx_scan, 0)::text AS idx_scan,
        coalesce(n_tup_ins, 0)::text AS inserts,
        coalesce(n_tup_upd, 0)::text AS updates,
        coalesce(n_tup_del, 0)::text AS deletes,
        pg_total_relation_size(relid)::text AS total_bytes
      FROM pg_stat_user_tables
      ORDER BY pg_total_relation_size(relid) DESC, relname ASC
      LIMIT 15
    `),
    client.query(`
      SELECT
        pid,
        coalesce(usename, '-') AS username,
        coalesce(application_name, '-') AS application_name,
        coalesce(state, 'unknown') AS state,
        wait_event,
        greatest(0, round(extract(epoch FROM (clock_timestamp() - query_start)) * 1000))::int AS duration_ms,
        left(regexp_replace(coalesce(query, ''), '\\s+', ' ', 'g'), 160) AS query
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND pid <> pg_backend_pid()
        AND state IS NOT NULL
        AND state <> 'idle'
      ORDER BY query_start ASC NULLS LAST
      LIMIT 12
    `),
  ]);

  const c = (connRes.rows[0] ?? {}) as Record<string, unknown>;
  const d = (dbRes.rows[0] ?? {}) as Record<string, unknown>;

  const blksRead = Number(d.blks_read) || 0;
  const blksHit = Number(d.blks_hit) || 0;
  const totalBlks = blksHit + blksRead;
  const cacheHitRatio = totalBlks > 0 ? Math.round((blksHit / totalBlks) * 10000) / 100 : 100;

  return {
    generatedAt: new Date().toISOString(),
    pool,
    connections: {
      maxConnections: Number(c.max_connections) || 100,
      total: Number(c.total) || 0,
      active: Number(c.active) || 0,
      idle: Number(c.idle) || 0,
      idleInTransaction: Number(c.idle_in_transaction) || 0,
      waiting: Number(c.waiting) || 0,
    },
    stats: {
      databaseSizeBytes: Number(d.db_size) || 0,
      xactCommit: Number(d.xact_commit) || 0,
      xactRollback: Number(d.xact_rollback) || 0,
      blksRead,
      blksHit,
      cacheHitRatio,
      tupReturned: Number(d.tup_returned) || 0,
      tupFetched: Number(d.tup_fetched) || 0,
      tupInserted: Number(d.tup_inserted) || 0,
      tupUpdated: Number(d.tup_updated) || 0,
      tupDeleted: Number(d.tup_deleted) || 0,
      deadlocks: Number(d.deadlocks) || 0,
    },
    tables: (tableRes.rows as Array<Record<string, unknown>>).map((r) => ({
      tableName: String(r.table_name ?? ""),
      liveRows: Number(r.live_rows) || 0,
      seqScan: Number(r.seq_scan) || 0,
      idxScan: Number(r.idx_scan) || 0,
      inserts: Number(r.inserts) || 0,
      updates: Number(r.updates) || 0,
      deletes: Number(r.deletes) || 0,
      totalBytes: Number(r.total_bytes) || 0,
    })),
    activeQueries: (activityRes.rows as Array<Record<string, unknown>>).map((r) => ({
      pid: Number(r.pid) || 0,
      username: String(r.username ?? "-"),
      applicationName: String(r.application_name ?? "-"),
      state: String(r.state ?? "unknown"),
      waitEvent: typeof r.wait_event === "string" ? r.wait_event : null,
      durationMs: Number(r.duration_ms) || 0,
      query: String(r.query ?? ""),
    })),
  };
}
