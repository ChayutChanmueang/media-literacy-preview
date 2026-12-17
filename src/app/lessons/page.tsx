"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { progressService, type UserProgress } from "@/services/progressService";
import { loggingService } from "@/services/loggingService";
import { SCAM_FLOW_STEPS, firstIncompleteFlowLesson, flowStepPath, researchResumeTarget } from "@/lib/flow";
import { selfAssessmentService } from "@/services/selfAssessmentService";
import { useIsClient } from "@/lib/useIsClient";
import CustomScrollArea from "@/components/CustomScrollArea";
import LeaderboardGamePicker from "@/components/LeaderboardGamePicker";
import Press3D from "@/components/Press3D";
import { Bot, Music, PlayCircle, ShieldAlert } from "lucide-react";
import { ON_YELLOW_SHADOW, OWN_ROW } from "@/components/LeaderboardRows";
import { PAGE_SCROLL_TRACK_CLASS, SCROLL_THUMB_CLASS } from "@/lib/scrollbarStyles";
import { getFreeModeVideoIds, getVideoByLessonId, type VideoCategory } from "@/lib/videos";

// Figma node 3347:15420 "เลือกโหมด1" — การ์ดเลือกโหมด 352×256 (คลิกได้ทั้งใบ ไม่มีปุ่มยืนยันแยก):
// ภาพซ้าย (ห่างขอบ 20) · ชื่อโหมด + คำอธิบาย กึ่งกลางแนวตั้ง (คอลัมน์ 148) · ลูกศรฟ้า 44px มุมขวาล่าง (ห่างขอบ 20)
// The image slot keeps Figma's size and crop (art = the image's box inside the slot, as % of the slot) and
// shrinks with its aspect ratio on narrow phones, so the text column never has to re-wrap.
// การ์ดเตี้ยลงจาก Figma (256 → ~136) ให้วางได้ 3 ใบ: ภาพสูง MODE_ART_MAX_H โดยคงสัดส่วนและการครอปเดิม,
// ข้อความกว้างเต็มที่เหลือ (ไม่มีลูกศร — ทั้งการ์ดเป็นปุ่ม), ทุกใบสูงเท่ากัน (grid auto-rows-fr)
const MODE_ART_MAX_H = 80;
/** widest art at MODE_ART_MAX_H (the books: 80 × 132/152 ≈ 70) */
const MODE_ART_COL_W = 70;
// Figma "image 27": 132×152 slot, image at (−1.5%, 5.2%) sized 103% × 89.6%
const STORY_MODE_ART = {
  src: "/images/mode-selection/story_mode_books.png",
  width: 600,
  height: 601,
  slotW: 132,
  slotH: 152,
  left: -1.5,
  top: 5.2,
  w: 103,
  h: 89.6,
};
function ModeCard({
  name,
  body,
  art,
  onClick,
}: {
  /** ชื่อโหมดแบ่งเป็นกลุ่มคำ — ตัดบรรทัดได้เฉพาะระหว่างกลุ่ม (ตัวตัดคำไทยของเบราว์เซอร์ตัด "เอ|ไอ", "หลอก|ลวง") */
  name: string[];
  /** ขึ้นบรรทัดใหม่เองตามความกว้างคอลัมน์ข้อความ */
  body: string;
  art: {
    src: string;
    /** source image size (px) — for next/image */
    width: number;
    height: number;
    /** Figma slot size (px) */
    slotW: number;
    slotH: number;
    /** image box inside the slot, % of the slot (Figma's crop) */
    left: number;
    top: number;
    w: number;
    h: number;
  };
  onClick: () => void;
}) {
  return (
    // h-full on the face (last span): the 3 cards sit in a grid with equal rows, so every card takes the tallest height
    <Press3D
      onClick={onClick}
      className="h-full w-full max-w-[352px] [&>span:last-child]:h-full"
      baseRadius="rounded-[20px]"
      depth={2}
    >
      {/* min-h, not h: if the text ever needs more room the card grows, never clips */}
      <div className="flex h-full min-h-[128px] items-center gap-[16px] rounded-[20px] border-2 border-solid border-[#D9D9D9] bg-white py-[16px] pl-[16px] pr-[14px]">
        {/* every card gets the same art column width, so the text starts at the same x on all of them */}
        <div className="flex shrink-0 justify-center" style={{ width: MODE_ART_COL_W }} aria-hidden="true">
          <div
            className="relative shrink-0 overflow-hidden"
            style={{ width: (MODE_ART_MAX_H * art.slotW) / art.slotH, aspectRatio: `${art.slotW} / ${art.slotH}` }}
          >
            <Image
              src={art.src}
              alt=""
              width={art.width}
              height={art.height}
              sizes={`${Math.round((art.slotW * art.w) / 100)}px`}
              className="absolute max-w-none"
              style={{ left: `${art.left}%`, top: `${art.top}%`, width: `${art.w}%`, height: `${art.h}%` }}
            />
          </div>
        </div>
        <div className="min-w-0 flex-1 text-[#4B4B4B]">
          {/* จอแคบมาก (<375) ใช้ h3 ไม่ให้ชื่อยาว ๆ แตกเป็นคำละบรรทัด */}
          <p className="text-h3 min-[375px]:text-h2">
            {name.map((part, i) => (
              <React.Fragment key={part}>
                {i > 0 && <wbr />}
                <span className="whitespace-nowrap">{part}</span>
              </React.Fragment>
            ))}
          </p>
          <p className="text-body">{body}</p>
        </div>
      </div>
    </Press3D>
  );
}

