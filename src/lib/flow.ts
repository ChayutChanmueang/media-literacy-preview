/**
 * Flow mode sequence (US-FLOW-01, ปรับทิศตาม US-CF-07 → video-first)
 *
 * โหมด "เรียนต่อเนื่องอัตโนมัติ (Flow)": **คลิปสั้นนำ → เกม** สลับกันไป
 * แล้วปิดท้ายด้วยแบบทดสอบหลังเรียน (แทนมินิเกม G13 + กระดานคะแนนเดิม):
 *
 *   คลิป(topic-1) → G1 → คลิป(topic-6) → G6 → คลิป(topic-3) → G3 → แบบทดสอบหลังเรียน → Completion → Start Menu
 *
 * Flow ใช้เฉพาะ 3 บทนี้ — **ข้าม G2 (topic-2) และ G5 (topic-5)** (ยังเล่นได้ใน Manual mode)
 * ดู docs/agile/user-stories/US-FLOW-01.md
 */

import { ELDERLY_RESEARCH, RESEARCH_V2, type ResearchTrack } from "./researchTrack.ts"; // with extension: the export edge function (Deno) loads this file

/** ลำดับบทใน Flow mode (แต่ละบท = ดูคลิปก่อน แล้วตามด้วยเกม) */
export const FLOW_SEQUENCE = ["topic-1", "topic-6", "topic-3"] as const;

/** lesson id สังเคราะห์ของเกม G13 (ไม่อยู่ในสาย Flow แล้ว — ยังใช้กับหน้าเกม/กระดานคะแนนที่เปิดตรง) */
export const FLOW_G13_ID = "flow-g13";

/** ด่านปิดท้าย Flow: แบบทดสอบหลังเรียน */
export const FLOW_POST_TEST_ID = "post-test";
export const FLOW_POST_TEST_PATH = "/self-assessment/post";

/** lessonId นี้เป็นด่านเกมในสาย Flow หรือไม่ */
export function isFlowGame(lessonId: string): boolean {
  return (FLOW_SEQUENCE as readonly string[]).includes(lessonId);
}

/**
 * หลังเล่นเกมของ `lessonId` จบใน Flow mode → step ถัดไปที่ต้องไป
 * - ถ้าเป็นบทสุดท้ายในลำดับ (หรือหา index ไม่เจอ) → แบบทดสอบหลังเรียน
 * - มิฉะนั้น → บทถัดไป (จะเริ่มที่ "คลิป" ของบทนั้น)
 */
export function nextFlowLessonAfterGame(lessonId: string): string {
  const idx = (FLOW_SEQUENCE as readonly string[]).indexOf(lessonId);
  if (idx === -1 || idx === FLOW_SEQUENCE.length - 1) return FLOW_POST_TEST_ID;
  return FLOW_SEQUENCE[idx + 1];
}

/**
 * หา flow step แรกที่ยังไม่ผ่าน (อิงดาวที่บันทึกไว้) สำหรับ resume เมื่อกลับเข้ามาเล่นต่อ
 * ถ้าเล่นครบทุกบทแล้ว → เริ่มบทแรก (เล่นทวนได้)
 */
export function firstIncompleteFlowLesson(stars: Record<string, number> = {}): string {
  for (const id of FLOW_SEQUENCE) {
    if (stars[id] === undefined) return id;
  }
  return FLOW_SEQUENCE[0];
}

/**
 * สายแบบลำดับสเตป (FlowStep) — ใช้เมื่อคลิป/เกม/การ์ดหัวข้อเป็นคนละ id กัน (ต่างจาก FLOW_SEQUENCE ที่คลิปกับเกมใช้ id เดียวกัน)
 * เก็บสายที่กำลังเล่นใน progress.flowTrack (ไม่มีค่า/"media-ai" = สายเดิม FLOW_SEQUENCE)
 */
export type FlowTrack = "media-ai" | "online-scam" | ResearchTrack;
export type FlowStep = { kind: "video" | "game" | "section"; id: string };

/**
 * สาย "รู้ทันภัยหลอกลวงออนไลน์" (การ์ดที่ 2 ในหน้าเลือกโหมด, โหมดปกติเท่านั้น)
 *
 *   ละครสั้น EP.1 → G16 คิดก่อนโพสต์ → EP.5 → G15 ลองถาม AI → EP.6 → G17 โล่กันโกง → G19 เรียงผลไม้ → กระดานคะแนน → Completion
 *
 * ด่านสุดท้าย G19 เป็นเกมที่มีกระดานคะแนน: จบเกม → ถามเก็บคะแนน → กระดาน → "กดเพื่อเสร็จสิ้น" ไป /lessons/complete
 * (finishFunGame ใน src/lib/funGameFinish.ts) — เหมาะเพราะเป็นด่านสุดท้ายพอดี ไม่ข้ามบทที่เหลือ (ดู 08 ข้อ 4.3)
 */
