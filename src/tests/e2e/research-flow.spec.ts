import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const ELDERLY = "elderly_research_v1";
type Mode = "normal" | "research" | typeof ELDERLY;

/**
 * สาย elderly_research_v1 (US-CF-56, US-CF-57): โจทย์คงที่ ไม่มี popup ยืนยันหลังการ์ดหัวข้อ ไม่มีหน้าเริ่มเกม ไม่มีเกมต่อไอติม
 * เล่นทั้งสายตั้งแต่การ์ดแรกจนถึงแบบประเมินหลังเรียน; โหมดปกติและ ?code=research ต้องยังเหมือน 0.32.5
 */
async function setup(page: Page, context: BrowserContext, baseURL: string, mode: Mode, progress: object) {
  await context.addCookies([
    {
      name: "naplab_ml_session",
      value: encodeURIComponent(JSON.stringify({
        sessionId: `e2e-research-flow-${mode}`,
        ageGroup: "60-69",
        consentGiven: true,
        location: { province: "", district: "", subdistrict: "", source: "manual" },
        deviceMetadata: {},
        createdAt: "2026-01-01T00:00:00.000Z",
        ...(mode === ELDERLY ? { researchTrack: ELDERLY } : {}),
      })),
      url: baseURL,
    },
    { name: "naplab_ml_dev_app_mode", value: mode === "normal" ? "normal" : "research", url: baseURL },
    { name: "naplab_ml_app_mode", value: mode === "normal" ? "normal" : "research", url: baseURL },
    ...(mode === "normal" ? [] : [{ name: "naplab_ml_cohort_code", value: mode, url: baseURL }]),
  ]);
  await context.addInitScript((value) => {
    if (!localStorage.getItem("naplab_ml_progress")) localStorage.setItem("naplab_ml_progress", value);
  }, JSON.stringify({ completedLessons: [], lastUpdated: "2026-01-01T00:00:00.000Z", ...progress }));
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));
}

const PRE_DONE = { selfAssessment: { pre: { q1: 3 } } };
const tap = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click({ timeout: 30_000 });
const startButton = (page: Page) => page.getByRole("button", { name: "กดเพื่อเริ่ม" });

/** ปิด popup คะแนนแล้วรอหน้าเกม/การ์ดถัดไป */
async function finishGame(page: Page, nextPath: string) {
  const stars = page.getByRole("img", { name: /จาก 3 ดาว/ });
  await expect(stars).toBeVisible();
  await page.getByRole("button", { name: /ต่อไป|ไปต่อ/ }).last().click();
  await expect(page).toHaveURL(new RegExp(`${nextPath}$`));
}

