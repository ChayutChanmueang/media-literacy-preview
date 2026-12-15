"use client";

import { useEffect, useState } from "react";
import { adminApi, BUTTON, CARD, INPUT, PRIMARY, thaiTime } from "@/components/admin/adminApi";
import { KEY_MAX_DAYS } from "@/lib/adminData/ops";

/**
 * Create and revoke API keys for scripts and AI agents (docs/software/17).
 * A new key is shown once; the server keeps only its hash.
 */

type Scope = keyof typeof KEY_MAX_DAYS;

interface KeyRow {
  id: string; name: string; scope: Scope; created_by: string; created_at: string;
  expires_at: string; last_used_at: string | null; revoked_at: string | null; expired: boolean;
}

const SCOPE_LABEL: Record<Scope, string> = { read: "อ่านอย่างเดียว", write: "อ่านและแก้ไข" };
const DAY_CHOICES = [1, 7, 14, 30, 90];

export default function ApiKeysPanel({ editor }: { editor: boolean }) {
  const [rows, setRows] = useState<KeyRow[]>([]);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [days, setDays] = useState(30);
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!editor) return;
    let stale = false;
    adminApi<{ rows: KeyRow[] }>("key_list")
      .then((r) => !stale && setRows(r.rows))
      .catch((e) => !stale && setError(e instanceof Error ? e.message : String(e)));
    return () => { stale = true; };
  }, [editor, version]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      const { key } = await adminApi<{ key: string }>("key_create", { name, scope, days });
      setCreated(`ADMIN_API_${scope.toUpperCase()}_KEY=${key}`);
      setName("");
    });

  const revoke = (row: KeyRow) => {
    if (!window.confirm(`ยกเลิก key "${row.name}"? สคริปต์ที่ใช้ key นี้จะเรียกไม่ได้ทันที`)) return;
    run(async () => {
      await adminApi("key_revoke", { id: row.id });
    });
  };

  if (!editor) {
    return <p className={`${CARD} text-body`}>การสร้าง API key ต้องใช้บัญชีที่อยู่ใน ADMIN_EDITOR_EMAILS</p>;
  }

  return (
    <>
      <section className={CARD}>
        <h2 className="text-h3">สร้าง key ใหม่</h2>
        <p className="mt-2 text-caption text-[#475569]">
          ใช้ให้สคริปต์หรือ AI agent ดูและแก้ข้อมูลผ่าน <span className="font-mono">scripts/admin-cli.mjs</span>
        </p>
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-caption">ชื่อ (ใครหรืออะไรจะใช้)</span>
            <input className={INPUT} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น claude-agent" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption">สิทธิ์</span>
            <select
              className={INPUT}
              value={scope}
              onChange={(e) => {
                const next = e.target.value as Scope;
                setScope(next);
                setDays((d) => Math.min(d, KEY_MAX_DAYS[next]));
              }}
            >
              <option value="read">{SCOPE_LABEL.read}</option>
              <option value="write">{SCOPE_LABEL.write}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption">หมดอายุใน</span>
            <select className={INPUT} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {DAY_CHOICES.filter((d) => d <= KEY_MAX_DAYS[scope]).map((d) => <option key={d} value={d}>{d} วัน</option>)}
            </select>
          </label>
          <button type="button" className={PRIMARY} disabled={busy || !name.trim()} onClick={create}>สร้าง key</button>
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-[#fef2f2] px-3 py-2 text-body text-[#991b1b]">✗ {error}</p>}
        {created && (
          <div className="mt-4 flex flex-col gap-2 rounded-xl bg-[#f0fdf4] p-4">
            <p role="status" className="text-body text-[#166534]">
              ✓ สร้างแล้ว คัดลอกบรรทัดนี้ไปใส่ใน <span className="font-mono">.secrets/config/.env.admin-cli</span> ตอนนี้ จะไม่แสดงอีก
            </p>
            <input aria-label="key ที่สร้างใหม่" readOnly className={`${INPUT} w-full font-mono`} value={created} onFocus={(e) => e.target.select()} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON} onClick={() => navigator.clipboard?.writeText(created)}>คัดลอก</button>
              <button type="button" className={BUTTON} onClick={() => setCreated(null)}>เก็บแล้ว ปิด</button>
            </div>
          </div>
        )}
      </section>

      <section className={CARD}>
        <h2 className="text-h3">key ทั้งหมด</h2>
        <ul className="mt-2">
          {rows.map((row) => {
            const state = row.revoked_at ? "ยกเลิกแล้ว" : row.expired ? "หมดอายุ" : "ใช้งานได้";
            return (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] py-2">
                <span className="text-caption">
                  <strong>{row.name}</strong> · {SCOPE_LABEL[row.scope]} · {state} · หมดอายุ {thaiTime(row.expires_at)} · ใช้ล่าสุด{" "}
                  {thaiTime(row.last_used_at)} · สร้างโดย {row.created_by}
                </span>
                {!row.revoked_at && !row.expired && (
                  <button type="button" className={BUTTON} disabled={busy} onClick={() => revoke(row)}>ยกเลิก key</button>
                )}
              </li>
            );
          })}
        </ul>
        {rows.length === 0 && <p className="mt-2 text-caption">ยังไม่มี key</p>}
      </section>
    </>
  );
}
