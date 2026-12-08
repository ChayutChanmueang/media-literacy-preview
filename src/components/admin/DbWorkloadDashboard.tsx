"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Database, Pause, Play, RefreshCw } from "lucide-react";
import { signOut } from "@/app/admin/actions";
import type { DbWorkloadSnapshot } from "@/lib/adminDbWorkload";
import type { AppMode } from "@/services/progressService";

interface DbWorkloadDashboardProps {
  mode: AppMode;
  email: string;
}

interface HistoryPoint {
  label: string;
  activeConn: number;
  idleConn: number;
  poolTotal: number;
  poolWaiting: number;
  txPerSec: number;
  rowsPerSec: number;
  cacheHitRatio: number;
}

const POLL_MS = 3000;
const MAX_POINTS = 30;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function SparklineChart({
  title,
  subtitle,
  series,
  unit = "",
  maxOverride,
}: {
  title: string;
  subtitle: string;
  series: Array<{ label: string; color: string; values: number[] }>;
  unit?: string;
  maxOverride?: number;
}) {
  const width = 520;
  const height = 140;
  const padX = 8;
  const padY = 12;
  const allVals = series.flatMap((s) => s.values);
  const maxVal = maxOverride ?? Math.max(1, ...allVals);

  const toPath = (values: number[]) => {
    if (values.length === 0) return "";
    if (values.length === 1) {
      const y = height - padY - (values[0] / maxVal) * (height - padY * 2);
      return `M ${padX} ${y.toFixed(1)} L ${width - padX} ${y.toFixed(1)}`;
    }
    return values
      .map((v, i) => {
        const x = padX + (i / (values.length - 1)) * (width - padX * 2);
        const y = height - padY - (Math.min(v, maxVal) / maxVal) * (height - padY * 2);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  };

  return (
    <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-h3 text-[#0f172a]">{title}</h2>
          <p className="text-caption text-[#64748b]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-small text-[#334155]">
          {series.map((s) => {
            const latest = s.values[s.values.length - 1] ?? 0;
            return (
              <span key={s.label} className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                <span>
                  {s.label}: <strong>{latest.toLocaleString("th-TH")}</strong>
                  {unit}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-[#f1f5f9] bg-[#f8fafc] p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-[140px] w-full" role="img" aria-label={title}>
          {[0.25, 0.5, 0.75].map((ratio) => {
            const y = padY + ratio * (height - padY * 2);
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            );
          })}
          {series.map((s) => (
            <path
              key={s.label}
              d={toPath(s.values)}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

export default function DbWorkloadDashboard({ mode, email }: DbWorkloadDashboardProps) {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [snapshot, setSnapshot] = useState<DbWorkloadSnapshot | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const prevRef = useRef<{ snapshot: DbWorkloadSnapshot; ts: number } | null>(null);

  const loadSnapshot = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/admin/db-workload", { cache: "no-store", signal });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? `HTTP ${res.status}`);
        return;
      }
      const data = (await res.json()) as DbWorkloadSnapshot;
      const now = Date.now();
      const prev = prevRef.current;

      let txPerSec = 0;
      let rowsPerSec = 0;
      if (prev) {
        const dtSec = Math.max(0.5, (now - prev.ts) / 1000);
        const dTx = Math.max(0, data.stats.xactCommit - prev.snapshot.stats.xactCommit);
        const dRows = Math.max(
          0,
          data.stats.tupInserted +
            data.stats.tupUpdated +
            data.stats.tupDeleted -
            (prev.snapshot.stats.tupInserted + prev.snapshot.stats.tupUpdated + prev.snapshot.stats.tupDeleted),
        );
        txPerSec = Math.round((dTx / dtSec) * 10) / 10;
        rowsPerSec = Math.round((dRows / dtSec) * 10) / 10;
      }
      prevRef.current = { snapshot: data, ts: now };

      const label = new Date(data.generatedAt).toLocaleTimeString("th-TH", {
        timeZone: "Asia/Bangkok",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setSnapshot(data);
      setHistory((prevHist) => [
        ...prevHist.slice(-(MAX_POINTS - 1)),
        {
          label,
          activeConn: data.connections.active,
          idleConn: data.connections.idle,
          poolTotal: data.pool.totalCount,
          poolWaiting: data.pool.waitingCount,
          txPerSec,
          rowsPerSec,
          cacheHitRatio: data.stats.cacheHitRatio,
        },
      ]);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadSnapshot(controller.signal), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadSnapshot]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => void loadSnapshot(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadSnapshot]);

  const lastUpdatedText = useMemo(() => {
    if (!snapshot) return "-";
    return new Date(snapshot.generatedAt).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok" });
  }, [snapshot]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8f0] pb-4">
        <div>
          <div className="flex items-center gap-3">
            <Database size={24} className="text-[#4c1d95]" aria-hidden="true" />
            <h1 className="text-h2">DB Workload &amp; Health</h1>
            <span className="rounded-full border border-[#7c3aed] bg-[#ede9fe] px-3 py-0.5 text-small text-[#4c1d95]">
              ENV: {mode}
            </span>
          </div>
          <p className="mt-1 text-caption text-[#475569]">
            ผู้ใช้งาน: {email} • อัปเดตล่าสุด: {lastUpdatedText} •{" "}
            {autoRefresh ? "รีเฟรชอัตโนมัติทุก 3 วินาที" : "หยุดชั่วคราว"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#cbd5e1] bg-white px-4 text-button text-[#0f172a] hover:bg-[#f8fafc] cursor-pointer"
          >
            {autoRefresh ? <Pause size={16} /> : <Play size={16} />}
            {autoRefresh ? "หยุด" : "เล่นต่อ"}
          </button>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#4c1d95] px-4 text-button text-white hover:bg-[#3b0764] cursor-pointer"
          >
            <RefreshCw size={16} />
            รีเฟรช
          </button>
          <Link
            href="/admin/monitor"
            className="inline-flex min-h-[48px] items-center rounded-lg border border-[#cbd5e1] bg-white px-4 text-button text-[#0f172a] hover:bg-[#f8fafc]"
          >
            กราฟเรียลไทม์
          </Link>
          <Link
            href="/admin/data-export"
            className="inline-flex min-h-[48px] items-center rounded-lg border border-[#cbd5e1] bg-white px-4 text-button text-[#0f172a] hover:bg-[#f8fafc]"
          >
            ส่งออกข้อมูล
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="min-h-[48px] rounded-lg border border-[#4c1d95] px-4 text-button text-[#4c1d95] hover:bg-[#f5f3ff] cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </form>
        </div>
      </header>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[#fef2f2] p-4 text-body text-[#991b1b]">
          ✗ โหลดข้อมูล DB Workload ไม่สำเร็จ: {error}
        </p>
      )}

      {loading && !snapshot ? (
        <p className="mt-8 text-body text-[#475569]">กำลังโหลดข้อมูลฐานข้อมูล...</p>
      ) : snapshot ? (
        <>
          <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <p className="text-caption text-[#64748b]">DB Connections</p>
              <p className="mt-1 text-h2 text-[#0f172a]">
                {snapshot.connections.total} / {snapshot.connections.maxConnections}
              </p>
              <p className="mt-1 text-small text-[#475569]">
                active {snapshot.connections.active} · idle {snapshot.connections.idle} · waiting{" "}
                {snapshot.connections.waiting}
              </p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <p className="text-caption text-[#64748b]">App pg.Pool</p>
              <p className="mt-1 text-h2 text-[#0f172a]">
                {snapshot.pool.totalCount} total · {snapshot.pool.idleCount} idle
              </p>
              <p className="mt-1 text-small text-[#475569]">waiting queue: {snapshot.pool.waitingCount}</p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <p className="text-caption text-[#64748b]">Cache Hit Ratio</p>
              <p className="mt-1 text-h2 text-[#047857]">{snapshot.stats.cacheHitRatio.toFixed(2)}%</p>
              <p className="mt-1 text-small text-[#475569]">
                commits: {snapshot.stats.xactCommit.toLocaleString("th-TH")} · rollbacks:{" "}
                {snapshot.stats.xactRollback.toLocaleString("th-TH")}
              </p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <p className="text-caption text-[#64748b]">Database Size</p>
              <p className="mt-1 text-h2 text-[#0f172a]">{formatBytes(snapshot.stats.databaseSizeBytes)}</p>
              <p className="mt-1 text-small text-[#475569]">
                inserts: {snapshot.stats.tupInserted.toLocaleString("th-TH")} · deadlocks: {snapshot.stats.deadlocks}
              </p>
            </div>
          </section>

          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SparklineChart
              title="Connections &amp; App Pool (Live)"
              subtitle={`ล่าสุด ${history.length} จุด (ทุก 3 วินาที)`}
              series={[
                { label: "DB Active", color: "#7c3aed", values: history.map((h) => h.activeConn) },
                { label: "DB Idle", color: "#0ea5e9", values: history.map((h) => h.idleConn) },
                { label: "App Pool Total", color: "#10b981", values: history.map((h) => h.poolTotal) },
                { label: "Pool Waiting", color: "#ef4444", values: history.map((h) => h.poolWaiting) },
              ]}
            />

            <SparklineChart
              title="Throughput (Transactions &amp; Writes / sec)"
              subtitle="อัตราการ commit และเขียนแถวข้อมูลต่อวินาที"
              unit="/s"
              series={[
                { label: "Commits/s", color: "#4c1d95", values: history.map((h) => h.txPerSec) },
                { label: "Row Writes/s", color: "#f59e0b", values: history.map((h) => h.rowsPerSec) },
              ]}
            />
          </section>

          <section className="mt-6 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
            <h2 className="text-h3 text-[#0f172a]">สถิติรายตาราง (pg_stat_user_tables)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-small">
                <thead className="border-b border-[#e2e8f0] text-[#475569]">
                  <tr>
                    <th className="py-2 pr-4">ตาราง</th>
                    <th className="py-2 pr-4 text-right">แถว (est.)</th>
                    <th className="py-2 pr-4 text-right">ขนาด</th>
                    <th className="py-2 pr-4 text-right">Idx Scan</th>
                    <th className="py-2 pr-4 text-right">Seq Scan</th>
                    <th className="py-2 pr-4 text-right">Inserts</th>
                    <th className="py-2 text-right">Updates / Deletes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {snapshot.tables.map((t) => (
                    <tr key={t.tableName}>
                      <td className="py-2 pr-4 font-mono text-[#0f172a]">{t.tableName}</td>
                      <td className="py-2 pr-4 text-right">{t.liveRows.toLocaleString("th-TH")}</td>
                      <td className="py-2 pr-4 text-right">{formatBytes(t.totalBytes)}</td>
                      <td className="py-2 pr-4 text-right text-[#047857]">{t.idxScan.toLocaleString("th-TH")}</td>
                      <td className="py-2 pr-4 text-right text-[#b45309]">{t.seqScan.toLocaleString("th-TH")}</td>
                      <td className="py-2 pr-4 text-right">{t.inserts.toLocaleString("th-TH")}</td>
                      <td className="py-2 text-right">
                        {t.updates.toLocaleString("th-TH")} / {t.deletes.toLocaleString("th-TH")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-6 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
            <h2 className="text-h3 text-[#0f172a]">Query ที่กำลังทำงานอยู่ (pg_stat_activity)</h2>
            {snapshot.activeQueries.length === 0 ? (
              <p className="mt-2 text-caption text-[#64748b]">ไม่มี query ค้างหรือกำลังทำงานอยู่ขณะนี้</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-small">
                  <thead className="border-b border-[#e2e8f0] text-[#475569]">
                    <tr>
                      <th className="py-2 pr-4">PID</th>
                      <th className="py-2 pr-4">State / Wait</th>
                      <th className="py-2 pr-4 text-right">Duration</th>
                      <th className="py-2">Query</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f5f9]">
                    {snapshot.activeQueries.map((q) => (
                      <tr key={q.pid}>
                        <td className="py-2 pr-4 font-mono">{q.pid}</td>
                        <td className="py-2 pr-4">
                          {q.state}
                          {q.waitEvent ? ` (${q.waitEvent})` : ""}
                        </td>
                        <td className="py-2 pr-4 text-right">{q.durationMs} ms</td>
                        <td className="py-2 font-mono text-[#334155]">{q.query}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}
