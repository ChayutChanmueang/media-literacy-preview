import { leaderboardScoreService } from "@/services/leaderboardScoreService";
import { progressService } from "@/services/progressService";
import { selfAssessmentService } from "@/services/selfAssessmentService";
import { FLOW_POST_TEST_PATH } from "@/lib/flow";

/**
 * "กดเพื่อเสร็จสิ้น" on a fun game's leaderboard (page or G13's LeaderboardPopup): drop anything still
 * pending, then free mode → back to the game list, Flow → the course-complete page (research mode: the post-test
 * first, if not done yet). Returns the path to go to.
 */
export function finishFunGame(gid: string | undefined): string {
  // nothing should be left pending once the player leaves (the popup's "ไม่" already dropped it)
  if (gid) leaderboardScoreService.clearPendingScore(gid);
  const progress = progressService.getProgress();
  // โหมดอิสระ: เกมสนุกเป็นหมวดเดี่ยว ไม่ใช่ปลายทาง Flow จึงกลับหน้าหมวดหมู่แทนหน้าจบคอร์ส
  if (progress?.learningMode === "manual") {
    progressService.saveProgress({ ...progress, currentStep: "lessons", currentLessonId: undefined });
    return "/lessons";
  }
  // โหมดวิจัย: เกมสนุกไม่อยู่ในสายแล้ว (US-CF-56) แต่ผู้ที่เปิด G13 ค้างไว้ตอน deploy ยังจบเกมแล้วไปแบบประเมินหลังเรียนได้
  if (progressService.getAppMode() === "research" && !selfAssessmentService.hasCompleted("post")) {
    progressService.saveProgress({ ...progress, currentStep: "post-test", currentLessonId: undefined });
    return FLOW_POST_TEST_PATH;
  }
  progressService.saveProgress({ ...progress, currentStep: "complete", currentLessonId: undefined });
  return "/lessons/complete";
}
