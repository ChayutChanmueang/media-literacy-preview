"use client";

import React, { useState, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, Home, RotateCcw, Trophy, X, SkipForward, FlaskConical, ArrowLeft, ClipboardCheck } from "lucide-react";
import {
  APP_MODE_COOKIE,
  COHORT_CODE_COOKIE,
  DEV_APP_MODE_COOKIE,
  MODE_RESET_COOKIE,
  RESEARCH_MODE_MAX_AGE_SECONDS,
} from "@/lib/appMode";
import { progressService, type AppMode, type UserSession } from "@/services/progressService";
import { loggingService } from "@/services/loggingService";
// Also needed for its side effect: the pending pre/post queue syncs on load and on "online" from every page.
import { selfAssessmentService } from "@/services/selfAssessmentService";
import { FLOW_POST_TEST_PATH } from "@/lib/flow";
import LeaderboardGamePicker from "@/components/LeaderboardGamePicker";
import { AudioSettingsPanel } from "@/components/AudioToggle";
import TextSizePanel from "@/components/TextSizePanel";
import { clearAudioSettings } from "@/lib/audio/audioSettings";
import { DEFAULT_TEXT_SIZE, setTextSize } from "@/lib/textFit";
import { hasTextSizeControl, researchTrackOf } from "@/lib/researchTrack";
import { RESEARCH_EXPIRED_PATH } from "@/lib/researchExpiry";
import { DEV_SKIP_ENABLED, useDevSkipHandler } from "@/lib/devSkip";
import pkg from "../../package.json";

interface AppLayoutProps {
  children: React.ReactNode;
  initialTheme: string;
  // โหมดของ deployment/session นี้ (อ่านฝั่ง server ใน layout.tsx)
  appMode: AppMode;
  cohortCode?: string | null;
  resetLocalSession?: boolean;
  staffUnlocked?: boolean;
}

// US-FLOW-02: progress bar แบบ flow-aware — เดินหน้าตามตำแหน่งจริงในสาย Flow (คลิป→เกม→…→แบบทดสอบหลังเรียน)
// เดิมคิดจาก route ล้วน (video=ค่าเดียว, game=ค่าเดียว) จึง (1) ค้างตอนเล่นเกม และ
// (2) ถอยหลังเมื่อ game→คลิปบทถัดไป (66%→55%). ลำดับด้านล่างทำให้แต่ละสเตปเพิ่มขึ้นเรื่อย ๆ
const FLOW_STEP_ORDER = [
  "video:topic-1", "game:topic-1",
  "video:topic-6", "game:topic-6",
  "video:topic-3", "game:topic-3",
];
const ONBOARD_PCT: Record<string, number> = { "/": 5, "/consent": 10, "/pretest": 15, "/lessons": 20 };
const FLOW_START = 22;
const STEP_W = (100 - FLOW_START) / FLOW_STEP_ORDER.length;

// ปิดแถบ progress ใต้ header ไว้ก่อน (ผู้ใช้ขอ) — โค้ดคำนวณยังอยู่ครบ เปลี่ยนเป็น true เพื่อเปิดกลับ
const SHOW_PROGRESS_BAR = false;

function flowStepIndex(pathname: string, lessonId?: string): number {
  const isVideo = pathname.includes("/video");
  const isGame = pathname.includes("/game");
  if ((!isVideo && !isGame) || !lessonId) return -1;
  return FLOW_STEP_ORDER.indexOf(`${isVideo ? "video" : "game"}:${lessonId}`);
}

// TEMP: ซ่อนปุ่ม "กระดานคะแนน" ในเมนู drawer ชั่วคราว (ตั้งเป็น true เพื่อเปิดคืน) — ปุ่มกระดานคะแนนในหน้าเกมสนุกยังใช้ได้
const SHOW_DRAWER_LEADERBOARD = false;