// Figma node "อิสระ" (หมวดหมู่) — การ์ดหมวดหมู่แถวเดียว ไอคอน+ชื่อ (Component 30/31/32)
// fallbackIcons: ลองทีละรูปเมื่อรูปก่อนหน้าโหลดไม่ได้ (เช่น ภาพปกคลิป → ภาพปก YouTube → ไอคอนวิดีโอกลาง)
function CategoryCard({
  icon,
  fallbackIcons,
  label,
  onClick,
}: {
  icon: string;
  fallbackIcons?: string[];
  label: string;
  onClick: () => void;
}) {
  const candidates = [icon, ...(fallbackIcons ?? [])];
  const [iconIndex, setIconIndex] = useState(0);
  const src = candidates[Math.min(iconIndex, candidates.length - 1)];
  return (
    <Press3D onClick={onClick} className="w-full" baseRadius="rounded-[24px]">
      {/* min-h, not h: some labels (video titles) run longer than the short category names this card was designed around */}
      <div className="flex min-h-[96px] items-center gap-[28px] rounded-[24px] border-2 border-solid border-[#D9D9D9] bg-white py-[8px] pl-[20px] pr-[18px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          aria-hidden="true"
          className="size-[60px] shrink-0 rounded-[12px] object-cover"
          onError={() => setIconIndex((i) => (i < candidates.length - 1 ? i + 1 : i))}
        />
        <p className="min-w-0 flex-1 text-h3 text-[#4B4B4B]">{label}</p>
      </div>
    </Press3D>
  );
}

// Figma node "Component 29" — ปุ่มย้อนกลับรอง ตัวเล็ก กึ่งกลาง ตัวอักษรสีเทา (ไม่ใช่ Button3D หลักสีฟ้า)
function BackPillButton({ onClick }: { onClick: () => void }) {
  return (
    <Press3D onClick={onClick} className="mx-auto w-fit min-w-[172px]" baseRadius="rounded-[20px]">
      <div className="flex h-[56px] items-center justify-center rounded-[20px] border-2 border-solid border-[#D9D9D9] bg-white px-[24px]">
        <span className="text-button text-[#A5A5A5]">ย้อนกลับ</span>
      </div>
    </Press3D>
  );
}

const CATEGORIES = [
  { id: "learning", icon: "/assets/icons/edu-game.png", label: "เกมเพื่อการเรียนรู้" },
  { id: "fun", icon: "/assets/icons/fun-game.png", label: "เกมสนุก ฝึกสมอง" },
  { id: "video", icon: "/images/lessons/category-video.png", label: "วิดีโอ" },
] as const;

// เกมสนุก (นอกสาย Flow) — G13 + G18–G20K (เดิม prototype GP7–GP9) เปิดเฉพาะโหมดอิสระ
// ปิด G20 ชั่วคราว ใช้ G20K (ไม่มีลูกศรแรงโยน เล็งด้วยจุดวิถีโยน) เป็นรุ่นหลัก "ผักบุ้งลอยฟ้า" แทน
const FUN_GAMES = [
  { id: "flow-g13", icon: "/assets/icons/g13-ice-cream.jpg", label: "ต่อไอติมฝึกสมอง" },
  { id: "g18", icon: "/assets/icons/g18-simon.png", label: "จำให้ขึ้นใจ" },
  { id: "g19", icon: "/assets/icons/g19-fruit-match.png", label: "เรียงผลไม้" },
  // { id: "g20", icon: "/assets/icons/g20-veggie-tross.png", label: "ผักบุ้งลอยฟ้า" },
  { id: "g20k", icon: "/assets/icons/g20-veggie-tross.png", label: "ผักบุ้งลอยฟ้า" },
];