export const SCAM_FLOW_STEPS: readonly FlowStep[] = [
  { kind: "video", id: "drama-ep-1" },
  { kind: "game", id: "g16" },
  { kind: "video", id: "drama-ep-5" },
  { kind: "game", id: "g15" },
  { kind: "video", id: "drama-ep-6" },
  { kind: "game", id: "g17" },
  { kind: "game", id: "g19" },
];

/**
 * สาย `/?code=research` (เหมือนเวอร์ชัน 0.32.5, US-CF-61; เข้าอัตโนมัติจาก /lessons หลังแบบประเมินก่อนเรียน) — **ไม่มีคลิป**: เล่นเป็นกลุ่มในวงประชุม
 * ผู้นำกิจกรรมเปิดคลิป/เนื้อหาบนจอใหญ่ให้ดูพร้อมกัน การ์ดหัวข้อ (section) จึงแค่บอกว่าเข้าหัวข้อใหม่ แล้วรอให้กด "ต่อไป" เอง
 *
 *   การ์ด "รู้ทันสื่อ รู้ทันเอไอ" → G16 คิดก่อนโพสต์ → G3 เอไอหรือของจริง → G15 ลองถาม AI
 *   → การ์ด "รู้ทันภัยหลอกลวงออนไลน์" → G1 เกมจริงหรือมั่ว → G6 เกมจำลองแชทไลน์ → G13 ต่อไอติม
 *   → (ถามเก็บคะแนน/กระดานคะแนน) → แบบประเมินหลังเรียน → Completion
 *
 * หลัง G13 finishFunGame พาไปแบบประเมินหลังเรียน (ถ้ายังไม่เคยทำ) ก่อนหน้าจบ
 */
export const RESEARCH_FLOW_STEPS: readonly FlowStep[] = [
  { kind: "section", id: "section-media-ai" },
  { kind: "game", id: "g16" },
  { kind: "game", id: "topic-3" },
  { kind: "game", id: "g15" },
  { kind: "section", id: "section-online-scam" },
  { kind: "game", id: "topic-1" },
  { kind: "game", id: "topic-6" },
  { kind: "game", id: FLOW_G13_ID },
];

/**
 * สาย `/?code=elderly_research_v1` — เหมือนสายข้างบนแต่ไม่มี G13 (US-CF-56): หลัง G6 หน้าเกมพาไปแบบประเมินหลังเรียน
 * และไม่มีการ์ด "รู้ทันภัยหลอกลวงออนไลน์" (US-CF-67): หลัง G15 ไป G1 ทันที
 * โจทย์ของแต่ละเกมในสายนี้กำหนดไว้ใน researchGames.ts
 */
export const ELDERLY_FLOW_STEPS: readonly FlowStep[] = [
  { kind: "section", id: "section-media-ai" },
  { kind: "game", id: "g16" },
  { kind: "game", id: "topic-3" },
  { kind: "game", id: "g15" },
  { kind: "game", id: "topic-1" },
  { kind: "game", id: "topic-6" },
];

/** การ์ดหัวข้อ (หน้า /lessons/<id>/section) — PLACEHOLDER: ข้อความยังไม่ใช่ฉบับจริง */
export const SECTION_CARDS: Record<
  string,
  { title: string; continueCooldownMs: number; elderlyCooldownMs?: number; showWaitLabel?: boolean; elderlyShowWaitLabel?: boolean }
> = {
  "section-media-ai": {
    title: "รู้ทันสื่อ รู้ทันเอไอ",
    continueCooldownMs: 5000,
    elderlyCooldownMs: 10_000, // US-CF-68 (เดิม 60 วินาที ใน US-CF-66)
    elderlyShowWaitLabel: true,
  },
  "section-online-scam": {
    title: "รู้ทันภัยหลอกลวงออนไลน์",
    continueCooldownMs: 60_000,
    showWaitLabel: true,
  },
};

/** เวลารอของปุ่ม "ต่อไป" บนการ์ดหัวข้อ — สาย elderly_research_v1 ใช้ elderlyCooldownMs ถ้ามี (US-CF-66, US-CF-68) */
export function sectionCooldownMs(sectionId: string, track: ResearchTrack | null): number | undefined {
  const card = SECTION_CARDS[sectionId];
  return (track === ELDERLY_RESEARCH ? card?.elderlyCooldownMs : undefined) ?? card?.continueCooldownMs;
}

const STEPS_BY_TRACK: Record<Exclude<FlowTrack, "media-ai">, readonly FlowStep[]> = {
  "online-scam": SCAM_FLOW_STEPS,
  research: RESEARCH_FLOW_STEPS,
  [ELDERLY_RESEARCH]: ELDERLY_FLOW_STEPS,
  // research_v2 plays exactly what ?code=research plays (US-CF-69); only its pre/post test screen differs
  [RESEARCH_V2]: RESEARCH_FLOW_STEPS,
};

