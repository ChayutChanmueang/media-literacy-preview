/**
 * เวลารอที่เหลือของการ์ดหัวข้อ (US-CF-66): จำเวลาสิ้นสุดไว้ในเครื่อง refresh หรือปิดแล้วเปิดใหม่จึงนับต่อ ไม่เริ่มใหม่
 * เก็บแยกตาม session; `clearSectionWait` เรียกตอนผ่านการ์ดแล้ว เพื่อให้รอบเล่นทวนรอใหม่
 */
const keyOf = (sessionId: string, sectionId: string) => `naplab_ml_section_wait:${sessionId}:${sectionId}`;

export function sectionWaitRemainingMs(sessionId: string, sectionId: string, totalMs: number): number {
  try {
    const key = keyOf(sessionId, sectionId);
    const saved = Number(localStorage.getItem(key));
    if (saved > 0) return Math.min(totalMs, Math.max(0, saved - Date.now())); // min: นาฬิกาเครื่องถูกถอยหลัง
    localStorage.setItem(key, String(Date.now() + totalMs));
  } catch {
    // storage ใช้ไม่ได้ → รอเต็มเวลา
  }
  return totalMs;
}

export function clearSectionWait(sessionId: string, sectionId: string): void {
  try {
    localStorage.removeItem(keyOf(sessionId, sectionId));
  } catch {
    // ไม่มีอะไรต้องลบ
  }
}