// Figma node "เกมเพื่อการเรียนรู้" — mockup มี 3 แถว (แถวสุดท้ายซ้ำข้อความแถวแรกในต้นฉบับ ดูเป็น
// placeholder พลาด) ใช้ 3 เกมที่มีอยู่จริงในสาย Flow แทน (G2/G5 ยังเล่นได้จาก /dev/games เท่านั้น)
// + G15–G17 (เดิม prototype GP3/GP4/GP6) เปิดเฉพาะโหมดอิสระ ไม่อยู่ในสาย Flow/โหมดวิจัย
const LEARNING_GAMES = [
  { id: "topic-1", icon: "/assets/icons/g1-right-o-wrong.jpg", label: "เกมจริงหรือมั่ว" },
  { id: "topic-6", icon: "/assets/icons/g6-line-sim.jpg", label: "เกมจำลองแชทไลน์" },
  { id: "topic-3", icon: "/assets/icons/g3-ai-o-fake.jpg", label: "เอไอ หรือ ของจริง" },
  { id: "g15", icon: "/assets/icons/g15-ask-ai.png", label: "ลองถาม เอไอ" },
  { id: "g16", icon: "/assets/icons/g16-posting.png", label: "คิดก่อนโพสต์" },
  { id: "g17", icon: "/assets/icons/g17-breaker.png", label: "โล่กันโกง" },
];

// รายการวิดีโอ — ดึงจาก videos.json แหล่งเดียวกับหน้าคลิปจริง ไม่พิมพ์ชื่อซ้ำเอง กันข้อมูลสองที่ไม่ตรงกัน
// ภาพปกต่อคลิป: field "thumbnail" ใน videos.json → ภาพปกจาก YouTube → ไอคอนกล้องเดียวกับหมวด "วิดีโอ"
// บทที่ตั้ง skip (ยังไม่มีคลิปจริง) ไม่แสดงในรายการ เพราะกดเข้าไปจะข้ามไปเกมทันที
const VIDEO_FALLBACK_ICON = "/images/lessons/category-video.png";
const VIDEO_CARD_NO_CATEGORY = { bg: "#EDEDED", edge: "#C4C4C4" };
const VIDEOS = getFreeModeVideoIds()
  .map((lessonId) => getVideoByLessonId(lessonId))
  .filter((video) => !video.skip)
  .map((video) => {
    // ภาพปกของคลิปเอง (videos.json → YouTube) ก่อน แล้วถอยไปไอคอนวิดีโอกลางเมื่อไม่มี/โหลดไม่ได้
    const [icon = VIDEO_FALLBACK_ICON, ...rest] = video.thumbnailUrls;
    const fallbackIcons = video.thumbnailUrls.length ? [...rest, VIDEO_FALLBACK_ICON] : [];
    // ป้าย + สีการ์ดตามหมวด (videos.json → videoCategories); คลิปที่ไม่มีหมวดใช้ lessonNum + สีเทา
    const category = video.category ?? { id: "", label: video.lessonNum, ...VIDEO_CARD_NO_CATEGORY };
    return { id: video.lessonId, icon, fallbackIcons, label: video.clipIntro, category };
  });

// การ์ดวิดีโอ (ตามภาพอ้างอิงหน้า "เกมพัฒนาสมอง"): พื้นสีพาสเทลตามหมวด · ชื่อมุมบนซ้าย · ป้ายหมวดมุมล่างซ้าย
// · ภาพปกชิดขวาจางเข้าหาสีพื้น — ขอบล่างใช้สีเข้มของสีพื้น (Press3D) แทนเงาเทา

// ไอคอนในป้ายตามหมวด (id ใน videos.json → videoCategories) — หมวดใหม่ที่ไม่มีในนี้ใช้ไอคอนเล่นวิดีโอ
function VideoTagIcon({ category }: { category: string }) {
  const props = { size: 18, "aria-hidden": true, className: "shrink-0" } as const;
  if (category === "music-video") return <Music {...props} />;
  if (category === "media-ai") return <Bot {...props} />;
  if (category === "online-scam") return <ShieldAlert {...props} />;
  return <PlayCircle {...props} />;
}

