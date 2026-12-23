import { expect, test, type BrowserContext } from "@playwright/test";

/**
 * โหมดวิจัย: หน้าที่ไม่มี top bar (หน้าแรก / หน้าเล่นเกม) มีปุ่ม ☰ ลอยมุมซ้ายบนที่เปิด drawer เมนูเดียวกับ header
 * โหมดปกติไม่มีปุ่มนี้ และหน้าที่มี top bar อยู่แล้วก็ไม่มี
 */
async function setup(context: BrowserContext, baseURL: string, appMode: "normal" | "research", elderly = false) {
  await context.addCookies([
    {
      name: "naplab_ml_session",
      value: encodeURIComponent(JSON.stringify({
        sessionId: `e2e-floating-menu-${appMode}`,
        ageGroup: "60-69",
        consentGiven: true,
        location: { province: "", district: "", subdistrict: "", source: "manual" },
        deviceMetadata: {},
        createdAt: "2026-01-01T00:00:00.000Z",
        ...(elderly ? { researchTrack: "elderly_research_v1" } : {}),
      })),
      url: baseURL,
    },
    { name: "naplab_ml_dev_app_mode", value: appMode, url: baseURL },
    { name: "naplab_ml_app_mode", value: appMode, url: baseURL },
    ...(elderly ? [{ name: "naplab_ml_cohort_code", value: "elderly_research_v1", url: baseURL }] : []),
  ]);
}

test("research mode: floating ☰ on header-less pages opens the drawer", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "research");
  await page.route("**/api/action-logs", (route) => route.fulfill({ status: 200, json: {} }));
  const floating = page.getByTestId("floating-menu-button");

  for (const path of ["/", "/lessons/topic-1/game", "/lessons/g18/game"]) {
    await page.goto(path);
    await expect(floating).toBeVisible();
  }

  await floating.click();
  const drawer = page.getByRole("dialog", { name: "เมนู" });
  await expect(drawer).toBeInViewport();
  await expect(drawer.getByRole("button", { name: "ไปหน้าแรก" })).toBeVisible();

  // หน้าที่มี top bar ใช้ ☰ ใน header ตามเดิม
  await page.goto("/lessons");
  await expect(page.getByRole("button", { name: "เปิดเมนู" })).toHaveCount(1);
  await expect(floating).toHaveCount(0);
});

/** แบบประเมินก่อนเรียนส่งแล้ว (progress.selfAssessment.pre) — ตั้งครั้งเดียว ไม่ทับ progress ที่หน้าเว็บบันทึกต่อ */
async function markPreDone(context: BrowserContext) {
  await context.addInitScript(() => {
    const key = "naplab_ml_progress";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      currentStep: "game", completedLessons: [], stars: {}, currentLessonId: "topic-1",
      lastUpdated: "2026-01-01T00:00:00.000Z", selfAssessment: { pre: { q1: 3 } },
    }));
  });
}

test("research mode: staff skip in the drawer skips the current game", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "research");
  await markPreDone(context);
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));
  await page.goto("/lessons/topic-1/game");
  await page.getByTestId("floating-menu-button").click();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByTestId("staff-skip-step").click();
  // straight on to the next step: no score / game-over popup in between (stars are still awarded)
  await expect(page).not.toHaveURL(/\/lessons\/topic-1\/game$/);
  await expect(page.getByRole("img", { name: /จาก 3 ดาว/ })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_progress")!).stars["topic-1"])).toBeDefined();
});

test("research mode: staff skip to the post-test", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "research");
  await markPreDone(context);
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));
  await page.goto("/lessons/g18/game");
  await page.getByTestId("floating-menu-button").click();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByTestId("staff-skip-to-post-test").click();
  await expect(page).toHaveURL(/\/self-assessment\/post$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_progress")!).currentStep)).toBe("post-test");
});

test("research mode: staff buttons hidden on the post-test page; post-test needs the pre-test", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "research");
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, json: {} }));

  // /consent itself redirects a registered session on to the pre-test, so only the post-test is checked here
  for (const path of ["/self-assessment/post"]) {
    await page.goto(path);
    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    await expect(page.getByRole("dialog", { name: "เมนู" })).toBeInViewport();
    await expect(page.getByTestId("staff-skip-step")).toHaveCount(0);
    await expect(page.getByTestId("staff-skip-to-post-test")).toHaveCount(0);
  }

  // pre-test not done yet → skipping to the post-test is disabled (its answers would have no pre to pair with)
  await page.goto("/lessons/topic-1/game");
  await page.getByTestId("floating-menu-button").click();
  await expect(page.getByTestId("staff-skip-step")).toBeEnabled();
  await expect(page.getByTestId("staff-skip-to-post-test")).toBeDisabled();
});

