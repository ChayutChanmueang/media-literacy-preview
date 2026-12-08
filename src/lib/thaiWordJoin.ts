import WORDS from "@/data/thai-no-break-words.json";

/**
 * Thai line-break fixes for rendered text, applied by putting an invisible U+2060 WORD JOINER (no break
 * allowed here) at chosen points. Only rendered DOM text is changed — source strings, TTS text and saved
 * data stay clean.
 *
 * 1. Compound words stay on one line (ผู้อื่น, ตัวเอง, ส่งต่อ, ไม่ถูกต้อง, กลุ่มไลน์…). Browsers break Thai at
 *    ICU dictionary boundaries, and that dictionary splits many real words ("ผู้ | อื่น"). Words come from
 *    src/data/thai-no-break-words.json (built by scripts/content/build-thai-no-break-words.mjs).
 * 2. A short word right after a space moves to the next line with the word after it, instead of sitting
 *    alone at the end of a line ("… ที่ | ตรวจสอบ" → "ที่ตรวจสอบ" wraps together). After each space we glue
 *    words until the phrase start is MIN_LEAD visible letters wide. Needs Intl.Segmenter (same ICU
 *    boundaries the browser breaks at); skipped where it is missing.
 */
export const WORD_JOINER = "⁠";

/** Visible letters (Thai vowel/tone marks above or below don't count) a phrase start must reach. */
export const MIN_LEAD = 4;
/** How far after a space to look; longer leads are never glued anyway. */
const LEAD_WINDOW = 30;

// Longest first: the regex alternation takes the first word that matches at a position.
const SPLIT_WORDS = [...(WORDS as string[])].sort((a, b) => b.length - a.length);
/** word -> offsets inside it where a joiner goes, e.g. "ผู้อื่น" -> [3] */
const CUTS_IN_WORD = new Map(
  SPLIT_WORDS.map((entry) => {
    const offsets: number[] = [];
    let at = 0;
    for (const part of entry.split("|").slice(0, -1)) offsets.push((at += part.length));
    return [entry.replace(/\|/g, ""), offsets];
  }),
);
const WORD_PATTERN = new RegExp(SPLIT_WORDS.map((w) => w.replace(/\|/g, "")).join("|"), "g");
const HAS_THAI = /[฀-๿]{2}/;
const THAI_WORD = /^[฀-๿]+$/;
const PHRASE_START = / (?=[฀-๿])/g;
const NON_SPACING = /[ัิ-ฺ็-๎]/g;

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("th", { granularity: "word" }) : null;

const visibleLength = (word: string) => word.replace(NON_SPACING, "").length;

function addWordCuts(text: string, cuts: Set<number>) {
  for (const match of text.matchAll(WORD_PATTERN)) {
    for (const offset of CUTS_IN_WORD.get(match[0]) ?? []) cuts.add(match.index + offset);
  }
}

function addLeadCuts(text: string, cuts: Set<number>) {
  if (!segmenter) return;
  for (const space of text.matchAll(PHRASE_START)) {
    const start = space.index + 1;
    let lead = 0;
    let end = start;
    for (const { segment } of segmenter.segment(text.slice(start, start + LEAD_WINDOW))) {
      if (!THAI_WORD.test(segment)) break; // space, punctuation, Latin… ends the phrase start
      if (end > start) cuts.add(end); // glue this word to the short lead before it
      lead += visibleLength(segment);
      end += segment.length;
      if (lead >= MIN_LEAD) break;
    }
  }
}

/** Returns `text` with word joiners where Thai lines must not break. Safe to run more than once. */
export function joinThaiWords(text: string): string {
  if (!HAS_THAI.test(text) || text.includes(WORD_JOINER)) return text;
  const cuts = new Set<number>();
  addWordCuts(text, cuts);
  addLeadCuts(text, cuts);
  if (cuts.size === 0) return text;
  let out = "";
  let from = 0;
  for (const at of [...cuts].sort((a, b) => a - b)) {
    out += text.slice(from, at) + WORD_JOINER;
    from = at;
  }
  return out + text.slice(from);
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE"]);

function shouldSkip(node: Node): boolean {
  const parent = node.parentElement;
  return !parent || SKIP_TAGS.has(parent.tagName) || parent.isContentEditable;
}

function joinTextNode(node: Text) {
  if (shouldSkip(node)) return;
  const value = node.nodeValue ?? "";
  const joined = joinThaiWords(value);
  // Only write when something changed, so our own write doesn't loop through the observer.
  if (joined !== value) node.nodeValue = joined;
}

function joinTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    joinTextNode(root as Text);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) joinTextNode(node as Text);
}

/**
 * Applies joinThaiWords to all text under `root` now and whenever React adds or changes text later.
 * Returns a function that stops watching.
 */
export function startThaiWordJoiner(root: Node): () => void {
  joinTree(root);
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") joinTextNode(mutation.target as Text);
      else mutation.addedNodes.forEach(joinTree);
    }
  });
  observer.observe(root, { childList: true, characterData: true, subtree: true });
  return () => observer.disconnect();
}
