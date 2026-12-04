import { describe, expect, it } from "vitest";
import WORDS from "@/data/thai-no-break-words.json";
import { WORD_JOINER, joinThaiWords, startThaiWordJoiner } from "@/lib/thaiWordJoin";

const WJ = WORD_JOINER;
const strip = (text: string) => text.split(WJ).join("");
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("joinThaiWords", () => {
  it("glues the client's examples: ตัวเอง, ผู้อื่น, ส่งต่อ", () => {
    expect(joinThaiWords("ตัวเอง")).toBe(`ตัว${WJ}เอง`);
    expect(joinThaiWords("ผู้อื่น")).toBe(`ผู้${WJ}อื่น`);
    expect(joinThaiWords("ส่งต่อ")).toBe(`ส่ง${WJ}ต่อ`);
  });

  it("joins only inside words, leaving breaks between words", () => {
    const out = joinThaiWords("ไม่ควรส่งต่อให้ผู้อื่นก่อนตรวจสอบ");
    expect(out).toBe(`ไม่ควรส่ง${WJ}ต่อให้ผู้${WJ}อื่นก่อนตรวจ${WJ}สอบ`);
    expect(strip(out)).toBe("ไม่ควรส่งต่อให้ผู้อื่นก่อนตรวจสอบ");
  });

  it("keeps ไม่ + verdict words and กลุ่มไลน์ together", () => {
    expect(joinThaiWords("ข่าวนี้ไม่จริง")).toContain(`ไม่${WJ}จริง`);
    expect(joinThaiWords("ข้อมูลไม่ถูกต้อง")).toContain(`ไม่${WJ}ถูก${WJ}ต้อง`);
    expect(joinThaiWords("ส่งในกลุ่มไลน์")).toContain(`กลุ่ม${WJ}ไลน์`);
  });

  it("moves a short word after a space to the next line with the word after it", () => {
    // ที่ (1 visible letter) is glued to the next word, so the break stays at the space
    expect(joinThaiWords("ข้อความ ที่ตรวจสอบแล้ว")).toBe(`ข้อความ ที่${WJ}ตรวจ${WJ}สอบแล้ว`);
    // ที่ + ส่ง is still only 3 letters, so มา is glued too
    expect(joinThaiWords("ข้อความ ที่ส่งมา")).toBe(`ข้อความ ที่${WJ}ส่ง${WJ}มา`);
    // two short words: และ (3) + ที่ (1) reach MIN_LEAD, the next word is free again
    expect(joinThaiWords("ข่าว และที่สำคัญ")).toBe(`ข่าว และ${WJ}ที่สำคัญ`);
    // a long enough first word is left alone
    expect(joinThaiWords("ข่าวดี ข้อมูลใหม่")).toBe("ข่าวดี ข้อมูลใหม่");
    // nothing to glue when the short word ends the phrase
    expect(joinThaiWords("กด ที่ ปุ่ม")).toBe("กด ที่ ปุ่ม");
  });

  it("prefers the longest word", () => {
    expect(joinThaiWords("ผู้สูงอายุ")).toBe(`ผู้${WJ}สูง${WJ}อายุ`);
  });

  it("is idempotent and leaves non-Thai text alone", () => {
    const once = joinThaiWords("เรียนรู้ด้วยตัวเอง");
    expect(joinThaiWords(once)).toBe(once);
    expect(joinThaiWords("Score 120 / 3")).toBe("Score 120 / 3");
  });

  it("word list entries are Thai segments separated by |", () => {
    for (const entry of WORDS as string[]) expect(entry).toMatch(/^[฀-๿]+(\|[฀-๿]+)+$/);
  });
});

describe("startThaiWordJoiner", () => {
  it("joins existing, added and changed text, but not form fields", async () => {
    const root = document.createElement("div");
    root.innerHTML = `<p>แชร์ต่อให้ผู้อื่น</p><textarea>ผู้อื่น</textarea>`;
    document.body.appendChild(root);
    const stop = startThaiWordJoiner(root);

    expect(root.querySelector("p")!.textContent).toBe(`แชร์${WJ}ต่อให้ผู้${WJ}อื่น`);
    expect(root.querySelector("textarea")!.textContent).toBe("ผู้อื่น");

    const added = document.createElement("span");
    added.textContent = "ดูแลตัวเอง";
    root.appendChild(added);
    await flush();
    expect(added.textContent).toBe(`ดูแลตัว${WJ}เอง`);

    root.querySelector("p")!.firstChild!.nodeValue = "ส่งต่อ";
    await flush();
    expect(root.querySelector("p")!.textContent).toBe(`ส่ง${WJ}ต่อ`);

    stop();
    root.remove();
  });
});
