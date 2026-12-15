import type { AdminOp } from "@/lib/adminData/ops";

const ERROR_TEXT: Record<string, string> = {
  not_an_editor: "บัญชีนี้ดูข้อมูลได้อย่างเดียว (ต้องเพิ่มอีเมลใน ADMIN_EDITOR_EMAILS)",
  forbidden: "บัญชีนี้ไม่มีสิทธิ์",
  invalid_request: "คำขอไม่ถูกต้อง ตรวจค่าที่กรอก",
  admin_schema_missing: "ฐานข้อมูลยังไม่ได้ติดตั้งเครื่องมือ admin (docs/sql/admin-data.sql)",
  query_failed: "ฐานข้อมูลตอบกลับด้วยข้อผิดพลาด",
};

export async function adminApi<T>(op: AdminOp, input: object = {}): Promise<T> {
  const response = await fetch("/api/admin/data", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, ...input }),
  });
  if (response.status === 401) {
    window.location.href = `/admin/login?next=${window.location.pathname}`;
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const text = ERROR_TEXT[body?.error as string] ?? `เรียกเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ${response.status})`;
    throw new Error(body?.message ? `${text}: ${body.message}` : text);
  }
  return body as T;
}

export const BUTTON = "min-h-[48px] rounded-lg border border-[#4c1d95] px-4 text-button text-[#4c1d95] hover:bg-[#f5f3ff] disabled:cursor-not-allowed disabled:border-[#94a3b8] disabled:text-[#64748b]";
export const PRIMARY = "min-h-[48px] rounded-lg bg-[#4c1d95] px-4 text-button text-white hover:bg-[#3b0764] disabled:cursor-not-allowed disabled:bg-[#94a3b8]";
export const INPUT = "min-h-[48px] min-w-0 rounded-lg border border-[#94a3b8] bg-white px-3 text-caption";
export const CARD = "rounded-2xl bg-white p-6 shadow-sm";

export const thaiTime = (value: string | null) =>
  value ? new Date(value).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }) : "-";