function VideoCard({
  icon,
  fallbackIcons,
  label,
  category,
  onClick,
}: {
  icon: string;
  fallbackIcons?: string[];
  label: string;
  category: VideoCategory;
  onClick: () => void;
}) {
  const candidates = [icon, ...(fallbackIcons ?? [])];
  const [iconIndex, setIconIndex] = useState(0);
  const src = candidates[Math.min(iconIndex, candidates.length - 1)];
  const isFallbackIcon = src === VIDEO_FALLBACK_ICON;
  // ภาพปกอัตโนมัติจาก YouTube (hqdefault 4:3) — ภาพเองจาก field "thumbnail" ใช้ object-cover ปกติ
  const isYoutubeThumb = src.startsWith("https://i.ytimg.com/");
  const color = category;
  return (
    <Press3D onClick={onClick} className="w-full" baseRadius="rounded-[24px]" baseColor={color.edge}>
      <div
        // ความสูงคงที่ = ชื่อ 3 บรรทัด (text-h3 32px × 3) + ช่องไฟ 12 + ป้าย 30 (caption 26 + py 2×2) + padding 16×2 = 170
        className="relative h-[170px] overflow-hidden rounded-[24px]"
        style={{ backgroundColor: color.bg }}
      >
        {/* ภาพปกชิดขอบขวา/บน/ล่างของการ์ด (มุมโค้งตามการ์ด) กว้าง 36% จางจากซ้ายเข้าหาสีพื้นตามภาพอ้างอิง
            ช่วงจาง = 40% แรกของภาพ (~45px บนจอ 390) — ข้อความกินเข้าไปแค่ 16px แรกที่ยังแทบโปร่งใส
            คลิปทุกตัวตอนนี้เป็นแนวตั้ง: ภาพปก YouTube (hqdefault 4:3) มีภาพจริงแค่แถบกลาง 9:16 ข้าง ๆ เป็นภาพเบลอสีเข้ม
            (คลิปแนวนอนในอนาคตจะถูกตัดซ้าย/ขวา — ใส่ field "thumbnail" ใน videos.json เป็นภาพแนวตั้งแทน) */}
        <div
          className="absolute inset-y-0 right-0 w-[36%] overflow-hidden"
          style={
            isFallbackIcon
              ? undefined
              : {
                  maskImage: "linear-gradient(to right, transparent 0%, black 40%)",
                  WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 40%)",
                }
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            aria-hidden="true"
            className={
              isFallbackIcon
                ? "h-full w-full object-contain p-[24px]"
                : isYoutubeThumb
                  ? // แถบภาพจริงกว้าง 202.5/480 ของภาพ YouTube → ขยายภาพให้แถบนั้นเต็มความกว้างกรอบพอดี (480/202.5 ≈ 237%)
                    // แล้วจัดกึ่งกลาง — ส่วนเบลอซ้าย/ขวาหลุดกรอบ ส่วนที่สูงเกินถูกตัดบน/ล่าง
                    "absolute left-1/2 top-1/2 h-auto w-[237%] max-w-none -translate-x-1/2 -translate-y-1/2"
                  : "h-full w-full object-cover"
            }
            onError={() => setIconIndex((i) => (i < candidates.length - 1 ? i + 1 : i))}
          />
        </div>
        {/* ข้อความ: ขอบขวาหยุดที่ขอบภาพ + 16px (เข้าไปแค่ช่วงต้นของรอยจางที่ยังจางมาก) ไม่ทับภาพส่วนที่ชัด
            — ชื่อยาวเกิน 3 บรรทัดตัดท้ายด้วย "…" ไว้ก่อน (ค่อยจัดการชื่อยาวทีหลัง) */}
        <div className="relative flex h-full w-[calc(64%+16px)] flex-col justify-between gap-[12px] py-[16px] pl-[20px]">
          <p className="line-clamp-3 text-h3 text-[#2F3A4A]">{label}</p>
          {/* ป้ายหมวดไม่ตัดบรรทัด — ชื่อหมวดยาว (เช่น "รู้ทันภัยหลอกลวงออนไลน์") ยื่นทับขอบภาพได้ พื้นขาวยังอ่านออก */}
          <span className="flex w-fit items-center gap-[6px] whitespace-nowrap rounded-full bg-white/85 px-[12px] py-[2px] text-caption text-[#2F3A4A]">
            <VideoTagIcon category={category.id} />
            {category.label}
          </span>
        </div>
      </div>
    </Press3D>
  );
}

