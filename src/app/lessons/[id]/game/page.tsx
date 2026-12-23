"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { loggingService } from "@/services/loggingService";
import { progressService } from "@/services/progressService";
import { apiClient } from "@/services/apiClient";
import { leaderboardScoreService } from "@/services/leaderboardScoreService";
import { leaderboardPlayerService } from "@/services/leaderboardPlayerService";
import { selfAssessmentService } from "@/services/selfAssessmentService";
import {
  FLOW_G13_ID,
  FLOW_POST_TEST_ID,
  FLOW_POST_TEST_PATH,
  flowStepPath,
  isStepTrack,
  nextFlowLessonAfterGame,
  nextFlowStep,
  elderlyGameNumber,
} from "@/lib/flow";
import { useDevSkip } from "@/lib/devSkip";
import { TEMP_AWARDED_STARS } from "@/lib/gameScore";
import { getLeaderboardGame } from "@/lib/leaderboard";
import SaveScorePopup from "@/components/SaveScorePopup";
import NameEntryPopup from "@/components/NameEntryPopup";
import LeaderboardPopup from "@/components/LeaderboardPopup";
import LearningScorePopup from "@/components/LearningScorePopup";
import { finishFunGame } from "@/lib/funGameFinish";
import { ELDERLY_GAME_ROUNDS } from "@/lib/researchGames";
import { ELDERLY_RESEARCH } from "@/lib/researchTrack";

// Dynamic imports with SSR disabled to prevent window/speechSynthesis undefined crashes
const G1FactCheck = dynamic(() => import("@/components/G1FactCheck"), { ssr: false });
const G2ScamSpotter = dynamic(() => import("@/components/G2ScamSpotter"), { ssr: false });
const G3AIOrNot = dynamic(() => import("@/components/G3AIOrNot"), { ssr: false });
const G5DigitalShield = dynamic(() => import("@/components/G5DigitalShield"), { ssr: false });
const G6LineSimulation = dynamic(() => import("@/components/G6LineSimulation"), { ssr: false });
const G13ScoopStacker = dynamic(() => import("@/components/G13ScoopStacker"), { ssr: false });
// G15–G20 (เดิม prototype GP3/4/6/7/8/9): เปิดเฉพาะโหมดอิสระ ใช้ lesson id = รหัสเกมตัวเล็ก (g15…g20)
const G15AIChatSimulator = dynamic(() => import("@/components/G15AIChatSimulator"), { ssr: false });
const G16ThinkBeforePost = dynamic(() => import("@/components/G16ThinkBeforePost"), { ssr: false });
const G17ScamBreaker = dynamic(() => import("@/components/G17ScamBreaker"), { ssr: false });
const G18MemoryPads = dynamic(() => import("@/components/G18MemoryPads"), { ssr: false });
const G19FruitMatch = dynamic(() => import("@/components/G19FruitMatch"), { ssr: false });
const G20VeggieToss = dynamic(() => import("@/components/G20VeggieToss"), { ssr: false });
// รุ่นไม่มีลูกศรแรงโยนของ G20 — เปิดเป็นรุ่นหลักแทน G20 ชั่วคราวใน โหมดอิสระ › เกมสนุก "ผักบุ้งลอยฟ้า"
const G20KVeggieTossKitchen = dynamic(() => import("@/components/G20KVeggieTossKitchen"), { ssr: false });

const getGameId = (lessonId: string) => {
  switch (lessonId) {
    case "topic-1": return "G1";
    case "topic-2": return "G2";
    case "topic-3": return "G3";
    case "topic-5": return "G5";
    case "topic-6": return "G6";
    case FLOW_G13_ID: return "G13";
    case "g15": return "G15";
    case "g16": return "G16";
    case "g17": return "G17";
    case "g18": return "G18";
    case "g19": return "G19";
    case "g20": return "G20";
    case "g20k": return "G20K";
    default: return "G1";
  }
};

