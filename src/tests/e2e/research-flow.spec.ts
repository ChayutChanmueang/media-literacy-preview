import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * โหมดวิจัย (US-CF-56, US-CF-57): โจทย์คงที่ ไม่มี popup ยืนยันหลังการ์ดหัวข้อ ไม่มีหน้าเริ่มเกม ไม่มีเกมต่อไอติม
 * เล่นทั้งสายตั้งแต่การ์ดแรกจนถึงแบบประเมินหลังเรียน; โหมดปกติต้องยังมีหน้าเริ่มเกม
 */
async function setup(page: Page, context: BrowserContext, baseURL: string, appMode: "normal" | "research", progress: object) {
  await context.addCookies([
    {
      name: "naplab_ml_session",
      value: encodeURIComponent(JSON.stringify({
        sessionId: `e2e-research-flow-${appMode}`,
        ageGroup: "60-69",
        consentGiven: true,
        location: { province: "", district: "", subdistrict: "", source: "manual" },
        deviceMetadata: {},
        createdAt: "2026-01-01T00:00:00.000Z",
      })),
      url: baseURL,
    },
    { name: "naplab_ml_dev_app_mode", value: appMode, url: baseURL },
  ]);
  await context.addInitScript((value) => {
    if (!localStorage.getItem("naplab_ml_progress")) localStorage.setItem("naplab_ml_progress", value);
  }, JSON.stringify({ completedLessons: [], lastUpdated: "2026-01-01T00:00:00.000Z", ...progress }));
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));
}

const PRE_DONE = { selfAssessment: { pre: { q1: 3 } } };
const ALL_STARS = { g16: 3, "topic-3": 3, g15: 3, "topic-1": 3, "topic-6": 3 };
const tap = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click({ timeout: 30_000 });
const startButton = (page: Page) => page.getByRole("button", { name: "กดเพื่อเริ่ม" });

/** ปิด popup คะแนนแล้วรอหน้าเกม/การ์ดถัดไป */
async function finishGame(page: Page, nextPath: string) {
  const stars = page.getByRole("img", { name: /จาก 3 ดาว/ });
  await expect(stars).toBeVisible();
  await page.getByRole("button", { name: /ต่อไป|ไปต่อ/ }).last().click();
  await expect(page).toHaveURL(new RegExp(`${nextPath}$`));
}

test("research mode: one tap from the topic card to the first item, fixed rounds, then the post-test", async ({ page, context, baseURL }) => {
  test.setTimeout(240_000);
  await setup(page, context, baseURL!, "research", { currentStep: "lessons", stars: {}, ...PRE_DONE });
  await page.goto("/lessons");
  await expect(page).toHaveURL(/section-media-ai\/section$/);
  await tap(page, "ต่อไป");

  // G16
  await expect(page).toHaveURL(/\/g16\/game$/);
  await expect(page.getByText("เกมที่ 1", { exact: true })).toBeVisible();
  await expect(page.getByText("โพสต์ที่ 1 จาก 2", { exact: true })).toBeVisible();
  await expect(page.getByText("สร้างโพสต์")).toHaveCount(0);
  await expect(page.getByText("เชียงใหม่", { exact: false }).first()).toBeVisible();
  await expect(startButton(page)).toHaveCount(0);
  await tap(page, "ไม่โพสต์");
  await tap(page, "กดเพื่อไปต่อ");
  await expect(page.getByText("โพสต์ที่ 2 จาก 2", { exact: true })).toBeVisible();
  await tap(page, "โพสต์เลย");
  await tap(page, "กดเพื่อไปต่อ");
  await finishGame(page, "/topic-3/game");

  // G3
  for (const [i, answer] of ["ปลอม", "จริง", "ปลอม"].entries()) {
    await expect(page.getByAltText("Question media")).toBeVisible();
    await expect(page.getByText("เกมที่ 2", { exact: true })).toBeVisible();
    await expect(page.getByText(`รูปที่ ${i + 1}/3`, { exact: true })).toBeVisible();
    await tap(page, answer);
    await expect(page.getByText("ถูกต้อง", { exact: true })).toBeVisible();
    await tap(page, "กดเพื่อไปต่อ");
  }
  await finishGame(page, "/g15/game");

  // G15: 3 topics offered, one question ends the game
  const prompt = page.getByText("เลือกคำถาม 1 ข้อ");
  await expect(prompt).toBeVisible();
  await expect(page.getByText("เกมที่ 3", { exact: true })).toBeVisible();
  const chips = prompt.locator("..").getByRole("button");
  await expect(chips).toHaveCount(3);
  await chips.first().click();
  await tap(page, "กดเพื่อไปต่อ"); // reading → end page
  await expect(page.getByText("ถามครบแล้ว", { exact: true })).toBeVisible();
  await tap(page, "กดเพื่อไปต่อ");
  await finishGame(page, "/section-online-scam/section");

  // the second card keeps its 60 s wait — go on to its game as the resume link would
  await expect(page.getByText("หยุดรอ")).toBeVisible();
  await page.goto("/lessons/topic-1/game");
  for (const [i, answer] of ["ปลอม", "จริง"].entries()) {
    await expect(page.getByText("เกมที่ 4", { exact: true })).toBeVisible();
    await expect(page.getByText(`ข้อความที่ ${i + 1}/2`, { exact: true })).toBeVisible();
    await tap(page, answer);
    await expect(page.getByText("ถูกต้อง", { exact: true })).toBeVisible();
    await tap(page, "กดเพื่อไปต่อ");
  }
  await finishGame(page, "/topic-6/game");

  // G6: the chat plays by itself without the intro page
  for (let i = 0; i < 2; i++) {
    await expect(page.getByText("เกมที่ 5", { exact: true })).toBeVisible();
    await expect(page.getByText(`แชทที่ ${i + 1}/2`, { exact: true })).toBeVisible();
    await tap(page, "หยุดคิด");
    await tap(page, "กดเพื่อไปต่อ");
  }
  await finishGame(page, "/self-assessment/post");

  // closed and opened again: back to the post-test, not a game
  await page.goto("/lessons");
  await expect(page).toHaveURL(/\/self-assessment\/post$/);
});

