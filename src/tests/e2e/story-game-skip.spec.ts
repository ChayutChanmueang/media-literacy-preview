import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * "ข้าม" button in the fun games opened from Story Mode (GameSkipButton): G13 ต่อไอติม at the end of
 * "รู้ทันสื่อ รู้ทันเอไอ" and G17 โล่กันโกง in "รู้ทันภัยหลอกลวงออนไลน์". It sits in the game header, shows 5.59 s
 * after play starts, and goes straight to the next step with no popup. Free mode and research mode have none.
 */
type Progress = { learningMode: "flow" | "manual"; flowTrack?: string; currentLessonId: string };

async function openGame(
  page: Page,
  context: BrowserContext,
  baseURL: string,
  lessonId: string,
  progress: Progress,
  appMode: "normal" | "research" = "normal"
) {
  const cookie = (name: string, value: unknown) => ({
    name,
    value: encodeURIComponent(JSON.stringify(value)),
    url: baseURL,
  });
  await context.addCookies([
    cookie("naplab_ml_session", {
      sessionId: `e2e-story-skip-${lessonId}-${progress.learningMode}-${appMode}`,
      ageGroup: "60-69",
      consentGiven: true,
      location: { province: "", district: "", subdistrict: "", source: "manual" },
      deviceMetadata: {},
      createdAt: "2026-01-01T00:00:00.000Z",
    }),
    cookie("naplab_ml_progress", {
      currentStep: "game",
      completedLessons: [],
      stars: {},
      lastUpdated: "2026-01-01T00:00:00.000Z",
      ...progress,
    }),
    { name: "naplab_ml_dev_app_mode", value: appMode, url: baseURL },
  ]);
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));
  await page.goto(`/lessons/${lessonId}/game`);
  await page.getByRole("button", { name: "กดเพื่อเริ่ม" }).click();
}

test("Story Topic 2: G17 skip shows after the wait and goes straight to G19", async ({ page, context, baseURL }) => {
  await openGame(page, context, baseURL!, "g17", { learningMode: "flow", flowTrack: "online-scam", currentLessonId: "g17" });
  const skip = page.getByTestId("game-skip-button");
  await expect(skip).toBeAttached();
  await expect(skip).toBeHidden(); // slot kept, but invisible during the wait
  await expect(skip).toBeVisible({ timeout: 8_000 });
  await skip.click();
  await expect(page).toHaveURL(/\/lessons\/g19\/game$/);
});

test("Story Topic 1: G13 skip goes straight to the course-complete page", async ({ page, context, baseURL }) => {
  await openGame(page, context, baseURL!, "flow-g13", { learningMode: "flow", currentLessonId: "flow-g13" });
  const skip = page.getByTestId("game-skip-button");
  await expect(skip).toBeVisible({ timeout: 8_000 });
  await skip.click();
  await expect(page).toHaveURL(/\/lessons\/complete$/);
  await expect(page.getByRole("button", { name: "ใช่" })).toHaveCount(0); // no "เก็บคะแนน?" popup
});

test("free mode: G17 has no skip button", async ({ page, context, baseURL }) => {
  await openGame(page, context, baseURL!, "g17", { learningMode: "manual", currentLessonId: "g17" });
  await page.waitForTimeout(6_500);
  await expect(page.getByTestId("game-skip-button")).toHaveCount(0);
});

test("research mode: G13 has no skip button", async ({ page, context, baseURL }) => {
  await openGame(
    page,
    context,
    baseURL!,
    "flow-g13",
    { learningMode: "flow", flowTrack: "research", currentLessonId: "flow-g13" },
    "research"
  );
  await page.waitForTimeout(6_500);
  await expect(page.getByTestId("game-skip-button")).toHaveCount(0);
});