export default function AppLayout({
  children,
  initialTheme,
  appMode,
  cohortCode = null,
  resetLocalSession = false,
  staffUnlocked = false,
}: AppLayoutProps) {
  // ตั้งระหว่าง render (ไม่ใช่ใน effect) เพราะ effect ของหน้าลูกรันก่อน effect ของ layout
  // และบางหน้าอ่าน getAppMode() ใน effect ตั้งแต่ mount (เช่น /lessons)
  progressService.configureAppMode(appMode, cohortCode, resetLocalSession);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [theme, setTheme] = useState(initialTheme);
  const [session, setSession] = useState<UserSession | null>(null);
  const [menuOpen, setMenuOpen] = useState(false); // US-CF-01B: navigation drawer
  const [pickerOpen, setPickerOpen] = useState(false); // US-CF-52: popup เลือกเกมดูกระดานคะแนน
  // US-FLOW-02: ตำแหน่งในสาย flow (จาก progress) + ความคืบหน้าภายในสเตปปัจจุบัน (ต่อโจทย์)
  const [flowMeta, setFlowMeta] = useState<{ lessonId?: string; mode?: string }>({});
  const [stepFraction, setStepFraction] = useState(0);
  const devSkip = useDevSkipHandler();
  // US-CF-49: ปุ่ม "ข้าม" บนหน้าคลิปจะโผล่หลังเริ่มช่วงวิดีโอแล้ว 5.59 วิ (นับรวมเวลารอคลิปโหลด
  // แต่ไม่นับหน้าชื่อคลิป "เริ่มชมคลิป" ที่อยู่ URL เดียวกัน) — หน้าคลิปเป็นคนนับแล้วยิง event 'videoSkipReady'
  // เก็บเป็น pathname ที่พร้อมแล้ว ไม่ใช่ boolean — ย้ายไปคลิปบทถัดไปจะซ่อนเองจนกว่าหน้านั้นจะยิงใหม่
  const [skipReadyPath, setSkipReadyPath] = useState<string | null>(null);
  // "back" = เข้าคลิปจากโหมดอิสระ → ปุ่มเป็น "กลับ" (หน้าคลิปพากลับรายการวิดีโอ), "skip" = Flow → "ข้าม"
  const [skipMode, setSkipMode] = useState<"skip" | "back">("skip");

  // Sync state and run client-side reconciliation
  // Tells the inline notice script (src/lib/clientSupport.ts) that the app loaded and hydrated.
  useEffect(() => {
    (window as unknown as { __naplabReady?: boolean }).__naplabReady = true;
  }, []);

  useEffect(() => {
    if (!resetLocalSession) return;
    document.cookie = `${MODE_RESET_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
  }, [resetLocalSession]);

  // The other research link was opened in another tab: the stored session is no longer this page's, so load it again.
  useEffect(() => {
    const check = () => {
      if (!document.hidden && !progressService.isSessionOnTrack()) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);

  // US-CF-72: moving to another page inside the app doesn't load the layout again, so ask the server where an expired
  // session belongs. Offline the reload would only show the browser's error page; the next page load checks again.
  useEffect(() => {
    if (navigator.onLine && progressService.isPageExpired()) window.location.reload();
  }, [pathname]);

  // US-CF-71: the home page of a research link always shows its code in the address bar (also after the course end,
  // the header or ☰ "หน้าแรก" lead to `/`), so a refresh or a copied URL reopens that version. The 8-hour expiry is
  // kept by the session (modeExpiresAt is set once), so reloading with the code does not extend it.
  useEffect(() => {
    if (pathname !== "/" || appMode !== "research" || !cohortCode) return;
    if (progressService.isPageExpired()) return; // the effect above is leaving research mode
    const params = new URLSearchParams(window.location.search);
    if (params.get("code")?.trim().toLowerCase() === cohortCode.trim().toLowerCase()) return;
    params.set("code", cohortCode);
    // Only the address changes: no request, no reload (the App Router keeps useSearchParams in step)
    window.history.replaceState(null, "", `/?${params}`);
  }, [pathname, searchParams, appMode, cohortCode]);

  useEffect(() => {
    // The dev game hub (US-03-R4) must not create a session — testing a game should
    // leave no trace in the data the research team reads
    // Same for the staff-only data export pages (/admin, docs/software/12): staff must not become a "participant"
    if (pathname.startsWith("/dev") || pathname === "/admin" || pathname.startsWith("/admin/")) return;

    const initializedSession = progressService.getOrCreateSession();
    // Session data is only available in browser storage after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSession(initializedSession);
    progressService.clearLegacyAppMode();

    // US-FLOW-02: อ่านตำแหน่งในสาย flow + รีเซ็ตความคืบหน้าภายในสเตปเมื่อเปลี่ยนหน้า
    const currentProgress = progressService.getProgress();
    setFlowMeta({ lessonId: currentProgress?.currentLessonId, mode: currentProgress?.learningMode });
    setStepFraction(0);

    // Theme is always purple regardless of province (retained for future use)
    // if (initializedSession?.location?.province) {
    //   let themeName = "teal";
    //   const province = initializedSession.location.province;
    //   if (province.includes("เชียงใหม่")) {
    //     themeName = "purple";
    //   } else if (province.includes("แพร่")) {
    //     themeName = "orange";
    //   } else if (province.includes("น่าน")) {
    //     themeName = "green";
    //   }
    //   setTheme(themeName);
    //   document.documentElement.setAttribute("data-theme", themeName);
    // }
    setTheme("purple");
    document.documentElement.setAttribute("data-theme", "purple");
  }, [pathname]);

  // US-FLOW-02: เกมยิง event 'flowStepProgress' (0..1) เมื่อไปโจทย์ถัดไป → interpolate ในสไลซ์ของสเตป
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      setStepFraction(Math.max(0, Math.min(1, Number(detail) || 0)));
    };
    window.addEventListener("flowStepProgress", handler);
    return () => window.removeEventListener("flowStepProgress", handler);
  }, []);

  // US-CF-49: หน้าคลิปยิง 'videoSkipReady' ({ path }) เมื่อครบ 5.59 วิในช่วงวิดีโอ (HEADER_SKIP_DELAY_MS ในหน้าคลิป) และ ({ path: null }) ตอนออกจากช่วงวิดีโอ
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ path: string | null; mode?: "skip" | "back" }>).detail;
      setSkipReadyPath(detail?.path ?? null);
      if (detail?.path) setSkipMode(detail.mode ?? "skip");
    };
    window.addEventListener("videoSkipReady", handler);
    return () => window.removeEventListener("videoSkipReady", handler);
  }, []);

  const handleHeaderClick = () => {
    const initializedSession = progressService.getOrCreateSession();
    if (initializedSession?.consentGiven && initializedSession?.ageGroup) {
      router.push("/lessons");
    } else {
      router.push("/");
    }
  };

  const handleResetAll = () => {
    if (window.confirm("คุณต้องการรีเซ็ตข้อมูลและความคืบหน้าทั้งหมดใช่หรือไม่?")) {
      progressService.resetAll();
      clearAudioSettings();
      setTextSize(DEFAULT_TEXT_SIZE); // the next person on this phone starts at the normal size
      loggingService.logEvent("reset_application_state");

      // Clear cookie size, session, and progress; preserve APP_MODE_COOKIE / COHORT_CODE_COOKIE
      // so resetting stays on the same research link and restarts from landing -> /consent.
      document.cookie = "naplab_ml_size=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
      document.cookie = "naplab_ml_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
      document.cookie = "naplab_ml_progress=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";

      if (appMode === "research" && cohortCode) {
        window.location.href = `/?code=${encodeURIComponent(cohortCode)}`;
        return;
      }

      window.location.href = "/";
    }
  };

  // Dev-only: สลับโหมดปกติ/วิจัย (override APP_MODE ผ่าน cookie — ดู src/lib/appMode.ts) — รีเซ็ตข้อมูลทั้งหมด
  // แล้วพากลับหน้าแรกเสมอ เพื่อให้ dev เห็น flow ของแต่ละโหมดตั้งแต่ต้น โดยไม่มีข้อมูลค้างจากโหมดก่อนหน้าปนกัน
  const handleToggleMode = () => {
    const nextMode = appMode === "research" ? "normal" : "research";
    const confirmMessage =
      nextMode === "research"
        ? "สลับเป็นโหมดวิจัยจะรีเซ็ตข้อมูลและความคืบหน้าทั้งหมด แล้วพากลับไปหน้าแรก ยืนยันหรือไม่?"
        : "สลับเป็นโหมดปกติจะรีเซ็ตข้อมูลและความคืบหน้าทั้งหมด แล้วพากลับไปหน้าแรก ยืนยันหรือไม่?";

    if (window.confirm(confirmMessage)) {
      progressService.resetAll();
      setTextSize(DEFAULT_TEXT_SIZE);
      loggingService.logEvent("dev_switch_app_mode", { to: nextMode });

      document.cookie = `${APP_MODE_COOKIE}=${nextMode}; path=/; max-age=${RESEARCH_MODE_MAX_AGE_SECONDS}; samesite=lax`;
      document.cookie = `${DEV_APP_MODE_COOKIE}=${nextMode}; path=/; max-age=31536000; samesite=lax`;
      if (nextMode === "normal") {
        document.cookie = `${COHORT_CODE_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
      }
      document.cookie = "naplab_ml_size=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
      document.cookie = "naplab_ml_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
      document.cookie = "naplab_ml_progress=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";

      window.location.href = "/";
    }
  };

  // US-CF-01B: ไปหน้าแรก (Start Menu / Landing) จาก drawer
  const handleGoHome = () => {
    setMenuOpen(false);
    loggingService.logEvent("nav_home_from_drawer");
    router.push("/");
  };

  // โหมดวิจัย: ปุ่มสำหรับเจ้าหน้าที่ใน drawer — ช่วยผู้เล่นที่ติดอยู่ (เกมมีบั๊ก/เล่นไม่ผ่าน)
  // ไม่แสดงในหน้าลงทะเบียน (/consent, /consent/location) และหน้าแบบประเมินหลังเรียน (ข้อมูลวิจัย ห้ามข้าม)
  // แบบประเมินก่อนเรียน (/self-assessment/pre/*) ข้ามได้ (US-CF-68): คำตอบที่ขาดถูกเติมและส่งเป็น is_dev_skip
  // ซึ่งรายงาน/export/monitor ตัดออกทั้งชุด จึงไม่ปนข้อมูลวิจัย
  const isRegisterPage = pathname === "/consent" || pathname.startsWith("/consent/");
  const isPreTestPage = pathname === "/self-assessment/pre" || pathname.startsWith("/self-assessment/pre/");
  const isPrePostPage =
    pathname.startsWith("/self-assessment/") || pathname === "/pretest" || pathname === "/posttest";
  const showStaffSkip =
    appMode === "research" && pathname !== RESEARCH_EXPIRED_PATH && !isRegisterPage && (!isPrePostPage || isPreTestPage);
  // ข้ามไปแบบประเมินหลังเรียนได้เมื่อส่งแบบประเมินก่อนเรียนแล้วเท่านั้น (ไม่งั้นข้อมูลหลังเรียนไม่มีคู่)
  const preDone = menuOpen && showStaffSkip && selfAssessmentService.hasCompleted("pre");

  // ข้ามขั้นตอนปัจจุบัน — ใช้ handler เดียวกับปุ่ม DEV ข้าม ที่แต่ละหน้าลงทะเบียนไว้ (useDevSkip)
  // เช่น หน้าเกม: จบเกมแล้วไปสเตปถัดไปเลย (ได้ดาวเหมือนเล่นจบ แต่ไม่ขึ้น popup คะแนน/จบเกม); หน้าที่ไม่มีขั้นตอนให้ข้ามจะกดไม่ได้
  const handleStaffSkip = () => {
    if (!devSkip) return;
    if (!window.confirm("สำหรับเจ้าหน้าที่: ข้ามขั้นตอนนี้แล้วไปขั้นตอนถัดไป ยืนยันหรือไม่?")) return;
    setMenuOpen(false);
    loggingService.logEvent("staff_skip_step", { pathname });
    devSkip({ direct: true });
  };

  // ข้ามไปแบบประเมินหลังเรียน — บันทึกจุด resume เป็น post-test เหมือนเล่นเกมสุดท้ายจบ (researchResumeTarget ใน flow.ts)
  const handleStaffSkipToPostTest = () => {
    if (!preDone) return;
    if (!window.confirm("สำหรับเจ้าหน้าที่: ข้ามเกมที่เหลือทั้งหมดแล้วไปทำแบบประเมินหลังเรียน ยืนยันหรือไม่?")) return;
    setMenuOpen(false);
    loggingService.logEvent("staff_skip_to_post_test", { pathname });
    const current = progressService.getProgress();
    if (current) progressService.saveProgress({ ...current, currentStep: "post-test", currentLessonId: undefined });
    router.push(FLOW_POST_TEST_PATH);
  };

  // US-FLOW-02: progress bar แบบ flow-aware (ดูค่าคงที่ FLOW_STEP_ORDER ด้านบน)
  const getProgressPercentage = () => {
    if (pathname === "/certificate" || pathname === "/posttest" || pathname === "/lessons/complete") return 100;
    if (pathname.startsWith("/self-assessment/post")) return 100;
    if (pathname.startsWith("/self-assessment/pre")) return 12;
    if (pathname in ONBOARD_PCT) return ONBOARD_PCT[pathname];

    // US-CF-XX: หน้าคะแนน (/lessons/<id>/score) แทรกอยู่หลัง "เกม" ของบทนั้นเสมอ — แต่ตอนนี้
    // progress.currentLessonId ถูกอัปเดตเป็นบทถัดไปแล้วก่อนเข้าหน้านี้ (ดู game/page.tsx: goToScore
    // เกิดหลัง saveProgress) จึงต้องอ่าน lessonId จาก URL ตรง ๆ แทนการพึ่ง flowMeta.lessonId
    const scoreMatch = pathname.match(/^\/lessons\/([^/]+)\/score$/);
    if (scoreMatch) {
      const fi = FLOW_STEP_ORDER.indexOf(`game:${scoreMatch[1]}`);
      if (fi !== -1) return FLOW_START + (fi + 1) * STEP_W;
    }

    const isVideo = pathname.includes("/video");
    const isGame = pathname.includes("/game") || pathname.includes("/score");

    // สาย Flow: base ตามตำแหน่งจริงในลำดับ + interpolate ต่อโจทย์ในสไลซ์เดียวกัน (monotonic)
    if (flowMeta.mode === "flow") {
      const fi = flowStepIndex(pathname, flowMeta.lessonId);
      if (fi !== -1) return FLOW_START + fi * STEP_W + stepFraction * STEP_W;
    }

    // Manual / นอกลำดับ flow: ค่าเพิ่มขึ้นตามสเตปในบท (คลิป < เกม) เกมขยับต่อโจทย์ด้วย
    if (isVideo) return FLOW_START;
    if (isGame) return FLOW_START + STEP_W + stepFraction * STEP_W;
    return ONBOARD_PCT["/lessons"];
  };

  // Do not show standard header layout on facilitator screens (US-LEAD-01)
  const isFacilitator = pathname.startsWith("/facilitator");

  if (isFacilitator) {
    return <div className="w-full min-h-screen flex flex-col bg-[#0f172a] text-[#f8fafc]">{children}</div>;
  }

  // Dev game hub (US-03-R4) is an internal QA tool — skip the learner chrome so the
  // progress bar never implies a lesson is in progress while testing games
  if (pathname.startsWith("/dev")) {
    return <div id="root-container">{children}</div>;
  }

  // Staff-only data export (docs/software/12) — desktop page with its own layout, no learner chrome.
  // <body> is height:100dvh + overflow:hidden (globals.css), so this wrapper must be the scroll pane itself.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return (
      <div className="h-dvh w-full overflow-y-auto overscroll-contain">
        <div className="min-h-full">{children}</div>
      </div>
    );
  }

  // หน้าแรก (Landing) เป็นเหมือนหน้าเริ่มต้น/สแปลชของแอป — ยังไม่มีการนำทางใด ๆ
  // จึงซ่อน top bar (☰ + โลโก้) และแถบ progress ทั้งหมด
  const isLanding = pathname === "/";

  // หน้าเล่นเกม (ทั้งเกมเรียนรู้ topic-* และเกมสนุก g13/g15–g20 ใช้ route เดียวกัน) — ซ่อน top bar
  // ให้เกมได้พื้นที่เต็มจอและไม่มีปุ่ม ☰ ให้กดหลุดออกกลางเกม
  const isGamePlay = /^\/lessons\/[^/]+\/game$/.test(pathname);

  // หน้ากรอกชื่อ + กระดานคะแนนที่มาต่อจากการเล่นเกม (?step=save → หลังบันทึก / ?skipped=1) — ซ่อน top bar
  // เหมือนหน้าเกม ให้จบด้วยปุ่ม "กดเพื่อเสร็จสิ้น" เท่านั้น ส่วนการเปิดดูเองจากเมนู (?view=browse) ยังแสดง header ตามปกติ
  const isPostGameLeaderboard =
    /^\/lessons\/[^/]+\/leaderboard$/.test(pathname) && searchParams.get("view") !== "browse";
  const hideHeader = isLanding || isGamePlay || isPostGameLeaderboard;

  // หน้าคลิปเรียนเท่านั้นที่มีปุ่ม "ข้าม" มุมขวาบนของ header
  const isLessonVideo = /^\/lessons\/[^/]+\/video$/.test(pathname);
  const showSkipInHeader = isLessonVideo && skipReadyPath === pathname;

  return (
    <div id="root-container">
      {/* Dev-only: header ถูกซ่อนบนหน้าเกม จึงย้ายปุ่มข้ามมาลอยมุมขวาบนแทน */}
      {isGamePlay && DEV_SKIP_ENABLED && devSkip && (
        <button
          type="button"
          onClick={() => {
            loggingService.logEvent("dev_skip_step", { pathname });
            devSkip();
          }}
          data-dev-only="step-skip"
          aria-label="ข้ามขั้นตอนนี้ (สำหรับนักพัฒนา)"
          className="fixed top-2 right-2 z-40 flex items-center gap-1 rounded-lg border-2 border-dashed border-amber-500 bg-amber-50/90 px-2.5 py-1 text-button text-amber-700 cursor-pointer"
        >
          <SkipForward size={18} aria-hidden="true" />
          DEV ข้าม
        </button>
      )}

      {/* โหมดวิจัย หรือเมื่อเจ้าหน้าที่ปลดล็อก (?staff=1 / PIN): หน้าที่ซ่อน top bar ยังเปิด drawer ได้
          ผ่านปุ่ม ☰ ลอยมุมซ้ายบน (มุมขวาบนเป็นที่ของปุ่ม DEV ข้าม) — โหมดปกติของผู้เรียนไม่มีปุ่มนี้ */}
      {hideHeader && (appMode === "research" || staffUnlocked) && (
        <button
          type="button"
          onClick={() => {
            loggingService.logEvent("nav_open_drawer_floating", { pathname });
            setMenuOpen(true);
          }}
          aria-label="เปิดเมนู"
          data-testid="floating-menu-button"
          className="fixed top-2 left-2 z-40 flex size-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-card)]/90 text-[var(--text-secondary)] shadow-[var(--shadow-md)] hover:bg-[var(--bg-app)] active:bg-[var(--bg-app)] cursor-pointer select-none"
        >
          <Menu size={26} aria-hidden="true" />
        </button>
      )}

      {!hideHeader && (
        <>
          {/* Header bar — ☰ (เปิด drawer) + โลโก้ (US-CF-01B; ปุ่มรีเซ็ตย้ายเข้า drawer) */}
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--bg-card)] z-10 shrink-0 select-none">
            <button
              onClick={() => setMenuOpen(true)}
              aria-label="เปิดเมนู"
              className="p-1.5 -ml-1 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-app)] cursor-pointer"
            >
              <Menu size={26} />
            </button>
            <div
              onClick={handleHeaderClick}
              className="flex items-center gap-2 cursor-pointer"
            >
              <span className="text-h3 text-[var(--primary)]">รู้ทันสื่อ</span>
            </div>

            <div className="ml-auto flex items-center gap-2">
            {/* Dev-only: ข้ามขั้นตอนปัจจุบัน — แสดงเฉพาะหน้าที่ลงทะเบียนผ่าน useDevSkip */}
            {DEV_SKIP_ENABLED && devSkip && (
              <button
                type="button"
                onClick={() => {
                  loggingService.logEvent("dev_skip_step", { pathname });
                  devSkip();
                }}
                data-dev-only="step-skip"
                aria-label="ข้ามขั้นตอนนี้ (สำหรับนักพัฒนา)"
                className="flex items-center gap-1 rounded-lg border-2 border-dashed border-amber-500 bg-amber-50 px-2.5 py-1 text-button text-amber-700 cursor-pointer"
              >
                <SkipForward size={18} aria-hidden="true" />
                DEV ข้าม
              </button>
            )}

            {/* ปุ่มข้ามคลิป (มุมขวาบน) — จงใจให้ดูเรียบ ขาวเป็นหลัก ตัวอักษรเทา
                ไม่ให้เด่นแข่งกับปุ่มหลักด้านล่าง แต่ยังได้ touch target 48px
                และตัวอักษร 20px ตามกติกา accessibility
                ตัวจัดการอยู่ที่หน้าคลิป (เจ้าของ player) จึงสั่งผ่าน custom event */}
            {isLessonVideo && (
              // จองที่ไว้ตั้งแต่เข้าหน้า เพื่อไม่ให้ header ขยับตอนปุ่มโผล่ตอนวินาทีที่ 5
              // (ปุ่มโผล่มาเลย ไม่มี animation ตามที่ตกลงกันไว้)
              <div className="flex items-center min-h-[48px]">
                {showSkipInHeader && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent("videoSkipRequest"))}
                    aria-label={skipMode === "back" ? "กลับไปหน้ารายการวิดีโอ" : "ข้ามคลิปวิดีโอนี้"}
                    className="flex items-center gap-1.5 min-h-[48px] px-3.5 rounded-full border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] text-button hover:bg-[var(--bg-app)] active:bg-[var(--bg-app)] cursor-pointer"
                  >
                    {skipMode === "back" ? (
                      <>
                        <ArrowLeft size={18} strokeWidth={2} />
                        <span>กลับ</span>
                      </>
                    ) : (
                      <>
                        <span>ข้าม</span>
                        <SkipForward size={18} strokeWidth={2} />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
            </div>
          </div>

          {/* Progress Indicator — ปิดไว้ชั่วคราว ดู SHOW_PROGRESS_BAR */}
          {SHOW_PROGRESS_BAR && (
            <div className="w-full bg-[var(--bg-card)] shrink-0">
              <div className="progress-bar-container rounded-none h-1.5">
                <div className="progress-bar-fill" style={{ width: `${getProgressPercentage()}%` }}></div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Main Screen Panel */}
      <div className="flex-1 min-h-0 flex flex-col">
        {children}
      </div>

      {/* US-CF-01B: Navigation drawer — ☰ เปิดเมนูสไลด์จากซ้าย + overlay */}
      <div
        className={`fixed inset-0 z-50 ${menuOpen ? "" : "pointer-events-none"}`}
        aria-hidden={!menuOpen}
      >
        {/* Overlay คลุมพื้นหลัง — แตะเพื่อปิด */}
        <div
          onClick={() => setMenuOpen(false)}
          className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${menuOpen ? "opacity-100" : "opacity-0"}`}
        />

        {/* แผงเมนู */}
        <div
          role="dialog"
          aria-label="เมนู"
          className={`absolute left-0 top-0 h-full w-[78%] max-w-[300px] bg-[var(--bg-card)] shadow-[var(--shadow-lg)] flex flex-col overflow-y-auto transition-transform duration-200 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              <span className="text-h3 text-[var(--primary)]">รู้ทันสื่อ</span>
            </div>
            <button
              onClick={() => setMenuOpen(false)}
              aria-label="ปิดเมนู"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-app)] cursor-pointer"
            >
              <X size={24} />
            </button>
          </div>

          <nav className="flex flex-col gap-1 p-2">
            <button
              onClick={handleGoHome}
              className="flex items-center gap-3 min-h-14 px-4 rounded-xl text-button text-[var(--text-primary)] hover:bg-[var(--primary-light)] cursor-pointer text-left"
            >
              <Home size={24} className="text-[var(--primary)] shrink-0" />
              <span>ไปหน้าแรก</span>
            </button>
            {/* TEMP: ปิดปุ่มกระดานคะแนนใน drawer ชั่วคราว — เปิดคืนที่ SHOW_DRAWER_LEADERBOARD */}
            {SHOW_DRAWER_LEADERBOARD && appMode !== "research" && (
              <button
                onClick={() => {
                  setMenuOpen(false);
                  loggingService.logEvent("nav_leaderboard_from_drawer");
                  setPickerOpen(true);
                }}
                className="flex items-center gap-3 min-h-14 px-4 rounded-xl text-button text-[var(--text-primary)] hover:bg-[var(--primary-light)] cursor-pointer text-left"
              >
                <Trophy size={24} className="text-[var(--primary)] shrink-0" />
                <span>กระดานคะแนน</span>
              </button>
            )}
            {/* เปิดทุกโหมด รวมโหมดวิจัย (ผู้ใช้ขอคืน 2026-11-25) — ข้อควรรู้โหมดวิจัย: รีเซ็ตแล้วได้ session ใหม่
                จึงทำ pre/post ซ้ำได้ (ข้อมูลรอบใหม่จะไม่มีคู่กับรอบเดิม, US-DATA-03); คิวคำตอบที่ยังไม่ sync
                (naplab_ml_sa_pending) ไม่ถูกล้าง เพราะ progressService.resetAll() ไม่แตะ key นั้น */}
            <button
              onClick={() => {
                setMenuOpen(false);
                handleResetAll();
              }}
              className="flex items-center gap-3 min-h-14 px-4 rounded-xl text-button text-[var(--text-secondary)] hover:bg-[var(--bg-app)] cursor-pointer text-left"
            >
              <RotateCcw size={24} className="shrink-0" />
              <span>รีเซ็ตข้อมูล</span>
            </button>
          </nav>

          {/* สาย elderly_research_v1 และ research_v2 เท่านั้น: ปรับขนาดตัวอักษรของแอป (src/lib/textFit.ts) */}
          {hasTextSizeControl(researchTrackOf(appMode, cohortCode)) && <TextSizePanel />}

          {/* โหมดวิจัย: ปุ่มสำหรับเจ้าหน้าที่ (ดู showStaffSkip) — แยกกลุ่มชัดเจน และกดแล้วต้องยืนยันอีกครั้ง */}
          {showStaffSkip && (
            <section aria-label="สำหรับเจ้าหน้าที่" className="flex flex-col gap-1 border-t border-[var(--border)] p-2">
              <h2 className="px-4 pt-1 text-small text-[var(--text-secondary)]">สำหรับเจ้าหน้าที่</h2>
              <button
                onClick={handleStaffSkip}
                disabled={!devSkip}
                data-testid="staff-skip-step"
                className="flex items-center gap-3 min-h-14 px-4 rounded-xl text-button text-[var(--text-primary)] hover:bg-[var(--bg-app)] cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <SkipForward size={24} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>ข้ามขั้นตอนนี้</span>
              </button>
              <button
                onClick={handleStaffSkipToPostTest}
                disabled={!preDone}
                data-testid="staff-skip-to-post-test"
                className="flex items-center gap-3 min-h-14 px-4 rounded-xl text-button text-[var(--text-primary)] hover:bg-[var(--bg-app)] cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ClipboardCheck size={24} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>ข้ามไปแบบประเมินหลังเรียน</span>
              </button>
            </section>
          )}

          {(DEV_SKIP_ENABLED || staffUnlocked) && (
            <nav className="flex flex-col gap-1 p-2">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  handleToggleMode();
                }}
                data-dev-only="mode-toggle"
                className="flex items-center gap-3 min-h-14 px-4 rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 text-button text-amber-700 hover:bg-amber-100 cursor-pointer text-left"
              >
                <FlaskConical size={24} className="shrink-0" />
                <span>
                  โหมด: {appMode === "research" ? "วิจัย" : "ปกติ"} ({DEV_SKIP_ENABLED ? "DEV" : "เจ้าหน้าที่"} แตะเพื่อสลับเป็น
                  {appMode === "research" ? "ปกติ" : "วิจัย"})
                </span>
              </button>
            </nav>
          )}

          {/* เปิด/ปิดเพลงประกอบและเสียงเอฟเฟกต์ + ความดัง (docs/software/11 ข้อ 6.7) */}
          <AudioSettingsPanel />

          {/* เลขเวอร์ชันแอป — ล่างสุดของ drawer */}
          <div className="mt-auto px-4 py-3 border-t border-[var(--border)] text-small text-[var(--text-secondary)]">
            เวอร์ชัน {pkg.version}
          </div>
        </div>
      </div>

      {/* US-CF-52: popup เลือกเกมดูกระดานคะแนน (เปิดจากปุ่มใน drawer) */}
      <LeaderboardGamePicker open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </div>
  );
}
