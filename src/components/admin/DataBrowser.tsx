"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, BUTTON, CARD, INPUT, PRIMARY, thaiTime } from "@/components/admin/adminApi";

/** Browse sessions, apply the fixed edits, and undo them (docs/software/16). */

interface Cohort { cohort_code: string | null; sessions: number; registered: number; pre: number; post: number; last_at: string }
interface SessionRow {
  id: string; created_at: string; age_range: string; selected_district: string | null; selected_sub_district: string | null;
  cohort_code: string | null; has_pre: boolean; has_post: boolean;
}
interface Detail {
  session: (SessionRow & { app_mode: string; user_agent: string | null }) | null;
  submissions: { phase: string; item_set: string; submitted_at: string; answered: number; mean: number }[];
  lessons: { lesson_id: string; video_completed_at: string | null; game_completed_at: string | null }[];
  players: Player[];
  event_count: number;
  recent_events: { event_name: string; page_url: string | null; created_at: string }[];
}
interface Player { id: string; gid: string; name: string; score: number; created_at: string }
interface HistoryRow { id: string; created_at: string; actor: string; action: string; reason: string; detail: Record<string, unknown>; changed: number; undone_at: string | null }
interface EditResult { status: string; changed: number; missing: number }

const PAGE_SIZE = 50;
const ALL = "__all__";
const NONE = "__none__";

/** The picked days as the API's range: Thai time, `to` included. */
export function dayRange(from: string, to: string): { from?: string; to?: string } {
  const start = (day: string) => new Date(`${day}T00:00:00+07:00`);
  return {
    ...(from ? { from: start(from).toISOString() } : {}),
    ...(to ? { to: new Date(start(to).getTime() + 24 * 3600_000).toISOString() } : {}),
  };
}
const ACTION_LABEL: Record<string, string> = {
  set_cohort: "เปลี่ยน cohort", edit_session: "แก้ข้อมูลผู้เล่น", rename_player: "แก้ชื่อบนกระดานคะแนน", undo: "ย้อนกลับ", import: "นำเข้าข้อมูล",
  key_create: "สร้าง API key", key_revoke: "ยกเลิก API key",
};
const UNDO_TEXT: Record<string, string> = {
  ok: "✓ ย้อนกลับแล้ว",
  conflict: "✗ ย้อนไม่ได้ เพราะข้อมูลถูกแก้อีกครั้งหลังจากรายการนี้",
  already_undone: "รายการนี้ถูกย้อนไปแล้ว",
  not_undoable: "รายการนี้ย้อนไม่ได้",
};

type Tab = "sessions" | "players" | "history";

export default function DataBrowser({ editor }: { editor: boolean }) {
  const [tab, setTab] = useState<Tab>("sessions");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const report = useCallback((ok: boolean, text: string) => setMessage({ ok, text }), []);
  const fail = useCallback((error: unknown) => report(false, `✗ ${error instanceof Error ? error.message : String(error)}`), [report]);

  return (
    <>
      <div role="tablist" className="flex flex-wrap gap-2">
        {([["sessions", "ผู้เล่น (session)"], ["players", "กระดานคะแนน"], ["history", "ประวัติการแก้"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setMessage(null); }} className={tab === id ? PRIMARY : BUTTON}>
            {label}
          </button>
        ))}
      </div>
      {message && (
        <p role="status" className={`rounded-lg px-3 py-2 text-body ${message.ok ? "bg-[#f0fdf4] text-[#166534]" : "bg-[#fef2f2] text-[#991b1b]"}`}>
          {message.text}
        </p>
      )}
      {tab === "sessions" && <Sessions editor={editor} report={report} fail={fail} />}
      {tab === "players" && <Players editor={editor} report={report} fail={fail} />}
      {tab === "history" && <History editor={editor} report={report} fail={fail} />}
    </>
  );
}

interface PanelProps { editor: boolean; report: (ok: boolean, text: string) => void; fail: (error: unknown) => void }

const editMessage = (r: EditResult) =>
  r.status === "no_change" ? "ไม่มีอะไรเปลี่ยน (ค่าเดิมตรงกันอยู่แล้ว)" : `✓ แก้แล้ว ${r.changed} รายการ ย้อนกลับได้ในแท็บ "ประวัติการแก้"`;

