// Builds src/data/thai-no-break-words.json — Thai compound words in the app's text that the browser could split
// across two lines (e.g. "ผู้ | อื่น", "ตัว | เอง", "ส่ง | ต่อ"). src/lib/thaiWordJoin.ts glues them at runtime.
//
// Browsers break Thai lines at ICU dictionary word boundaries. ICU's dictionary is small and splits many
// real words (ตรวจ|สอบ, หน่วย|งาน, ลูก|หลาน…). Node uses the same ICU, so Intl.Segmenter shows where
// Chrome may break. This script segments every Thai string in src/ (not tests, not comment lines) and keeps
// each run of 2–5 ICU segments that together form one word in a full Thai dictionary, plus EXTRA_WORDS.
//
// Dictionary: PyThaiNLP words_th.txt (CC0-1.0, ~62k words). Get it with:
//   pip install pythainlp
//   python -c "import pythainlp.corpus as c, os; print(os.path.join(os.path.dirname(c.__file__), 'words_th.txt'))"
//
// Usage (re-run after adding or changing Thai text):
//   node scripts/content/build-thai-no-break-words.mjs <path/to/words_th.txt>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(SRC, "data", "thai-no-break-words.json");
const MAX_SEGMENTS = 5;

// Terms used in this app that the dictionary lacks but should not be split across lines.
const EXTRA_WORDS = [
  "รู้ทันสื่อ", "จุดสังเกต", "ข่าวปลอม", "แชร์ต่อ", "โอนเงิน", "ดูดเงิน", "ข้อมูลส่วนตัว", "แหล่งอ้างอิง",
  "แจ้งเตือน", "เรียบเนียน", "ลิงก์ย่อ", "กระดานคะแนน", "เลขบัญชี", "บัญชีธนาคาร", "แอปธนาคาร",
  "บริษัทขนส่ง", "พัสดุตกค้าง", "คืนภาษี", "ยื่นภาษี", "จ่ายบิล", "ค่าไฟ", "แสงเงา", "ป้ายทะเบียน",
  "เกียรติบัตร", "ละครสั้น", "ละครชุด", "วัยเก๋า", "ตำรวจไซเบอร์", "ภัยออนไลน์", "คิวอาร์โค้ด",
  "หลักประกันสุขภาพ", "กรมควบคุมโรค", "ควบคุมโรค", "น้ำมะนาว", "ขีดกลาง", "ยืนยันตัวตน",
  "โหมดอิสระ", "ฝึกเล่น", "ลากนิ้ว", "เอไอ",
  // ไม่ + คำบอกสภาพ/คำตัดสิน (ไม่จริง, ไม่ถูกต้อง…) — ไม่ + กริยาทั่วไป (ไม่ได้, ไม่ควร) ตัดได้ตามปกติ
  "ไม่จริง", "ไม่ถูกต้อง", "ไม่ถูก", "ไม่แน่ใจ", "ไม่ชัดเจน", "ไม่ชัด", "ไม่ปลอดภัย", "ไม่น่าเชื่อถือ",
  "ไม่สอดคล้อง", "ไม่ครบ", "ไม่สำเร็จ", "ไม่ตรง", "ไม่สมจริง", "ไม่เหมาะ", "ไม่เหมาะสม", "ไม่จำเป็น",
  "ไม่สะดวก", "ไม่คุ้น", "ไม่คุ้นเคย", "ไม่พร้อม", "ไม่สม่ำเสมอ", "ไม่ปกติ", "ไม่เป็นธรรมชาติ",
  "กลุ่มไลน์", "ไลน์กลุ่ม", "กลุ่มครอบครัว", "กลุ่มลับ",
];

const dictPath = process.argv[2];
if (!dictPath) {
  console.error("Usage: node scripts/content/build-thai-no-break-words.mjs <path/to/words_th.txt>");
  process.exit(1);
}
const dictionary = new Set(fs.readFileSync(dictPath, "utf8").split(/\r?\n/).filter(Boolean));
const segmenter = new Intl.Segmenter("th", { granularity: "word" });
const segment = (text) => [...segmenter.segment(text)].map((s) => s.segment);

const found = new Map(); // word -> "ตัว|เอง"
const extras = new Set(EXTRA_WORDS);
const isComment = (line) => /^\s*(\/\/|\/\*|\*|\{\/\*)/.test(line);

function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "tests") scan(full);
      continue;
    }
    if (!/\.(jsx?|tsx?|json)$/.test(entry.name) || full === OUT) continue;
    for (const line of fs.readFileSync(full, "utf8").split("\n")) {
      if (isComment(line)) continue;
      for (const run of line.match(/[฀-๿]+/g) ?? []) {
        const parts = segment(run);
        for (let i = 0; i < parts.length; i++) {
          for (let n = 2; n <= MAX_SEGMENTS && i + n <= parts.length; n++) {
            const word = parts.slice(i, i + n).join("");
            if (dictionary.has(word) || extras.has(word)) found.set(word, parts.slice(i, i + n).join("|"));
          }
        }
      }
    }
  }
}

scan(SRC);
// Extras not found inside a longer text run (e.g. at a string edge) still count when ICU splits them.
for (const word of extras) {
  const parts = segment(word);
  if (parts.length > 1 && !found.has(word)) found.set(word, parts.join("|"));
}

const words = [...found.values()].sort((a, b) => a.replace(/\|/g, "").localeCompare(b.replace(/\|/g, ""), "th"));
fs.writeFileSync(OUT, `${JSON.stringify(words, null, 0).replace(/","/g, '",\n"').replace(/^\[/, "[\n").replace(/\]$/, "\n]")}\n`);
console.log(`${words.length} words → ${path.relative(ROOT, OUT)}`);