/** สายนี้เดินตามลำดับสเตป (ไม่ใช่สายเดิม FLOW_SEQUENCE) หรือไม่ */
export function isStepTrack(track: FlowTrack | undefined): track is Exclude<FlowTrack, "media-ai"> {
  return Boolean(track && track in STEPS_BY_TRACK);
}

/** สเตปถัดไปในสาย `track` หลังจบ `kind:id` — null เมื่อเป็นสเตปสุดท้ายหรือไม่อยู่ในสายนี้ */
export function nextFlowStep(track: FlowTrack, kind: FlowStep["kind"], id: string): FlowStep | null {
  const steps = isStepTrack(track) ? STEPS_BY_TRACK[track] : [];
  const idx = steps.findIndex((s) => s.kind === kind && s.id === id);
  if (idx === -1 || idx === steps.length - 1) return null;
  return steps[idx + 1];
}

/** path ของสเตป */
export function flowStepPath(step: FlowStep): string {
  return `/lessons/${step.id}/${step.kind}`;
}

/**
 * จุด resume ของสายโหมดวิจัย (อิงดาวของเกม): เกมแรกที่ยังไม่มีดาว — ถ้าเกมนั้นเป็นเกมแรกของหัวข้อ เริ่มที่การ์ดหัวข้อแทน
 * G13 ไม่บันทึกดาว จึงนับว่าผ่านเมื่อ `g13Done` (ทำแบบประเมินหลังเรียนแล้ว)
 * ผ่านครบแล้ว → null
 */
export function firstIncompleteResearchStep(
  track: ResearchTrack,
  stars: Record<string, number> = {},
  g13Done = false,
): FlowStep | null {
  const steps = STEPS_BY_TRACK[track];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.kind !== "game") continue;
    const done = step.id === FLOW_G13_ID ? g13Done : stars[step.id] !== undefined;
    if (!done) return steps[i - 1]?.kind === "section" ? steps[i - 1] : step;
  }
  return null;
}

/** เลขเกมในสาย elderly_research_v1 เริ่มที่ 1 ไม่นับการ์ดหัวข้อ (US-CF-55) — undefined เมื่อเกมไม่อยู่ในสาย */
export function elderlyGameNumber(lessonId: string): number | undefined {
  const index = ELDERLY_FLOW_STEPS.filter((s) => s.kind === "game").findIndex((s) => s.id === lessonId);
  return index === -1 ? undefined : index + 1;
}

/** หน้าแบบประเมินก่อนเรียน (โหมดวิจัย) */
export const RESEARCH_PRE_TEST_PATH = "/self-assessment/pre";

/**
 * โหมดวิจัย: กลับเข้ามาที่ /lessons (หน้าแรก/ลิงก์ LINE/รีเฟรช ล้วนพามาที่นี่) แล้วต้องไปไหนต่อ
 * - ยังไม่ส่งแบบประเมินก่อนเรียน → กลับไปทำก่อน (เดิมข้ามไปเกมเลยถ้าออกกลางแบบประเมิน — ข้อมูลวิจัยหาย)
 * - เล่นเกมสุดท้ายจบแล้ว (currentStep = "post-test", ค้างที่กระดานคะแนนของ G13, หรือสาย elderly_research_v1 มีดาวครบทุกเกม)
 *   แต่ยังไม่ส่งแบบประเมินหลังเรียน → แบบประเมินหลังเรียน
 * - ส่งแบบประเมินหลังเรียนแล้วแต่ยังไม่ผ่านหน้าจบ → หน้าจบคอร์ส
 * - นอกนั้น → resume สเตปที่ค้างในสาย (firstIncompleteResearchStep); ผ่านหน้าจบแล้วกลับมา → เริ่มใหม่ที่สเตปแรก (เล่นทวนได้)
 */
export function researchResumeTarget(
  track: ResearchTrack,
  progress: { stars?: Record<string, number>; currentStep?: string; currentLessonId?: string } | null | undefined,
  done: { pre: boolean; post: boolean },
): { path: string; step: FlowStep | null } {
  if (!done.pre) return { path: RESEARCH_PRE_TEST_PATH, step: null };
  const finishedLastGame =
    progress?.currentStep === "post-test" ||
    (progress?.currentStep === "leaderboard" && progress?.currentLessonId === FLOW_G13_ID);
  if (finishedLastGame) return { path: done.post ? "/lessons/complete" : FLOW_POST_TEST_PATH, step: null };
  const incomplete = firstIncompleteResearchStep(track, progress?.stars, done.post);
  if (!incomplete && !done.post) return { path: FLOW_POST_TEST_PATH, step: null };
  const step = incomplete ?? STEPS_BY_TRACK[track][0];
  return { path: flowStepPath(step), step };
}
