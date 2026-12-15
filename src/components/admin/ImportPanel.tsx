"use client";

import { useState } from "react";
import { adminApi, BUTTON, CARD, INPUT, PRIMARY } from "@/components/admin/adminApi";
import { buildChunks, parseManifest, type Manifest } from "@/lib/adminData/bundle";

/**
 * Upload an export folder, check it (real inserts, rolled back), then import it in one transaction.
 * Existing rows are never overwritten (docs/software/16).
 */

interface RunResult {
  status: "dry_run_ok" | "committed" | "failed";
  message?: string;
  tables?: { table: string; rows: number; new: number; existing: number }[];
}

const CONFIRM_WORD = "นำเข้า";

export default function ImportPanel({ editor }: { editor: boolean }) {
  const [bundle, setBundle] = useState<{ importId: string; manifest: Manifest } | null>(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");

  async function step(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  const upload = (fileList: FileList) =>
    step(async () => {
      setBundle(null);
      setResult(null);
      setConfirm("");
      const files = new Map<string, File>([...fileList].map((f) => [f.name, f]));
      const manifestFile = files.get("manifest.json");
      if (!manifestFile) throw new Error("ต้องเลือก manifest.json พร้อมไฟล์ .ndjson ทั้งหมดในโฟลเดอร์ export");
      const manifest = parseManifest(await manifestFile.text());
      const contents = new Map<string, string>();
      for (const table of Object.keys(manifest.tables)) {
        const file = files.get(`${table}.ndjson`);
        if (file) contents.set(file.name, await file.text());
      }
      const chunks = buildChunks(manifest, contents);
      const importId = crypto.randomUUID();
      for (const [i, chunk] of chunks.entries()) {
        setProgress(`อัปโหลด ${i + 1} / ${chunks.length}`);
        await adminApi("import_stage", { import_id: importId, ...chunk });
      }
      setBundle({ importId, manifest });
      setProgress("กำลังตรวจ…");
      setResult(await adminApi<RunResult>("import_run", { import_id: importId, commit: false, manifest }));
    });

  const commit = () =>
    step(async () => {
      if (!bundle) return;
      setProgress("กำลังนำเข้า อย่าปิดหน้านี้…");
      const r = await adminApi<RunResult>("import_run", { import_id: bundle.importId, commit: true, manifest: bundle.manifest });
      setResult(r);
      if (r.status === "committed") setBundle(null);
    });

  const discard = () =>
    step(async () => {
      if (!bundle) return;
      await adminApi("import_discard", { import_id: bundle.importId });
      setBundle(null);
      setResult(null);
    });

  if (!editor) {
    return <p className={`${CARD} text-body`}>บัญชีนี้ดูข้อมูลได้อย่างเดียว การนำเข้าต้องใช้บัญชีที่อยู่ใน ADMIN_EDITOR_EMAILS</p>;
  }

  const newRows = result?.tables?.reduce((sum, t) => sum + t.new, 0) ?? 0;

  return (
    <>
      <section className={CARD}>
        <h2 className="text-h3">1) เลือกไฟล์ export</h2>
        <p className="mt-2 text-caption text-[#475569]">
          เลือกทุกไฟล์ในโฟลเดอร์ที่ได้จาก <span className="font-mono">cloud-to-camt.cjs export</span> (manifest.json และ *.ndjson)
          ระบบจะอัปโหลดแล้วตรวจให้ทันที การตรวจไม่เขียนข้อมูลถาวร
        </p>
        <input
          type="file" multiple accept=".json,.ndjson" aria-label="ไฟล์ export" disabled={busy}
          className="mt-3 min-h-[48px] w-full text-caption"
          onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ""; }}
        />
        {progress && <p role="status" className="mt-2 text-body">{progress}</p>}
        {error && <p role="alert" className="mt-2 rounded-lg bg-[#fef2f2] px-3 py-2 text-body text-[#991b1b]">✗ {error}</p>}
      </section>

      {result && (
        <section className={CARD}>
          <h2 className="text-h3">
            {result.status === "committed" ? "✓ นำเข้าสำเร็จ" : result.status === "dry_run_ok" ? "2) ผลการตรวจ: ✓ ผ่าน" : "✗ ไม่ผ่าน ไม่มีข้อมูลถูกเขียน"}
          </h2>
          {result.message && <p className="mt-2 break-words text-body text-[#991b1b]">{result.message}</p>}
          {result.tables && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-caption">
                <thead><tr><th className="p-2">ตาราง</th><th className="p-2">ในไฟล์</th><th className="p-2">แถวใหม่</th><th className="p-2">มีอยู่แล้ว</th></tr></thead>
                <tbody>
                  {result.tables.map((t) => (
                    <tr key={t.table} className="border-t border-[#e2e8f0]">
                      <td className="p-2 font-mono">{t.table}</td><td className="p-2">{t.rows}</td><td className="p-2">{t.new}</td><td className="p-2">{t.existing}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {bundle && (
        <section className={CARD}>
          {result?.status === "dry_run_ok" && (
            <>
              <h2 className="text-h3">3) นำเข้าจริง</h2>
              <p className="mt-2 text-body">จะเพิ่ม {newRows.toLocaleString("th-TH")} แถว แถวเดิมไม่ถูกแก้ การนำเข้าย้อนกลับจากหน้านี้ไม่ได้ สำรองฐานข้อมูลก่อน</p>
              <label className="mt-3 flex flex-col gap-1">
                <span className="text-caption">พิมพ์คำว่า “{CONFIRM_WORD}” เพื่อยืนยัน</span>
                <input className={INPUT} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
            </>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {result?.status === "dry_run_ok" && (
              <button type="button" className={PRIMARY} disabled={busy || confirm.trim() !== CONFIRM_WORD} onClick={commit}>นำเข้าจริง</button>
            )}
            <button type="button" className={BUTTON} disabled={busy} onClick={discard}>ยกเลิกและลบไฟล์ที่อัปโหลด</button>
          </div>
        </section>
      )}
    </>
  );
}
