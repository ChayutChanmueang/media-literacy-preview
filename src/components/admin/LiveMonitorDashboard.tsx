"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Pause, Play, RefreshCw } from "lucide-react";
import { signOut } from "@/app/admin/actions";
import type {
  MonitorAppModeFilter,
  MonitorSnapshot,
  MonitorWindowMinutes,
} from "@/lib/adminMonitor";
import type { AppMode } from "@/services/progressService";

interface LiveMonitorDashboardProps {
  mode: AppMode;
  email: string;
}

const WINDOW_OPTIONS: Array<{ value: MonitorWindowMinutes; label: string }> = [
  { value: 15, label: "15 นาที" },
  { value: 60, label: "1 ชั่วโมง" },
  { value: 360, label: "6 ชั่วโมง" },
  { value: 1440, label: "24 ชั่วโมง" },
];

const MODE_OPTIONS: Array<{ value: MonitorAppModeFilter; label: string }> = [
  { value: "all", label: "ทุกโหมด" },
  { value: "research", label: "research" },
  { value: "normal", label: "normal" },
];

const POLL_MS = 5000;

export default function LiveMonitorDashboard({ mode, email }: LiveMonitorDashboardProps) {
  const [windowMinutes, setWindowMinutes] = useState<MonitorWindowMinutes>(60);
  const [appMode, setAppMode] = useState<MonitorAppModeFilter>("all");
  const [cohortCode, setCohortCode] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [snapshot, setSnapshot] = useState<MonitorSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSnapshot = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const params = new URLSearchParams({
          windowMinutes: String(windowMinutes),
          appMode,
        });
        if (cohortCode.trim()) params.set("cohortCode", cohortCode.trim());
        const res = await fetch(`/api/admin/monitor?${params.toString()}`, {
          cache: "no-store",
          signal,
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          setError(body.error ?? `HTTP ${res.status}`);
          return;
        }
        const data = (await res.json()) as MonitorSnapshot;
        setSnapshot(data);
        setError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      } finally {
        setLoading(false);
      }
    },
    [windowMinutes, appMode, cohortCode],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadSnapshot(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadSnapshot]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void loadSnapshot();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadSnapshot]);

  const maxTimelineEvents = useMemo(() => {
    if (!snapshot?.timeline.length) return 1;
    return Math.max(1, ...snapshot.timeline.map((t) => Math.max(t.events, t.sessions)));
  }, [snapshot]);

  const maxTopEvent = useMemo(() => {
    if (!snapshot?.topEvents.length) return 1;
    return Math.max(1, ...snapshot.topEvents.map((e) => e.count));
  }, [snapshot]);

  const lastUpdatedText = useMemo(() => {
    if (!snapshot?.generatedAt) return "-";
    return new Date(snapshot.generatedAt).toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }, [snapshot]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-[#0f172a]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8f0] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-[#4c1d95]" aria-hidden="true" />
            <h1 className="text-h2">ติดตามการเข้าใช้งานแบบเรียลไทม์</h1>
            <span className="rounded-full border border-[#7c3aed] bg-[#ede9fe] px-3 py-0.5 text-small text-[#4c1d95]">
              ENV: {mode}
            </span>
          </div>
          <p className="mt-1 text-caption text-[#475569]">
            ผู้ใช้งาน: {email} • อัปเดตล่าสุด: {lastUpdatedText} •{" "}
            {autoRefresh ? "รีเฟรชอัตโนมัติทุก 5 วินาที" : "หยุดชั่วคราว"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/db-workload"
            className="inline-flex min-h-[48px] items-center rounded-lg border border-[#cbd5e1] bg-white px-4 text-button text-[#0f172a] hover:bg-[#f8fafc]"
          >
            DB Workload
          </Link>
          <Link
            href="/admin/data-export"
            className="inline-flex min-h-[48px] items-center rounded-lg border border-[#cbd5e1] bg-white px-4 text-button text-[#0f172a] hover:bg-[#f8fafc]"
          >
            หน้าส่งออกข้อมูล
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

      <section className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1">
          <span className="text-small text-[#475569]">ช่วงเวลาย้อนหลัง</span>
          <select
            value={windowMinutes}
            onChange={(e) => setWindowMinutes(Number(e.target.value) as MonitorWindowMinutes)}
            className="min-h-[48px] rounded-lg border border-[#cbd5e1] bg-white px-3 text-body"
          >
            {WINDOW_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-small text-[#475569]">โหมด</span>
          <select
            value={appMode}
            onChange={(e) => setAppMode(e.target.value as MonitorAppModeFilter)}
            className="min-h-[48px] rounded-lg border border-[#cbd5e1] bg-white px-3 text-body"
          >
            {MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-small text-[#475569]">Cohort Code (ถ้ามี)</span>
          <input
            type="text"
            value={cohortCode}
            onChange={(e) => setCohortCode(e.target.value)}
            placeholder="เช่น research"
            className="min-h-[48px] rounded-lg border border-[#cbd5e1] px-3 text-body"
          />
        </label>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#cbd5e1] bg-white px-4 text-button text-[#0f172a] hover:bg-[#f8fafc] cursor-pointer"
          >
            {autoRefresh ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            <span>{autoRefresh ? "หยุดชั่วคราว" : "เปิดอัตโนมัติ"}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#4c1d95] px-4 text-button text-white hover:bg-[#3b0764] cursor-pointer"
          >
            <RefreshCw size={18} aria-hidden="true" />
            <span>รีเฟรช</span>
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-body text-red-800">
          โหลดข้อมูลไม่สำเร็จ: {error}
        </div>
      )}

      {loading && !snapshot ? (
        <p className="mt-8 text-body text-[#475569]">กำลังโหลดข้อมูล...</p>
      ) : snapshot ? (
        <>
          <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
              <p className="text-small text-[#475569]">Sessions ในช่วงเวลา</p>
              <p className="mt-1 text-h1 text-[#4c1d95]">{snapshot.summary.totalSessions}</p>
              <p className="mt-1 text-small text-[#64748b]">
                research: {snapshot.summary.researchSessions} • normal: {snapshot.summary.normalSessions}
              </p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
              <p className="text-small text-[#475569]">ลงทะเบียนครบ (PDPA)</p>
              <p className="mt-1 text-h1 text-[#0f766e]">{snapshot.summary.registeredSessions}</p>
              <p className="mt-1 text-small text-[#64748b]">ยืนยันยินยอมแล้ว</p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
              <p className="text-small text-[#475569]">Action Logs</p>
              <p className="mt-1 text-h1 text-[#0369a1]">{snapshot.summary.totalEvents}</p>
              <p className="mt-1 text-small text-[#64748b]">events ทั้งหมดในช่วงเวลา</p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
              <p className="text-small text-[#475569]">Self-Assessment (Pre / Post)</p>
              <p className="mt-1 text-h1 text-[#7c3aed]">
                {snapshot.summary.preAssessments} / {snapshot.summary.postAssessments}
              </p>
              <p className="mt-1 text-small text-[#64748b]">ส่งแบบประเมินสำเร็จ</p>
            </div>
          </section>

          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <h2 className="text-h3">กราฟปริมาณการใช้งานตามเวลา (ทีละ {snapshot.bucketMinutes} นาที)</h2>
              <p className="mt-1 text-small text-[#64748b]">แท่งสีม่วง = Events • แท่งสีเขียว = Sessions</p>
              {snapshot.timeline.length === 0 ? (
                <p className="mt-6 text-body text-[#64748b]">ยังไม่มีข้อมูลในช่วงเวลานี้</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${Math.max(360, snapshot.timeline.length * 44)} 190`}
                    className="h-48 w-full min-w-[360px]"
                    role="img"
                    aria-label="กราฟปริมาณการใช้งานตามเวลา"
                  >
                    {snapshot.timeline.map((pt, i) => {
                      const x = 16 + i * 44;
                      const evH = Math.round((pt.events / maxTimelineEvents) * 120);
                      const sessH = Math.round((pt.sessions / maxTimelineEvents) * 120);
                      return (
                        <g key={`${pt.bucketLabel}-${i}`}>
                          <rect x={x} y={140 - evH} width={14} height={evH} rx={3} fill="#7c3aed" />
                          <rect x={x + 16} y={140 - sessH} width={14} height={sessH} rx={3} fill="#0d9488" />
                          <text
                            x={x + 15}
                            y={162}
                            textAnchor="middle"
                            fill="#475569"
                            fontSize="10"
                            data-type-exempt="svg-chart-label"
                          >
                            {pt.bucketLabel}
                          </text>
                          <text
                            x={x + 7}
                            y={135 - evH}
                            textAnchor="middle"
                            fill="#4c1d95"
                            fontSize="10"
                            data-type-exempt="svg-chart-label"
                          >
                            {pt.events > 0 ? pt.events : ""}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <h2 className="text-h3">กราฟความถี่ Event สูงสุด (Top 8)</h2>
              {snapshot.topEvents.length === 0 ? (
                <p className="mt-6 text-body text-[#64748b]">ยังไม่มี Event ในช่วงเวลานี้</p>
              ) : (
                <div className="mt-4 flex flex-col gap-3">
                  {snapshot.topEvents.map((item) => {
                    const pct = Math.max(4, Math.round((item.count / maxTopEvent) * 100));
                    return (
                      <div key={item.eventName} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-small">
                          <span className="truncate font-mono text-[#0f172a]">{item.eventName}</span>
                          <span className="text-[#4c1d95]">{item.count}</span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                          <div className="h-full rounded-full bg-[#0d9488]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
              <h2 className="text-h3">แยกตาม Mode / Cohort</h2>
              {snapshot.cohorts.length === 0 ? (
                <p className="mt-4 text-body text-[#64748b]">ไม่มีข้อมูล</p>
              ) : (
                <table className="mt-3 w-full text-left text-small">
                  <thead>
                    <tr className="border-b border-[#e2e8f0] text-[#475569]">
                      <th className="py-2">Mode</th>
                      <th className="py-2">Cohort</th>
                      <th className="py-2 text-right">Sessions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.cohorts.map((row) => (
                      <tr key={`${row.appMode}-${row.cohortCode}`} className="border-b border-[#f1f5f9]">
                        <td className="py-2">{row.appMode}</td>
                        <td className="py-2 font-mono">{row.cohortCode}</td>
                        <td className="py-2 text-right">{row.sessions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm lg:col-span-2">
              <h2 className="text-h3">Event ล่าสุด (12 รายการ)</h2>
              {snapshot.recentEvents.length === 0 ? (
                <p className="mt-4 text-body text-[#64748b]">ยังไม่มี Event</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-small">
                    <thead>
                      <tr className="border-b border-[#e2e8f0] text-[#475569]">
                        <th className="py-2 pr-3">เวลา (ไทย)</th>
                        <th className="py-2 pr-3">Event</th>
                        <th className="py-2 pr-3">หน้า</th>
                        <th className="py-2 pr-3">Mode</th>
                        <th className="py-2">Session</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.recentEvents.map((ev) => (
                        <tr key={ev.id} className="border-b border-[#f1f5f9]">
                          <td className="py-2 pr-3 whitespace-nowrap">{ev.createdAt}</td>
                          <td className="py-2 pr-3 font-mono">{ev.eventName}</td>
                          <td className="py-2 pr-3">{ev.pageUrl ?? "-"}</td>
                          <td className="py-2 pr-3">
                            {ev.appMode ?? "-"}
                            {ev.cohortCode ? ` (${ev.cohortCode})` : ""}
                          </td>
                          <td className="py-2 font-mono">{ev.sessionId ? ev.sessionId.slice(0, 8) : "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}