/**
 * เกมนี้มีปุ่ม "ข้าม" ในเกมหรือไม่ — เข้าจากโหมดเนื้อเรื่อง (ไม่ใช่โหมดอิสระ) ในโหมดปกติ (ไม่ใช่สายวิจัยใด ๆ):
 * - G13 ต่อไอติม: ด่านปิดท้ายของสาย "รู้ทันสื่อ รู้ทันเอไอ" (สายเดิม FLOW_SEQUENCE — flowTrack ว่าง/"media-ai")
 * - G17 โล่กันโกง: ในสาย "รู้ทันภัยหลอกลวงออนไลน์" (flowTrack "online-scam")
 */
function isStorySkipGame(lessonId: string): boolean {
  const progress = progressService.getProgress();
  if (progress?.learningMode !== "flow") return false;
  if (progressService.getResearchTrack() || progressService.getAppMode() === "research") return false;
  if (lessonId === FLOW_G13_ID) return !isStepTrack(progress?.flowTrack);
  if (lessonId === "g17") return progress?.flowTrack === "online-scam";
  return false;
}

export default function GameShellPage() {
  const params = useParams();
  const router = useRouter();
  const lessonId = (params.id as string) || "topic-1";
  const [loading, setLoading] = useState(true);
  // โหมดอิสระ: ปุ่มจบเกม G13 ในหน้าสรุปคะแนนของตัวเกมเองใช้ข้อความ "ต่อไป" แทน "เสร็จสิ้นบทเรียน"
  const [learningMode, setLearningMode] = useState<"flow" | "manual">("flow");
  // เกมสนุกที่มีกระดานคะแนน (G13, G18–G20K): จบเกมแล้วถามก่อนว่าจะเก็บคะแนนไหม (Figma 3157:15321)
  // คะแนนรอไว้เป็น pending score — "ใช่" ไปหน้ากรอกชื่อ, "ไม่" ทิ้งคะแนนแล้วไปกระดานคะแนนของเกมนี้
  const [scorePrompt, setScorePrompt] = useState<{ gid: string; score: number } | null>(null);
  // "ใช่" opens the name entry popup over the game (all fun games: G13, G18–G20K) instead of the leaderboard's ?step=save page
  const [nameEntryOpen, setNameEntryOpen] = useState(false);
  // after the name, the leaderboard opens as a popup too (LeaderboardPopup) instead of the page
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  // the game's own game-over popup (GameResultPopup) is under another popup — only the topmost one dims
  const resultPopupCovered = Boolean(scorePrompt) || nameEntryOpen;
  // เกมเพื่อการเรียนรู้: จบเกมแล้วโชว์คะแนนเป็น popup ทับเกม (แบบ game-over popup ของเกมสนุก) แทนหน้า /score
  // เก็บปลายทางจริงที่ handleFinishGame คำนวณไว้ — กด "ต่อไป" แล้วค่อยไป
  const [scorePopupNext, setScorePopupNext] = useState<string | null>(null);
  // ปุ่ม "ข้าม" ในเกม (GameSkipButton) — เฉพาะเกมสนุกที่เข้าจากโหมดเนื้อเรื่องในโหมดปกติ: G13 ท้ายสาย "รู้ทันสื่อ รู้ทันเอไอ"
  // และ G17 ในสาย "รู้ทันภัยหลอกลวงออนไลน์" — โหมดอิสระ/โหมดวิจัยไม่มี (สาย research ต้องคงเหมือน 0.32.5)
  const [storySkipEnabled, setStorySkipEnabled] = useState(false);

  useEffect(() => {
    // Verification of session
    const session = progressService.getOrCreateSession();
    if (!session || !session.consentGiven || !session.ageGroup) {
      router.push("/consent");
      return;
    }

    // Session data is only available in browser storage after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLearningMode(progressService.getProgress()?.learningMode === "manual" ? "manual" : "flow");
    setStorySkipEnabled(isStorySkipGame(lessonId));

    loggingService.logEvent("game_start", {
      game_id: getGameId(lessonId),
      lesson_id: lessonId,
    });
    setLoading(false);
  }, [lessonId, router]);

  // score: คะแนนสำหรับกระดานคะแนน — ส่งมาเฉพาะเกมที่มีกระดาน (G18–G20 ส่งสถิติดีที่สุด)
  // `direct` (ปุ่ม "ข้ามขั้นตอนนี้" ของเจ้าหน้าที่ในโหมดวิจัย): ไม่ขึ้น popup คะแนน ไปปลายทางเลย
  const handleFinishGame = async (starsEarned: number, score?: number, direct = false) => {
    const session = progressService.getOrCreateSession();
    const sessionId = session?.sessionId || "";
    const progress = progressService.getProgress();
    const learningMode = progress?.learningMode || "manual";

    loggingService.logEvent("game_finish", {
      game_id: getGameId(lessonId),
      lesson_id: lessonId,
      stars_earned: starsEarned,
      stars_awarded: TEMP_AWARDED_STARS,
    });

    // US-CF-XX: ทุกเกมโชว์ popup คะแนน (LearningScorePopup) ก่อนไปต่อ — `next` คือปลายทางจริงที่คำนวณไว้ด้านล่าง
    const goToScore = (next: string) => {
      if (direct) {
        router.push(next);
        return;
      }
      loggingService.logEvent("game_score_view", { lesson_id: lessonId, stars: TEMP_AWARDED_STARS });
      setScorePopupNext(next);
    };

    // โหมดวิจัยไม่เก็บคะแนนเข้ากระดานคะแนน: ไม่เก็บ pending score ไม่ถาม "ต้องการเก็บคะแนนหรือไม่?"
    // ไปที่เดียวกับปุ่ม "ไม่" เลย (finishFunGame: Flow → แบบทดสอบหลังเรียน/หน้าจบ, โหมดอิสระ → หน้าหมวดหมู่)
    const skipLeaderboard = (gid: string, gameScore: number, reason = "research_mode") => {
      loggingService.logEvent("leaderboard_save_skipped", {
        game_id: gid,
        lesson_id: lessonId,
        score: gameScore,
        reason,
      });
      router.push(finishFunGame(gid));
    };
    const research = progressService.getAppMode() === "research";

    // G13 ใช้ความสูงหอเป็นคะแนน เก็บไว้ชั่วคราวจนผู้เล่นยืนยันชื่อบน Leaderboard (คนละความหมายกับดาว จึงไม่ทับด้วย TEMP_AWARDED_STARS)
    if (lessonId === FLOW_G13_ID) {
      // `direct` (ปุ่ม "ข้าม" ในเกม / ข้ามขั้นตอนของเจ้าหน้าที่): ไม่ถามเก็บคะแนน ไปปลายทางเลยเหมือนโหมดวิจัย
      if (research || direct) {
        skipLeaderboard("G13", starsEarned, research ? "research_mode" : "skipped");
        return;
      }
      leaderboardScoreService.savePendingScore("G13", starsEarned);
      progressService.saveProgress({
        ...progress,
        currentStep: "leaderboard",
        currentLessonId: FLOW_G13_ID,
      });
      // TEMP: ข้ามหน้าคะแนนกลาง (GameScorePage) — G13 มีหน้าคะแนนของตัวเองอยู่แล้ว ถามเก็บคะแนนแล้วไปกระดานคะแนน
      setScorePrompt({ gid: "G13", score: starsEarned });
      return;
    }

    // บันทึกดาว + ความคืบหน้าเกมลง DB (เกมจบแล้ว) — ไม่รอ server: ช่วงคนเยอะใช้ได้ถึง ~5 วินาที
    // และไม่มีขั้นถัดไปที่อ่านผลจาก server (ดาวเก็บใน local ด้านล่างอยู่แล้ว)
    apiClient
      .saveLessonProgress(
        sessionId,
        lessonId,
        undefined, // video_completed_at ถูกบันทึกในสเตปคลิปแยกต่างหาก
        new Date().toISOString()
      )
      .catch((err) => {
        console.error("[GameShell] Network error saving progress, local caching covers this:", err);
      });

    const withStars = {
      ...progress,
      stars: { ...progress.stars, [lessonId]: TEMP_AWARDED_STARS },
    };

    // เกมที่มีกระดานคะแนนและส่ง score มา (ตอนนี้ G18–G20K) — ข้ามหน้าคะแนนกลางแบบ G13 เพราะตัวเกมมีหน้าสรุปคะแนนของตัวเองแล้ว
    // ถามเก็บคะแนนแล้วไปกระดานคะแนน; ปุ่มจบบนกระดานพากลับหน้าหมวดหมู่ (เกมพวกนี้มีเฉพาะโหมดอิสระ)
    // ⚠️ เกมในสาย Flow ที่จะเริ่มส่ง score ต้องดูข้อ 4.3 ใน docs/software/08-leaderboard-add-game.md ก่อน
    const leaderboardGame = getLeaderboardGame(lessonId);
    if (leaderboardGame && typeof score === "number") {
      if (research) {
        progressService.saveProgress(withStars); // ดาวยังบันทึกตามปกติ — ไม่เก็บแค่คะแนนกระดาน
        skipLeaderboard(leaderboardGame.gid, score);
        return;
      }
      leaderboardScoreService.savePendingScore(leaderboardGame.gid, score);
      progressService.saveProgress({ ...withStars, currentStep: "leaderboard", currentLessonId: lessonId });
      setScorePrompt({ gid: leaderboardGame.gid, score });
      return;
    }

    // สายแบบลำดับสเตป ("รู้ทันภัยหลอกลวงออนไลน์" / โหมดวิจัย ใน src/lib/flow.ts): ไปสเตปถัดไป (คลิป/การ์ดหัวข้อ/เกม) —
    // ด่านสุดท้ายของสองสายแรก (G19 / G13) เข้าบล็อกกระดานคะแนนด้านบนไปแล้ว แล้วจบผ่าน finishFunGame
    const stepTrack = learningMode === "flow" && isStepTrack(progress?.flowTrack) ? progress.flowTrack : null;
    const stepNext = stepTrack ? nextFlowStep(stepTrack, "game", lessonId) : null;
    if (stepNext) {
      progressService.saveProgress({ ...withStars, currentStep: stepNext.kind, currentLessonId: stepNext.id });
      goToScore(flowStepPath(stepNext));
    } else if (stepTrack === ELDERLY_RESEARCH && !selfAssessmentService.hasCompleted("post")) {
      // เกมสุดท้ายของสาย elderly_research_v1 (G6) → แบบประเมินหลังเรียนก่อนหน้าจบ (ทำได้ครั้งเดียว)
      progressService.saveProgress({ ...withStars, currentStep: "post-test", currentLessonId: undefined });
      goToScore(FLOW_POST_TEST_PATH);
    } else if (stepTrack) {
      // เกมสุดท้ายที่ไม่ได้ส่ง score (กันไว้) → หน้าจบคอร์ส
      progressService.saveProgress({ ...withStars, currentStep: "complete", currentLessonId: undefined });
      goToScore("/lessons/complete");
    } else if (learningMode === "flow") {
      // US-CF-32: flow ไม่มีหน้าสรุปคะแนนคั่นแล้ว → จบเกมไป "หน้าชื่อคลิป" ของบทถัดไปเลย (video intro) หรือด่านปิดท้าย
      const nextId = nextFlowLessonAfterGame(lessonId);
      if (nextId === FLOW_POST_TEST_ID) {
        if (progressService.getAppMode() === "research" && selfAssessmentService.hasCompleted("post")) {
          // โหมดวิจัย เล่น Flow จบซ้ำ: ทำแบบทดสอบหลังเรียนได้ครั้งเดียว → ข้ามไปหน้าจบเลย (US-DATA-03)
          progressService.saveProgress({ ...withStars, currentStep: "complete", currentLessonId: undefined });
          goToScore("/lessons/complete");
        } else if (progressService.getAppMode() === "research") {
          // โหมดวิจัย: ปิดท้ายด้วยแบบทดสอบหลังเรียน
          progressService.saveProgress({ ...withStars, currentStep: "post-test", currentLessonId: undefined });
          goToScore(FLOW_POST_TEST_PATH);
        } else {
          // โหมดปกติ: ไม่มีแบบทดสอบหลังเรียน → ปิดท้ายด้วยเกมสนุก (ต่อไอติม) + กระดานคะแนนแทน
          progressService.saveProgress({ ...withStars, currentStep: "game", currentLessonId: FLOW_G13_ID });
          goToScore(`/lessons/${FLOW_G13_ID}/game`);
        }
      } else {
        progressService.saveProgress({ ...withStars, currentStep: "video", currentLessonId: nextId });
        goToScore(`/lessons/${nextId}/video`);
      }
    } else {
      // Manual: ไม่มีหน้าสรุปคั่นแล้ว → จบเกมไปหน้าคะแนนแล้วกลับหน้าหลักแผนผังเรียนเลย
      progressService.saveProgress({ ...withStars, currentStep: "lessons" });
      goToScore(`/lessons`);
    }
  };

  const handleScoreContinue = () => {
    if (!scorePopupNext) return;
    loggingService.logEvent("game_score_continue", { lesson_id: lessonId, next: scorePopupNext });
    router.push(scorePopupNext);
  };

  // ปุ่ม "ข้าม" ในเกม (โหมดเนื้อเรื่อง): จบเกมแล้วไปสเตปถัดไปเลย ไม่มี popup คะแนน/ถามเก็บคะแนน
  // G13 → หน้าจบคอร์ส (finishFunGame), G17 → G19 (ได้ดาวเหมือนเล่นจบ เหมือนปุ่มข้ามขั้นตอนของเจ้าหน้าที่)
  const handleStorySkip = () => {
    loggingService.logEvent("game_skip", { game_id: getGameId(lessonId), lesson_id: lessonId, source: "story_mode" });
    handleFinishGame(0, undefined, true);
  };
  const storySkip = storySkipEnabled ? handleStorySkip : undefined;

  useDevSkip((options) => (scorePopupNext ? handleScoreContinue() : handleFinishGame(0, undefined, options?.direct)));

  // "ใช่" → หน้ากรอกชื่อเพื่อเก็บคะแนน (Figma 3157:15657) เก็บเสร็จแล้วไปกระดานคะแนน
  // "ไม่" → ทิ้งคะแนนรอบนี้ แล้วข้ามกระดานคะแนน ไปที่เดียวกับปุ่มจบบนกระดาน: โหมดอิสระกลับหน้าหมวดหมู่ / Flow (G13) ไปหน้าจบคอร์ส
  const handleSaveScoreChoice = (save: boolean) => {
    if (!scorePrompt) return;
    loggingService.logEvent(save ? "leaderboard_save_chosen" : "leaderboard_save_declined", {
      game_id: scorePrompt.gid,
      lesson_id: lessonId,
      score: scorePrompt.score,
    });
    if (save) {
      // a returning player (profile already stored on this device) goes straight to the leaderboard popup,
      // which saves the pending score under that profile — the name is asked only when there's no profile
      // (first save, or the browser data was cleared)
      if (leaderboardPlayerService.getProfile()) {
        loggingService.logEvent("leaderboard_name_saved", { lesson_id: lessonId, reused_profile: true, via: "auto" });
        setLeaderboardOpen(true);
        return;
      }
      // the name in a popup over the game (NameEntryPopup) instead of the ?step=save page —
      // stacked on top: the game-over and "เก็บคะแนนไหม?" popups stay open underneath
      setNameEntryOpen(true);
    } else {
      // ที่เดียวกับปุ่มจบบนกระดาน (finishFunGame ล้าง pending score + เลือกปลายทาง รวมแบบประเมินหลังเรียนของโหมดวิจัย)
      router.push(finishFunGame(scorePrompt.gid));
    }
  };

  // NameEntryPopup "ยืนยัน": the profile is saved — the leaderboard popup opens on top and saves the
  // pending score for it as it loads (same as the leaderboard page)
  const handleNameSaved = (reusedProfile: boolean) => {
    loggingService.logEvent("leaderboard_name_saved", { lesson_id: lessonId, reused_profile: reusedProfile, via: "popup" });
    setLeaderboardOpen(true);
  };

  // LeaderboardPopup "กดเพื่อเสร็จสิ้น": same as the page's button — free mode → game list, Flow → course complete
  const handleLeaderboardFinish = () => {
    router.push(finishFunGame(getLeaderboardGame(lessonId)?.gid));
  };

  const renderGameContent = () => {
    const logEventBound = loggingService.logEvent.bind(loggingService);
    // สาย elderly_research_v1: โจทย์คงที่และเข้าโจทย์แรกเลย; โหมดปกติและ ?code=research ไม่ส่งอะไร เกมสุ่มโจทย์และมีหน้าเริ่มเกมตามเดิม
    const rounds = progressService.getResearchTrack() === ELDERLY_RESEARCH ? ELDERLY_GAME_ROUNDS : null;
    const gameNumber = rounds ? elderlyGameNumber(lessonId) : undefined;
    switch (lessonId) {
      case "topic-1":
        return <G1FactCheck onFinish={handleFinishGame} logEvent={logEventBound} {...rounds?.["topic-1"]} gameNumber={gameNumber} />;
      case "topic-2":
        return <G2ScamSpotter onFinish={handleFinishGame} logEvent={logEventBound} />;
      case "topic-3":
        return <G3AIOrNot onFinish={handleFinishGame} logEvent={logEventBound} {...rounds?.["topic-3"]} gameNumber={gameNumber} />;
      case "topic-5":
        return <G5DigitalShield onFinish={handleFinishGame} logEvent={logEventBound} />;
      case "topic-6":
        return <G6LineSimulation onFinish={handleFinishGame} logEvent={logEventBound} {...rounds?.["topic-6"]} gameNumber={gameNumber} />;
      case FLOW_G13_ID:
        return (
          <G13ScoopStacker
            onFinish={handleFinishGame}
            logEvent={logEventBound}
            learningMode={learningMode}
            resultPopupCovered={resultPopupCovered}
            onSkip={storySkip}
          />
        );
      case "g15":
        return <G15AIChatSimulator onFinish={handleFinishGame} logEvent={logEventBound} {...rounds?.g15} gameNumber={gameNumber} />;
      case "g16":
        return <G16ThinkBeforePost onFinish={handleFinishGame} logEvent={logEventBound} {...rounds?.g16} gameNumber={gameNumber} />;
      case "g17":
        return <G17ScamBreaker onFinish={handleFinishGame} logEvent={logEventBound} onSkip={storySkip} />;
      case "g18":
        return <G18MemoryPads onFinish={handleFinishGame} logEvent={logEventBound} resultPopupCovered={resultPopupCovered} />;
      case "g19":
        return <G19FruitMatch onFinish={handleFinishGame} logEvent={logEventBound} resultPopupCovered={resultPopupCovered} />;
      case "g20":
        return <G20VeggieToss onFinish={handleFinishGame} logEvent={logEventBound} resultPopupCovered={resultPopupCovered} />;
      case "g20k":
        return <G20KVeggieTossKitchen onFinish={handleFinishGame} logEvent={logEventBound} resultPopupCovered={resultPopupCovered} />;
      default:
        return <G1FactCheck onFinish={handleFinishGame} logEvent={logEventBound} />;
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[var(--primary)] rounded-full animate-spin"></div>
        <span className="text-body">กำลังโหลดระบมเกมจำลอง...</span>
      </div>
    );
  }

  return (
    <div className="screen-container p-0 gap-0">
      {/* Game Screen */}
      <div className="flex flex-col flex-1 min-h-0">
        {renderGameContent()}
      </div>
      {scorePrompt && (
        // only the topmost popup dims: the popups under it (the game's game-over popup, then this one) sit beneath its dim
        <SaveScorePopup
          onYes={() => handleSaveScoreChoice(true)}
          onNo={() => handleSaveScoreChoice(false)}
          dim={!nameEntryOpen && !leaderboardOpen}
        />
      )}
      {nameEntryOpen && <NameEntryPopup onSaved={handleNameSaved} dim={!leaderboardOpen} />}
      {leaderboardOpen && <LeaderboardPopup lessonId={lessonId} onFinish={handleLeaderboardFinish} />}
      {scorePopupNext && <LearningScorePopup stars={TEMP_AWARDED_STARS} onNext={handleScoreContinue} />}
    </div>
  );
}