test("research mode: staff can skip the pre-test, and its filled answers are sent as a dev skip (US-CF-68)", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "research");
  const sent: { is_dev_skip?: boolean; phase?: string }[] = [];
  await page.route("**/api/**", (route) => {
    if (route.request().url().includes("/api/self-assessment") && route.request().method() === "POST") {
      sent.push(route.request().postDataJSON());
    }
    return route.fulfill({ status: 200, json: {} });
  });
  const skipStep = async () => {
    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    await expect(page.getByTestId("staff-skip-to-post-test")).toBeDisabled(); // no pre-test yet
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByTestId("staff-skip-step").click();
  };

  await page.goto("/self-assessment/pre");
  await skipStep();
  await expect(page).toHaveURL(/\/self-assessment\/pre\/questions$/);
  await skipStep();
  await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  expect(sent[0]).toMatchObject({ phase: "pre", is_dev_skip: true });
});

test("normal mode: no floating ☰", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "normal");
  await page.route("**/api/action-logs", (route) => route.fulfill({ status: 200, json: {} }));
  for (const path of ["/", "/lessons/topic-1/game"]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "กดเพื่อเริ่ม" }).first()).toBeVisible();
    await expect(page.getByTestId("floating-menu-button")).toHaveCount(0);
  }
  await page.goto("/lessons");
  await page.getByRole("button", { name: "เปิดเมนู" }).click();
  await expect(page.getByTestId("staff-skip-step")).toHaveCount(0);
});

test("elderly_research_v1: the menu makes text smaller, larger and normal again, and remembers it", async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, "research", true);
  await page.route("**/api/action-logs", (route) => route.fulfill({ status: 200, json: {} }));
  const drawer = page.getByRole("dialog", { name: "เมนู" });
  const home = drawer.getByRole("button", { name: "ไปหน้าแรก" });
  const px = () => home.evaluate((el) => Math.round(parseFloat(getComputedStyle(el).fontSize)));

  await page.goto("/");
  await page.getByTestId("floating-menu-button").click();
  const smaller = drawer.getByRole("button", { name: "เล็กลง" });
  const larger = drawer.getByRole("button", { name: "ใหญ่ขึ้น" });
  const normal = drawer.getByRole("button", { name: "ขนาดปกติ" });
  expect(await px()).toBe(18); // 90% of 20px (US-CF-64)
  await expect(normal).toBeDisabled();

  for (let i = 0; i < 4; i++) await smaller.click();
  expect(await px()).toBe(10); // 50%
  await expect(smaller).toBeDisabled();

  for (let i = 0; i < 8; i++) await larger.click();
  expect(await px()).toBe(26);
  await expect(larger).toBeDisabled();

  await page.reload();
  await page.getByTestId("floating-menu-button").click();
  expect(await px()).toBe(26);

  // 100% is a pick like any other now, so it is remembered too
  for (let i = 0; i < 3; i++) await smaller.click();
  await page.reload();
  await page.getByTestId("floating-menu-button").click();
  expect(await px()).toBe(20);

  await normal.click();
  expect(await px()).toBe(18);
});

for (const mode of ["normal", "research"] as const) test(`${mode}: no text size buttons, and a saved size changes nothing`, async ({ page, context, baseURL }) => {
  await setup(context, baseURL!, mode);
  await context.addCookies([{ name: "naplab_ml_text_size", value: "130", url: baseURL! }]);
  await page.route("**/api/action-logs", (route) => route.fulfill({ status: 200, json: {} }));
  await page.goto(mode === "normal" ? "/lessons" : "/self-assessment/pre");
  await page.getByRole("button", { name: "เปิดเมนู" }).click();
  const drawer = page.getByRole("dialog", { name: "เมนู" });
  const home = drawer.getByRole("button", { name: "ไปหน้าแรก" });
  await expect(home).toBeVisible();
  await expect(drawer.getByRole("button", { name: "ใหญ่ขึ้น" })).toHaveCount(0);
  expect(await home.evaluate((el) => getComputedStyle(el).fontSize)).toBe("20px");
});