function Sessions({ editor, report, fail }: PanelProps) {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [cohort, setCohort] = useState(ALL);
  const [idPrefix, setIdPrefix] = useState("");
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ total: number; rows: SessionRow[] } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [newCohort, setNewCohort] = useState("");
  const [reason, setReason] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    adminApi<{ cohorts: Cohort[] }>("overview").then((r) => setCohorts(r.cohorts)).catch(fail);
  }, [version, fail]);

  useEffect(() => {
    let stale = false;
    const filter = cohort === ALL ? {} : { cohort: cohort === NONE ? null : cohort };
    const prefix = /^[0-9a-fA-F-]{1,36}$/.test(idPrefix.trim()) ? { id_prefix: idPrefix.trim() } : {};
    adminApi<{ total: number; rows: SessionRow[] }>("search", { ...filter, ...prefix, ...dayRange(fromDay, toDay), limit: PAGE_SIZE, offset: page * PAGE_SIZE })
      .then((r) => !stale && setResult(r))
      .catch(fail);
    return () => { stale = true; };
  }, [cohort, idPrefix, fromDay, toDay, page, version, fail]);

  // A selection never survives a filter change: you only edit rows you can see.
  const resetView = () => { setPage(0); setSelected(new Set()); };
  const filtered = cohort !== ALL || idPrefix !== "" || fromDay !== "" || toDay !== "";
  const clearFilters = () => { setCohort(ALL); setIdPrefix(""); setFromDay(""); setToDay(""); resetView(); };

  async function applyCohort() {
    try {
      const r = await adminApi<EditResult>("edit", {
        kind: "set_cohort", ids: [...selected], reason, values: { cohort_code: newCohort.trim() || null },
      });
      report(true, editMessage(r));
      setSelected(new Set());
      setVersion((v) => v + 1);
    } catch (error) {
      fail(error);
    }
  }

  const rows = result?.rows ?? [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const pages = Math.max(1, Math.ceil((result?.total ?? 0) / PAGE_SIZE));

  return (
    <>
      <section className={CARD}>
        <h2 className="text-h3">สรุปตาม cohort</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-caption">
            <thead><tr><th className="p-2">cohort</th><th className="p-2">session</th><th className="p-2">ลงทะเบียน</th><th className="p-2">ก่อนเรียน</th><th className="p-2">หลังเรียน</th><th className="p-2">ล่าสุด</th></tr></thead>
            <tbody>
              {cohorts.map((c) => (
                <tr key={c.cohort_code ?? NONE} className="border-t border-[#e2e8f0]">
                  <td className="p-2">{c.cohort_code ?? "(ไม่มี)"}</td><td className="p-2">{c.sessions}</td><td className="p-2">{c.registered}</td>
                  <td className="p-2">{c.pre}</td><td className="p-2">{c.post}</td><td className="p-2">{thaiTime(c.last_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={CARD}>
        <h2 className="text-h3">ตัวกรอง</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-caption">cohort</span>
            <select aria-label="กรองตาม cohort" className={INPUT} value={cohort} onChange={(e) => { setCohort(e.target.value); resetView(); }}>
              <option value={ALL}>ทุก cohort</option>
              {cohorts.map((c) => <option key={c.cohort_code ?? NONE} value={c.cohort_code ?? NONE}>{c.cohort_code ?? "(ไม่มี cohort)"} ({c.sessions})</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption">วันกิจกรรม ตั้งแต่</span>
            <input
              type="date" className={INPUT} value={fromDay} max={toDay || undefined}
              // Picking a start day shows that one day; change the end day for a range.
              onChange={(e) => { setFromDay(e.target.value); if (!toDay || toDay < e.target.value) setToDay(e.target.value); resetView(); }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption">ถึง</span>
            <input type="date" className={INPUT} value={toDay} min={fromDay || undefined} onChange={(e) => { setToDay(e.target.value); resetView(); }} />
          </label>
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
            <span className="text-caption">session id</span>
            <input aria-label="ค้นหาด้วยต้น session id" placeholder="ต้น session id" className={`${INPUT} w-full font-mono`} value={idPrefix} onChange={(e) => { setIdPrefix(e.target.value); resetView(); }} />
          </label>
          <button type="button" className={BUTTON} disabled={!filtered} onClick={clearFilters}>ล้างตัวกรอง</button>
        </div>
        <p className="mt-2 text-caption text-[#475569]">พบ {result?.total ?? "…"} session</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-caption">
            <thead>
              <tr>
                {editor && (
                  <th className="p-2">
                    <input type="checkbox" aria-label="เลือกทั้งหน้า" className="h-6 w-6 accent-[#4c1d95]" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))} />
                  </th>
                )}
                <th className="p-2">session</th><th className="p-2">เวลา</th><th className="p-2">อายุ</th><th className="p-2">พื้นที่</th><th className="p-2">cohort</th><th className="p-2">ก่อน/หลัง</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[#e2e8f0]">
                  {editor && (
                    <td className="p-2">
                      <input
                        type="checkbox" aria-label={`เลือก ${r.id.slice(0, 8)}`} className="h-6 w-6 accent-[#4c1d95]" checked={selected.has(r.id)}
                        onChange={() => setSelected((s) => { const n = new Set(s); if (!n.delete(r.id)) n.add(r.id); return n; })}
                      />
                    </td>
                  )}
                  <td className="p-2"><button type="button" className="min-h-[48px] font-mono text-[#4c1d95] underline" onClick={() => setOpenId(r.id)}>{r.id.slice(0, 8)}</button></td>
                  <td className="p-2">{thaiTime(r.created_at)}</td>
                  <td className="p-2">{r.age_range}</td>
                  <td className="p-2">{[r.selected_district, r.selected_sub_district].filter(Boolean).join(" / ") || "-"}</td>
                  <td className="p-2">{r.cohort_code ?? "-"}</td>
                  <td className="p-2">{r.has_pre ? "✓" : "✗"} / {r.has_post ? "✓" : "✗"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" className={BUTTON} disabled={page === 0} onClick={() => { setPage(page - 1); setSelected(new Set()); }}>ก่อนหน้า</button>
          <span className="text-caption">หน้า {page + 1} / {pages}</span>
          <button type="button" className={BUTTON} disabled={page + 1 >= pages} onClick={() => { setPage(page + 1); setSelected(new Set()); }}>ถัดไป</button>
        </div>

        {editor && selected.size > 0 && (
          <div className="mt-4 flex flex-col gap-2 rounded-xl bg-[#f5f3ff] p-4">
            <p className="text-body">เปลี่ยน cohort ของ {selected.size} session ที่เลือก</p>
            <input aria-label="cohort ใหม่" placeholder="cohort ใหม่ (เว้นว่าง = ไม่มี cohort)" className={INPUT} maxLength={64} value={newCohort} onChange={(e) => setNewCohort(e.target.value)} />
            <input aria-label="เหตุผล" placeholder="เหตุผล (จำเป็น)" className={INPUT} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="button" className={PRIMARY} disabled={!reason.trim()} onClick={applyCohort}>บันทึก</button>
          </div>
        )}
      </section>

      {openId && <SessionDetail key={`${openId}-${version}`} id={openId} editor={editor} report={report} fail={fail} onClose={() => setOpenId(null)} onSaved={() => setVersion((v) => v + 1)} />}
    </>
  );
}

function SessionDetail({ id, editor, report, fail, onClose, onSaved }: PanelProps & { id: string; onClose: () => void; onSaved: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState({ age_range: "", selected_district: "", selected_sub_district: "" });
  const [reason, setReason] = useState("");

  useEffect(() => {
    adminApi<Detail>("session", { session_id: id })
      .then((d) => {
        setDetail(d);
        setForm({ age_range: d.session?.age_range ?? "", selected_district: d.session?.selected_district ?? "", selected_sub_district: d.session?.selected_sub_district ?? "" });
      })
      .catch(fail);
  }, [id, fail]);

  async function save() {
    try {
      const r = await adminApi<EditResult>("edit", {
        kind: "edit_session", ids: [id], reason,
        values: {
          age_range: form.age_range.trim(),
          selected_district: form.selected_district.trim() || null,
          selected_sub_district: form.selected_sub_district.trim() || null,
        },
      });
      report(true, editMessage(r));
      onSaved();
    } catch (error) {
      fail(error);
    }
  }

  const field = (key: keyof typeof form, label: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-caption">{label}</span>
      <input className={INPUT} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <section className={CARD} aria-label="รายละเอียด session">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-h3">รายละเอียด</h2>
        <button type="button" className={BUTTON} onClick={onClose}>ปิด</button>
      </div>
      <p className="mt-1 break-all font-mono text-caption">{id}</p>
      {!detail ? <p className="text-body">กำลังโหลด…</p> : (
        <>
          <p className="mt-2 text-caption">
            cohort {detail.session?.cohort_code ?? "-"} · โหมด {detail.session?.app_mode} · {detail.event_count} events
          </p>
          <h3 className="mt-4 text-body-lg">แบบประเมิน</h3>
          {detail.submissions.length === 0 ? <p className="text-caption">ไม่มี</p> : detail.submissions.map((s) => (
            <p key={`${s.phase}-${s.submitted_at}`} className="text-caption">{s.phase} ({s.item_set}) ตอบ {s.answered} ข้อ เฉลี่ย {s.mean} · {thaiTime(s.submitted_at)}</p>
          ))}
          <h3 className="mt-4 text-body-lg">บทเรียน</h3>
          {detail.lessons.length === 0 ? <p className="text-caption">ไม่มี</p> : detail.lessons.map((l) => (
            <p key={l.lesson_id} className="text-caption">{l.lesson_id}: วิดีโอ {thaiTime(l.video_completed_at)} · เกม {thaiTime(l.game_completed_at)}</p>
          ))}
          <h3 className="mt-4 text-body-lg">เหตุการณ์ล่าสุด</h3>
          <ul className="max-h-60 overflow-y-auto">
            {detail.recent_events.map((e, i) => <li key={i} className="text-caption">{thaiTime(e.created_at)} {e.event_name}</li>)}
          </ul>
          {editor && (
            <div className="mt-4 flex flex-col gap-2 rounded-xl bg-[#f5f3ff] p-4">
              <p className="text-body">แก้ข้อมูลที่ผู้เล่นกรอก</p>
              {field("age_range", "ช่วงอายุ")}
              {field("selected_district", "อำเภอ")}
              {field("selected_sub_district", "ตำบล")}
              <input aria-label="เหตุผลที่แก้" placeholder="เหตุผล (จำเป็น)" className={INPUT} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
              <button type="button" className={PRIMARY} disabled={!reason.trim() || !form.age_range.trim()} onClick={save}>บันทึก</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Players({ editor, report, fail }: PanelProps) {
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Player[]>([]);
  const [editing, setEditing] = useState<{ id: string; name: string; reason: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    adminApi<{ rows: Player[] }>("players", { name }).then((r) => !stale && setRows(r.rows)).catch(fail);
    return () => { stale = true; };
  }, [name, version, fail]);

  async function rename() {
    if (!editing) return;
    try {
      report(true, editMessage(await adminApi<EditResult>("edit", { kind: "rename_player", ids: [editing.id], reason: editing.reason, values: { name: editing.name } })));
      setEditing(null);
      setVersion((v) => v + 1);
    } catch (error) {
      fail(error);
    }
  }

  return (
    <section className={CARD}>
      <input aria-label="ค้นหาชื่อผู้เล่น" placeholder="ค้นหาชื่อ" className={`${INPUT} w-full`} maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
      <ul className="mt-2">
        {rows.map((p) => (
          <li key={p.id} className="border-t border-[#e2e8f0] py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption">{p.name} · {p.gid} · {p.score} คะแนน · {thaiTime(p.created_at)}</span>
              {editor && <button type="button" className={BUTTON} onClick={() => setEditing({ id: p.id, name: p.name, reason: "" })}>แก้ชื่อ</button>}
            </div>
            {editing?.id === p.id && (
              <div className="mt-2 flex flex-col gap-2 rounded-xl bg-[#f5f3ff] p-4">
                <input aria-label="ชื่อใหม่" className={INPUT} maxLength={30} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                <input aria-label="เหตุผลที่แก้ชื่อ" placeholder="เหตุผล (จำเป็น)" className={INPUT} maxLength={200} value={editing.reason} onChange={(e) => setEditing({ ...editing, reason: e.target.value })} />
                <button type="button" className={PRIMARY} disabled={!editing.name.trim() || !editing.reason.trim()} onClick={rename}>บันทึก</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="mt-2 text-caption">ไม่พบ</p>}
    </section>
  );
}

function History({ editor, report, fail }: PanelProps) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    adminApi<{ rows: HistoryRow[] }>("history").then((r) => setRows(r.rows)).catch(fail);
  }, [version, fail]);

  async function undo(id: string) {
    try {
      const r = await adminApi<{ status: string }>("undo", { audit_id: id });
      report(r.status === "ok", UNDO_TEXT[r.status] ?? r.status);
      setVersion((v) => v + 1);
    } catch (error) {
      fail(error);
    }
  }

  return (
    <section className={CARD}>
      <ul>
        {rows.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] py-2">
            <span className="text-caption">
              {thaiTime(h.created_at)} · {h.actor} · {ACTION_LABEL[h.action] ?? h.action}
              {h.changed > 0 && ` ${h.changed} รายการ`}
              {h.reason && ` · ${h.reason}`}
              {h.undone_at && " · (ย้อนแล้ว)"}
            </span>
            {editor && h.changed > 0 && !h.undone_at && <button type="button" className={BUTTON} onClick={() => undo(h.id)}>ย้อนกลับ</button>}
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="text-caption">ยังไม่มีการแก้ข้อมูล</p>}
    </section>
  );
}