// แสดง dashboard ได้เมื่อยินยอมแล้ว และไม่ใช่โหมดวิจัย (ซึ่ง effect ด้านล่างพาเข้าสายเนื้อเรื่องอัตโนมัติ)
function canShowDashboard() {
  const session = progressService.getOrCreateSession();
  if (!session?.consentGiven || !session?.ageGroup) return false;
  return progressService.getAppMode() !== "research";
}

export default function LessonSelectorPage() {
  const router = useRouter();
  const isClient = useIsClient();

  useEffect(() => {
    const session = progressService.getOrCreateSession();
    if (!session || !session.consentGiven || !session.ageGroup) {
      router.push("/consent");
      return;
    }

    const currentProgress = progressService.getProgress();

    // โหมดวิจัย: ไม่มีหน้าเลือกโหมด/โหมดอิสระ/เกมสนุก — เข้าสายของลิงก์ที่เปิด (RESEARCH_FLOW_STEPS / ELDERLY_FLOW_STEPS: การ์ดหัวข้อ + เกม ไม่มีคลิป)
    // อัตโนมัติเสมอ resume จากสเตปที่ค้าง
    // ออกกลางแบบประเมินก่อน/หลังเรียนแล้วกลับเข้ามา → พากลับไปทำแบบประเมินให้เสร็จก่อน (researchResumeTarget)
    const researchTrack = progressService.getResearchTrack();
    if (researchTrack) {
      const { path, step } = researchResumeTarget(researchTrack, currentProgress, {
        pre: selfAssessmentService.hasCompleted("pre"),
        post: selfAssessmentService.hasCompleted("post"),
      });
      if (!step) {
        loggingService.logEvent("research_resume", { target: path, current_step: currentProgress?.currentStep });
        router.replace(path);
        return;
      }
      loggingService.logEvent("select_lesson", { lesson_id: step.id, mode: "flow", flow_track: researchTrack });
      progressService.saveProgress({
        ...currentProgress,
        currentStep: step.kind,
        currentLessonId: step.id,
        learningMode: "flow",
        flowTrack: researchTrack,
      });
      router.push(flowStepPath(step));
      return;
    }

    loggingService.logEvent("lessons_dashboard_view");
  }, [router]);

  if (!isClient || !canShowDashboard()) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[var(--primary)] rounded-full animate-spin"></div>
        <span className="text-body">กำลังโหลดแผนผังบทเรียน...</span>
      </div>
    );
  }

  return <LessonSelector />;
}