test("elderly_research_v1: one tap from the topic card to the first item, fixed rounds, then the post-test", async ({ page, context, baseURL }) => {
  test.setTimeout(300_000);
  await setup(page, context, baseURL!, ELDERLY, { currentStep: "lessons", stars: {}, ...PRE_DONE });
  await page.goto("/lessons");
  await expect(page).toHaveURL(/section-media-ai\/section$/);
  // the first card waits 10 s (US-CF-68, was 60 s in US-CF-66), and a reload carries on instead of starting over
  const bar = page.getByTestId("button-cooldown-bar");
  await expect(page.getByText("หยุดรอ")).toBeVisible();
  await expect(bar).toHaveAttribute("style", /10000ms|10s/);
  await page.waitForTimeout(3000);
  await page.reload();
  await expect(bar).toHaveAttribute("style", /[ :][5-7]\d{3}ms|[ :][5-7](\.\d+)?s/);
  await page.getByRole("button", { name: "ต่อไป", exact: true }).click({ timeout: 20_000 });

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
  await finishGame(page, "/topic-1/game"); // no second card (US-CF-67)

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

test("elderly_research_v1: a second tap on the topic card's button does not answer the first item", async ({ page, context, baseURL }) => {
  await setup(page, context, baseURL!, ELDERLY, { currentStep: "lessons", stars: {}, ...PRE_DONE });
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

for (const mode of ["normal", "research"] as const) test(`${mode}: the same games still open on their intro page and keep their round length`, async ({ page, context, baseURL }) => {
  await setup(page, context, baseURL!, mode, { currentStep: "lessons", stars: {}, learningMode: "manual", ...PRE_DONE });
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

test("research: card, popup, games and G13, then the 17-question post-test and the end, as in 0.32.5", async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  await setup(page, context, baseURL!, "research", { currentStep: "lessons", stars: {}, ...PRE_DONE });
  await page.goto("/lessons");
  await expect(page).toHaveURL(/section-media-ai\/section$/);
  await tap(page, "ต่อไป");
  await expect(page.getByText("ต้องการไปเล่นเกมต่อเลยหรือไม่?")).toBeVisible();
  await tap(page, "ใช่");

  const staffSkip = async () => {
    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByTestId("staff-skip-step").click();
  };
  for (const id of ["g16", "topic-3", "g15", "section-online-scam", "topic-1", "topic-6", "flow-g13"]) {
    await expect(page).toHaveURL(new RegExp(`/lessons/${id}/(game|section)$`));
    if (id === "section-online-scam") {
      await expect(page.getByTestId("button-cooldown-bar")).toHaveAttribute("style", /60000ms|60s/);
    }
    if (id === "flow-g13") {
      // G13 saves no stars: closed and opened again, the player comes back to it
      await page.goto("/lessons");
      await expect(page).toHaveURL(/\/flow-g13\/game$/);
    }
    await staffSkip();
  }

  await expect(page).toHaveURL(/\/self-assessment\/post$/);
  await tap(page, "กดเพื่อเริ่ม");
  const groups = page.getByRole("radiogroup");
  await expect(groups).toHaveCount(17);
  for (let i = 0; i < 17; i++) await groups.nth(i).getByRole("radio", { name: /^4 / }).click();
  await tap(page, "ต่อไป");
  await expect(page).toHaveURL(/\/self-assessment\/post\/complete$/);
  await page.goto("/lessons");
  await expect(page).toHaveURL(/\/lessons\/complete$/);
});

test("links: each opens its own version, switching starts a new session, and lost cookies keep the elderly one", async ({ page, context }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));
  // null while the page is reloading itself
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_session") ?? "null")).catch(() => null);
  const version = (name: string) => page.getByText(new RegExp(`\\(${name}\\)$`));
  const textFit = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--text-fit"));
  /** Registers the person and gives them one finished game. */
  const register = () =>
    page.evaluate(() => {
      const session = { ...JSON.parse(localStorage.getItem("naplab_ml_session")!), ageGroup: "60-69", consentGiven: true };
      localStorage.setItem("naplab_ml_session", JSON.stringify(session));
      document.cookie = `naplab_ml_session=${encodeURIComponent(JSON.stringify(session))}; path=/`;
      const progress = { currentStep: "game", completedLessons: [], stars: { g16: 3 }, selfAssessment: { pre: { q1: 3 } } };
      localStorage.setItem("naplab_ml_progress", JSON.stringify(progress));
      document.cookie = `naplab_ml_progress=${encodeURIComponent(JSON.stringify(progress))}; path=/`;
    });

  await page.goto("/?code=Elderly_Research_V1");
  await expect(version(ELDERLY)).toBeVisible();
  expect(await textFit()).toBe("0.9");
  await expect.poll(async () => (await stored())?.researchTrack).toBe(ELDERLY);
  await register();
  const elderly = (await stored()).sessionId;

  // refreshed, then opened from the plain address
  await page.reload();
  await page.goto("/");
  await expect(version(ELDERLY)).toBeVisible();
  expect((await stored()).sessionId).toBe(elderly);

  // the mode and cohort cookies were cleared while the eight-hour session is still active
  await context.clearCookies({ name: "naplab_ml_app_mode" });
  await context.clearCookies({ name: "naplab_ml_cohort_code" });
  await page.goto("/lessons");
  await expect(page).toHaveURL(/\/topic-3\/game$/);
  await expect(page.getByText("เกมที่ 2", { exact: true })).toBeVisible();

  // every cookie cleared, localStorage kept
  await context.clearCookies();
  await page.goto("/");
  await expect(version(ELDERLY)).toBeVisible();
  await expect.poll(async () => (await stored())?.sessionId).toBe(elderly);
  await expect.poll(textFit).toBe("0.9");

  await page.goto("/?code=research");
  await expect(version("research")).toBeVisible();
  expect(await textFit()).toBe("");
  await expect.poll(async () => (await stored())?.sessionId).not.toBe(elderly);
  expect((await stored()).researchTrack).toBeUndefined();
  await register();
  const research = (await stored()).sessionId;

  await page.goto("/?code=elderly_research_v1");
  await expect(version(ELDERLY)).toBeVisible();
  await expect.poll(async () => (await stored())?.researchTrack).toBe(ELDERLY);
  expect((await stored()).sessionId).not.toBe(research);
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_progress") ?? "{}"));
  expect(progress.stars ?? {}).toEqual({});

  await page.goto("/?code=normal");
  await expect(page).toHaveURL("http://localhost:3000/");
  await expect.poll(async () => (await stored())?.appMode).toBe("normal");
  expect((await stored()).researchTrack).toBeUndefined();
  expect((await stored()).modeExpiresAt).toBeUndefined();

  await page.goto("/?code=unknown");
  await expect(version("normal")).toBeVisible();
});