test("research mode: a second tap on the topic card's button does not answer the first item", async ({ page, context, baseURL }) => {
  await setup(page, context, baseURL!, "research", { currentStep: "lessons", stars: {}, ...PRE_DONE });
  await page.goto("/lessons");
  const next = page.getByRole("button", { name: "ต่อไป", exact: true });
  await next.click({ trial: true, timeout: 20_000 });
  const box = (await next.boundingBox())!;
  const at = [box.x + box.width * 0.7, box.y + box.height / 2] as const;
  await page.mouse.click(...at);
  await expect(page.getByRole("button", { name: "ไม่โพสต์", exact: true })).toBeVisible();
  await page.mouse.click(...at);
  await expect(page.getByTestId("opening-tap-guard")).toHaveCount(0);
  await expect(page.getByText("ท่านเลือก", { exact: false })).toHaveCount(0);
  await page.mouse.click(...at); // the same spot answers once the guard is gone
  await expect(page.getByText("ท่านเลือก", { exact: false })).toBeVisible();
});

test("research mode: someone left in G13 when it was removed goes to the post-test", async ({ page, context, baseURL }) => {
  await setup(page, context, baseURL!, "research", {
    currentStep: "game", currentLessonId: "flow-g13", learningMode: "flow", flowTrack: "research", stars: ALL_STARS, ...PRE_DONE,
  });
  await page.goto("/lessons");
  await expect(page).toHaveURL(/\/self-assessment\/post$/);
});

test("normal mode: the same games still open on their intro page and keep their round length", async ({ page, context, baseURL }) => {
  await setup(page, context, baseURL!, "normal", { currentStep: "lessons", stars: {}, learningMode: "manual" });
  for (const lessonId of ["topic-1", "topic-3", "topic-6", "g15", "g16"]) {
    await page.goto(`/lessons/${lessonId}/game`);
    await expect(startButton(page)).toBeVisible();
    if (lessonId === "topic-1") {
      await startButton(page).click();
      await expect(page.getByRole("button", { name: "ไม่แน่ใจ", exact: true })).toBeVisible();
      await expect(page.getByText(/เกมที่|ข้อความที่ \d/)).toHaveCount(0);
    }
    if (lessonId === "topic-6") {
      await startButton(page).click();
      await expect(page.getByRole("button", { name: "หยุดคิด", exact: true })).toBeVisible();
      await expect(page.getByText(/เกมที่|แชทที่ \d/)).toHaveCount(0);
    }
    if (lessonId === "g15") {
      await startButton(page).click();
      await expect(page.getByText("เลือกคำถาม 1 ข้อ")).toBeVisible();
      await expect(page.getByText(/เกมที่/)).toHaveCount(0);
    }
    if (lessonId === "topic-3") {
      await startButton(page).click();
      await expect(page.getByAltText("Question media")).toBeVisible();
      await expect(page.getByText(/เกมที่|รูปที่/)).toHaveCount(0);
    }
  }
  await startButton(page).click();
  await expect(page.getByText(/ที่ 1 จาก 6 — ควรโพสต์ไหม\?/)).toBeVisible();
  await expect(page.getByText(/^(สร้างโพสต์|แสดงความคิดเห็น)$/)).toBeVisible();
  await expect(page.getByText(/เกมที่/)).toHaveCount(0);
});