// Rendered only on the client (after the guard above), so state can initialise straight from progressService.
function LessonSelector() {
  const router = useRouter();
  const [progress, setProgress] = useState<UserProgress>(() => progressService.getProgress());
  const [leaderboardPickerOpen, setLeaderboardPickerOpen] = useState(false);
  // เคยเลือกโหมดอิสระค้างไว้ → กลับเข้าหน้าหมวดหมู่เลย ไม่ต้องเลือกโหมดซ้ำ
  // ?view=videos (ปุ่ม "กลับ" บนหน้าคลิปโหมดอิสระ) → เปิดหน้ารายการวิดีโอตรง ๆ
  // ต้องใช้ useSearchParams ไม่ใช่ window.location: ตอน render แรกหลัง router.push URL ของเบราว์เซอร์ยังเป็นหน้าเดิม
  // (component นี้ render ฝั่ง client เท่านั้น จึงไม่ทำให้ prerender ต้องมี Suspense)
  const viewParam = useSearchParams().get("view");
  const [activeSubPage, setActiveSubPage] = useState<"modes" | "categories" | "lessons" | "fun-games" | "videos">(
    () => {
      if (progress.learningMode !== "manual") return "modes";
      return viewParam === "videos" ? "videos" : "categories";
    },
  );

  // ล้าง ?view= ออกจาก URL ตอนออกจากหน้ารายการวิดีโอ (ไม่ล้างทันทีตอน mount เพราะหน้านี้อาจ mount ซ้ำแล้วจะหาค่าไม่เจอ)
  // — รีเฟรชระหว่างอยู่หน้ารายการวิดีโอยังอยู่หน้าเดิม แต่ย้อนไปหน้าหมวดหมู่แล้วรีเฟรชจะไม่เด้งกลับมา
  useEffect(() => {
    if (activeSubPage !== "videos" && viewParam) window.history.replaceState(null, "", "/lessons");
  }, [activeSubPage, viewParam]);

  // โหมดอิสระ (วิดีโอ): เลือกดูคลิปไหนก่อนก็ได้ ไม่มีการล็อกตามลำดับอีกต่อไป
  const handleGameClick = (lessonId: string) => {
    loggingService.logEvent("select_lesson", { lesson_id: lessonId, mode: "manual" });
    const updatedProgress: UserProgress = {
      ...progress,
      currentStep: "video",
      currentLessonId: lessonId,
      learningMode: "manual",
    };
    progressService.saveProgress(updatedProgress);
    router.push(`/lessons/${lessonId}/video`);
  };

  // โหมดอิสระ (เกมเพื่อการเรียนรู้): เข้าเกมตรง ๆ ไม่ผ่านหน้าคลิปนำก่อน
  const handleLearningGameClick = (lessonId: string) => {
    loggingService.logEvent("select_lesson", { lesson_id: lessonId, mode: "manual" });
    const updatedProgress: UserProgress = {
      ...progress,
      currentStep: "game",
      currentLessonId: lessonId,
      learningMode: "manual",
    };
    progressService.saveProgress(updatedProgress);
    router.push(`/lessons/${lessonId}/game`);
  };

  const handleStartFlowMode = () => {
    // US-CF-07: flow เป็น "คลิปนำ → เกม" จึงเข้าที่หน้า video ก่อน
    // และ resume จากบทแรกที่ยังไม่ผ่านในลำดับ flow (topic-1 → topic-3 → topic-6)
    const targetLesson = firstIncompleteFlowLesson(progress?.stars || {});

    loggingService.logEvent("select_lesson", { lesson_id: targetLesson, mode: "flow" });

    const updatedProgress: UserProgress = {
      ...progress,
      currentStep: "video",
      currentLessonId: targetLesson,
      learningMode: "flow",
      flowTrack: undefined,
    };
    progressService.saveProgress(updatedProgress);

    router.push(`/lessons/${targetLesson}/video`);
  };

  // สาย "รู้ทันภัยหลอกลวงออนไลน์" (SCAM_FLOW_STEPS ใน src/lib/flow.ts) — เริ่มที่ละครสั้น EP.1 ทุกครั้ง (ยังไม่มี resume)
  const handleStartScamFlowMode = () => {
    const first = SCAM_FLOW_STEPS[0];
    loggingService.logEvent("select_lesson", { lesson_id: first.id, mode: "flow", flow_track: "online-scam" });
    const updatedProgress: UserProgress = {
      ...progress,
      currentStep: first.kind,
      currentLessonId: first.id,
      learningMode: "flow",
      flowTrack: "online-scam",
    };
    progressService.saveProgress(updatedProgress);
    router.push(flowStepPath(first));
  };

  const handleStartManualMode = () => {
    const updatedProgress: UserProgress = {
      ...progress,
      learningMode: "manual",
    };
    progressService.saveProgress(updatedProgress);
    setProgress(updatedProgress);
    setActiveSubPage("categories");
  };

  const handleBackToModes = () => {
    const updatedProgress: UserProgress = {
      ...progress,
      learningMode: undefined,
    };
    progressService.saveProgress(updatedProgress);
    setProgress(updatedProgress);
    setActiveSubPage("modes");
  };

  // จากหน้าย่อยของโหมดอิสระ (รายวิชา/เกมสนุก/วิดีโอ) กลับขึ้นมาหน้าหมวดหมู่ — ไม่รีเซ็ต learningMode
  // เพราะยังอยู่ในโหมดอิสระเหมือนเดิม ต่างจาก handleBackToModes ที่ออกจากโหมดอิสระไปเลือกโหมดใหม่
  const handleBackToCategories = () => {
    setActiveSubPage("categories");
  };

  const handleSelectCategory = (categoryId: (typeof CATEGORIES)[number]["id"]) => {
    loggingService.logEvent("select_category", { category: categoryId });
    if (categoryId === "learning") setActiveSubPage("lessons");
    else if (categoryId === "fun") setActiveSubPage("fun-games");
    else setActiveSubPage("videos");
  };

  const handleFunGameClick = (gameId: string) => {
    loggingService.logEvent("select_lesson", { lesson_id: gameId, mode: "manual", category: "fun" });
    const updatedProgress: UserProgress = {
      ...progress,
      currentStep: "game",
      currentLessonId: gameId,
      learningMode: "manual",
    };
    progressService.saveProgress(updatedProgress);
    router.push(`/lessons/${gameId}/game`);
  };

  if (activeSubPage === "modes") {
    return (
      <div className={`flex min-h-0 flex-1 flex-col bg-white text-[#4B4B4B]`}>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full flex-col items-center gap-[36px] px-[24px] py-[36px]">
            <p className="w-full max-w-[352px] text-center text-h2">
              โปรดเลือกรูปแบบการเรียนรู้ของคุณ
            </p>

            <div className="grid w-full max-w-[352px] auto-rows-fr gap-[24px]">
              {/* โหมดเนื้อเรื่องมีแต่เนื้อหา "รู้ทันสื่อ รู้ทันเอไอ" จึงใช้ชื่อหมวดนี้แทน "เนื้อเรื่อง" */}
              <ModeCard
                name={["รู้ทันสื่อ ", "รู้ทันเอไอ"]}
                body="เรียนรู้ตามลำดับขั้นตอนเนื้อหาเข้าใจง่าย"
                art={STORY_MODE_ART}
                onClick={handleStartFlowMode}
              />
              {/* สายละครสั้น + เกม (SCAM_FLOW_STEPS) — ภาพ/คำอธิบายยังใช้ของการ์ด "รู้ทันสื่อ รู้ทันเอไอ" ไปก่อน */}
              <ModeCard
                name={["รู้ทันภัย", "หลอกลวง", "ออนไลน์"]}
                body="เรียนรู้ตามลำดับขั้นตอนเนื้อหาเข้าใจง่าย"
                art={STORY_MODE_ART}
                onClick={handleStartScamFlowMode}
              />
              <ModeCard
                name={["อิสระ"]}
                body="เลือกหัวข้อที่สนใจเรียนรู้ด้วยตัวเอง"
                // Figma "image 28": 136×208 slot, image at (−9%, −7.87%) sized 118% × 115.73%
                art={{
                  src: "/images/mode-selection/free_mode_signpost.png",
                  width: 736,
                  height: 1104,
                  slotW: 136,
                  slotH: 208,
                  left: -9,
                  top: -7.87,
                  w: 118,
                  h: 115.73,
                }}
                onClick={handleStartManualMode}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Figma node "อิสระ" (หมวดหมู่) — หน้าหมวดหมู่ของโหมดอิสระ คั่นก่อนเข้ารายวิชา/เกมสนุก/วิดีโอ
  if (activeSubPage === "categories") {
    return (
      <div className={`flex min-h-0 flex-1 flex-col bg-white text-[#4B4B4B]`}>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full flex-col gap-[24px] px-[24px] py-[28px]">
            <p className="text-h2">หมวดหมู่</p>

            <div className="flex w-full flex-col gap-[16px]">
              {CATEGORIES.map((category) => (
                <CategoryCard
                  key={category.id}
                  icon={category.icon}
                  label={category.label}
                  onClick={() => handleSelectCategory(category.id)}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
          <BackPillButton onClick={handleBackToModes} />
        </div>
      </div>
    );
  }

  // เกมสนุก (นอกสาย Flow) — ยังไม่มีดีไซน์เฉพาะ จึงใช้ลิสต์การ์ดสไตล์เดียวกับหน้าหมวดหมู่
  if (activeSubPage === "fun-games") {
    return (
      <div className={`flex min-h-0 flex-1 flex-col bg-white text-[#4B4B4B]`}>
        {/* scroll bar วาดเอง ให้เห็นตลอดเมื่อรายการยาวเกินจอ (native scrollbar บนมือถือซ่อนตัวเอง) */}
        <CustomScrollArea className="min-h-0 flex-1" trackClassName={PAGE_SCROLL_TRACK_CLASS} thumbClassName={SCROLL_THUMB_CLASS}>
          <div className="flex min-h-full flex-col gap-[24px] px-[24px] py-[28px]">
            <div className="flex items-center gap-[24px]">
              {/* จอแคบ (320px) ชื่อยาวจนบีบปุ่มกระดานคะแนน — ให้ตัดเป็น 2 บรรทัดตรงช่องว่างแทน (แต่ละคำห้ามแตก) */}
              <p className="min-w-0 text-h2">
                <span className="whitespace-nowrap">เกมสนุก</span> <span className="whitespace-nowrap">ฝึกสมอง</span>
              </p>
              {/* same look as the player's own yellow row in LeaderboardPopup (CompactBoardRow own) — the yellow face
                  stays 36px; Press3D adds the page's 8px drop shadow under it, in the stroke's darker yellow (button is 44px overall) */}
              <Press3D
                onClick={() => setLeaderboardPickerOpen(true)}
                className="min-w-fit flex-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                baseRadius="rounded-[12px]"
                baseColor={OWN_ROW.border}
              >
                <span
                  className="flex h-[36px] items-center justify-center truncate rounded-[12px] border-2 border-solid px-[16px] text-center text-body text-white"
                  style={{ backgroundColor: OWN_ROW.bg, borderColor: OWN_ROW.border, textShadow: ON_YELLOW_SHADOW }}
                >
                  กระดานคะแนน
                </span>
              </Press3D>
            </div>

            <div className="flex w-full flex-col gap-[16px]">
              {FUN_GAMES.map((game) => (
                <CategoryCard
                  key={game.id}
                  icon={game.icon}
                  label={game.label}
                  onClick={() => handleFunGameClick(game.id)}
                />
              ))}
            </div>
          </div>
        </CustomScrollArea>

        <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
          <BackPillButton onClick={handleBackToCategories} />
        </div>
        <LeaderboardGamePicker open={leaderboardPickerOpen} onClose={() => setLeaderboardPickerOpen(false)} />
      </div>
    );
  }

  // วิดีโอ — รอดีไซน์รายการวิดีโอจริง ตอนนี้เป็นหน้าชั่วคราวกันปุ่มพาไปหน้าที่ไม่มีอะไรเลย
  // Figma node "เกมเพื่อการเรียนรู้" — ใช้รูปแบบการ์ดเดียวกันซ้ำสำหรับทั้ง 3 รายการย่อยของโหมดอิสระ
  if (activeSubPage === "videos") {
    return (
      <div className={`flex min-h-0 flex-1 flex-col bg-white text-[#4B4B4B]`}>
        {/* scroll bar วาดเอง ให้เห็นตลอดเมื่อรายการยาวเกินจอ (native scrollbar บนมือถือซ่อนตัวเอง) */}
        <CustomScrollArea className="min-h-0 flex-1" trackClassName={PAGE_SCROLL_TRACK_CLASS} thumbClassName={SCROLL_THUMB_CLASS}>
          <div className="flex min-h-full flex-col gap-[24px] px-[24px] py-[28px]">
            <p className="text-h2">วิดีโอ</p>

            <div className="flex w-full flex-col gap-[16px]">
              {VIDEOS.map((video) => (
                <VideoCard
                  key={video.id}
                  icon={video.icon}
                  fallbackIcons={video.fallbackIcons}
                  label={video.label}
                  category={video.category}
                  onClick={() => handleGameClick(video.id)}
                />
              ))}
            </div>
          </div>
        </CustomScrollArea>

        <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
          <BackPillButton onClick={handleBackToCategories} />
        </div>
      </div>
    );
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col bg-white text-[#4B4B4B]`}>
      {/* scroll bar วาดเอง ให้เห็นตลอดเมื่อรายการยาวเกินจอ (native scrollbar บนมือถือซ่อนตัวเอง) */}
      <CustomScrollArea className="min-h-0 flex-1" trackClassName={PAGE_SCROLL_TRACK_CLASS} thumbClassName={SCROLL_THUMB_CLASS}>
        <div className="flex min-h-full flex-col gap-[24px] px-[24px] py-[28px]">
          <p className="text-h2">เกมเพื่อการเรียนรู้</p>

          <div className="flex w-full flex-col gap-[16px]">
            {LEARNING_GAMES.map((game) => (
              <CategoryCard
                key={game.id}
                icon={game.icon}
                label={game.label}
                onClick={() => handleLearningGameClick(game.id)}
              />
            ))}
          </div>
        </div>
      </CustomScrollArea>

      <div className="shrink-0 px-[24px] pb-action-bar pt-[24px]">
        <BackPillButton onClick={handleBackToCategories} />
      </div>
    </div>
  );
}
