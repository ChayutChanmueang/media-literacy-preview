import { test, expect, type BrowserContext, type Page } from "@playwright/test";

// US-CF-72: a research session past its 8 hours finishes the self-assessment it was in, on its own research link;
// every other page says the time is up. Every /api call is mocked, so no test DB is needed.

const TRACKS = [
  { code: "research", preSet: "sa-v2", postSet: "sa-v2-post", pre: 13, post: 17, onePage: true, choice: "4 เห็นด้วย" },
  { code: "elderly_research_v1", preSet: "sa-v4", postSet: "sa-v4-post", pre: 9, post: 13, onePage: false, choice: "ใช่" },
  { code: "research_v2", preSet: "sa-v2", postSet: "sa-v2-post", pre: 13, post: 17, onePage: false, choice: "เห็นด้วย" },
];

async function mockApi(page: Page) {
  const submissions: Record<string, unknown>[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    if (!request.url().includes("/api/self-assessment")) return route.fulfill({ json: {} });
    if (request.method() !== "POST") return route.fulfill({ json: { status: { pre: false, post: false } } });
    const body = request.postDataJSON();
    submissions.push(body);
    return route.fulfill({
      status: 201,
      json: { submission: { submission_uuid: body.submission_uuid, phase: body.phase, received_at: new Date().toISOString() } },
    });
  });
  return submissions;
}

/** Opens the link as a participant does, then registers on the device without the forms. */
async function start(page: Page, code: string, preDone = false) {
  await page.goto(`/?code=${code}`);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("naplab_ml_session"))).not.toBeNull();
  return page.evaluate((preDone) => {
    const put = (key: string, value: unknown) => {
      localStorage.setItem(key, JSON.stringify(value));
      document.cookie = `${key}=${encodeURIComponent(JSON.stringify(value))}; path=/; max-age=31536000`;
    };
    const session = JSON.parse(localStorage.getItem("naplab_ml_session")!);
    put("naplab_ml_session", { ...session, ageGroup: "61-69", consentGiven: true });
    put("naplab_ml_progress", {
      currentStep: "lessons",
      completedLessons: [],
      stars: {},
      selfAssessment: preDone ? { pre: { q1: 3 } } : {},
      lastUpdated: new Date().toISOString(),
    });
    return session.sessionId as string;
  }, preDone);
}

/** As 8 hours later: the session's own expiry has passed and the browser dropped the two 8-hour cookies. */
async function expire(page: Page, context: BrowserContext) {
  await page.evaluate(() => {
    const session = { ...JSON.parse(localStorage.getItem("naplab_ml_session")!), modeExpiresAt: Date.now() - 1000 };
    localStorage.setItem("naplab_ml_session", JSON.stringify(session));
    document.cookie = `naplab_ml_session=${encodeURIComponent(JSON.stringify(session))}; path=/; max-age=31536000`;
  });
  await context.clearCookies({ name: "naplab_ml_app_mode" });
  await context.clearCookies({ name: "naplab_ml_cohort_code" });
}

const sessionOf = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_session")!));
const returnToTab = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));
const timeUp = (page: Page) => page.getByText("หมดเวลาแล้ว", { exact: true });

async function expectTimeUp(page: Page) {
  await expect(page).toHaveURL(/\/session-expired$/);
  await expect(timeUp(page)).toBeVisible();
}

async function answer(page: Page, track: (typeof TRACKS)[number], total: number, from: number, to: number) {
  for (let n = from; n <= to; n++) {
    if (!track.onePage) await expect(page.getByText(`ข้อที่ ${n} จาก ${total}`, { exact: true })).toBeVisible();
    const choice = page
      .getByRole("radiogroup")
      .nth(track.onePage ? n - 1 : 0)
      .getByRole("radio", { name: track.choice, exact: true });
    await expect(async () => {
      await choice.click();
      await expect(choice).toBeChecked({ timeout: 200 });
    }).toPass();
  }
}

test.describe("an unfinished self-assessment is finished after the 8 hours", () => {
  test.describe.configure({ timeout: 150_000 }); // up to 17 questions with a 2-second countdown each

  for (const track of TRACKS) {
    for (const phase of ["pre", "post"] as const) {
      test(`${track.code} ${phase}`, async ({ page, context }) => {
        const total = track[phase];
        const submissions = await mockApi(page);
        const sessionId = await start(page, track.code, phase === "post");
        await page.goto(`/self-assessment/${phase}/questions`);
        await answer(page, track, total, 1, 3);
        const answered = () =>
          page.evaluate(
            (phase) => Object.keys(JSON.parse(localStorage.getItem(`naplab_ml_sa_draft_${phase}`) ?? "{}").answers ?? {}).length,
            phase,
          );
        await expect.poll(answered).toBe(3);

        await expire(page, context);
        await returnToTab(page);
        await page.reload();
        await expect(page).toHaveURL(new RegExp(`/self-assessment/${phase}/questions$`));
        if (track.onePage) await expect(page.getByRole("radio", { checked: true })).toHaveCount(3);
        await answer(page, track, total, 4, total);
        if (track.onePage) await page.getByRole("button", { name: "ต่อไป", exact: true }).click();

        await expect(page).toHaveURL(new RegExp(`/self-assessment/${phase}/complete$`));
        await expect.poll(() => submissions.length).toBe(1);
        expect(submissions[0]).toMatchObject({
          session_id: sessionId,
          phase,
          item_set: phase === "pre" ? track.preSet : track.postSet,
          app_mode: "research",
          research_track: track.code,
        });
        expect(Object.keys(submissions[0].answers as object)).toHaveLength(total);

        // The thank-you page survives a refresh; going on from the pre-test ends the visit
        await page.reload();
        await expect(page).toHaveURL(new RegExp(`/self-assessment/${phase}/complete$`));
        await page.goto(phase === "pre" ? "/lessons" : "/lessons/complete");
        if (phase === "pre") await expectTimeUp(page);
        else await expect(page).toHaveURL(/\/lessons\/complete$/);
        expect((await sessionOf(page)).sessionId).toBe(sessionId);
      });
    }
  }

  test("cookies cleared as well: goes back to the unfinished questions", async ({ page, context }) => {
    await mockApi(page);
    const track = TRACKS[1];
    const sessionId = await start(page, track.code);
    await page.goto("/self-assessment/pre/questions");
    await answer(page, track, 9, 1, 2);
    await expect(page.getByText("ข้อที่ 3 จาก 9", { exact: true })).toBeVisible();
    await expire(page, context);
    await context.clearCookies();
    await page.reload();
    await expect(page).toHaveURL(/\/self-assessment\/pre\/questions$/);
    await expect(page.getByText("ข้อที่ 3 จาก 9", { exact: true })).toBeVisible();
    expect((await sessionOf(page)).sessionId).toBe(sessionId);
  });
});

test.describe("the time-is-up page", () => {
  for (const { code } of TRACKS) {
    test(`${code}: shown on a tab return and a refresh, once, and the link starts again`, async ({ page, context }) => {
      await mockApi(page);
      const sessionId = await start(page, code, true);
      await page.goto("/lessons");
      await expire(page, context);
      await returnToTab(page);
      await expectTimeUp(page);
      await expect(page.getByText("หรือสแกน QR อีกครั้ง")).toBeVisible();

      await page.waitForLoadState("load");
      let loads = 0;
      page.on("load", () => loads++);
      await page.waitForTimeout(2500);
      expect(loads).toBe(0); // no reload loop
      await page.reload();
      await expectTimeUp(page);
      expect((await sessionOf(page)).sessionId).toBe(sessionId);

      await page.goto(`/?code=${code}`);
      await expect.poll(async () => (await sessionOf(page))?.sessionId).not.toBe(sessionId);
      const session = await sessionOf(page);
      expect(session.appMode).toBe("research");
      expect(session.modeExpiresAt).toBeGreaterThan(Date.now());
    });
  }

  test("moving inside the app after the expiry", async ({ page, context }) => {
    await mockApi(page);
    await start(page, "research_v2");
    await page.goto("/self-assessment/pre");
    await expire(page, context);
    await page.getByRole("button").last().click(); // on to the questions, nothing answered yet
    await expectTimeUp(page);
  });

  test("going home from the menu after the expiry opens normal mode, not a new research session", async ({ page, context }) => {
    await mockApi(page);
    const sessionId = await start(page, "research_v2");
    await page.goto("/self-assessment/pre"); // unlike /lessons it doesn't move on by itself
    await expire(page, context);
    await page.getByLabel("เปิดเมนู").first().click();
    await page.getByRole("button", { name: /หน้าแรก/ }).first().click();
    await expect.poll(async () => (await sessionOf(page).catch(() => null))?.appMode).toBe("normal");
    await expect(page).toHaveURL(/\/$/);
    expect((await sessionOf(page)).sessionId).not.toBe(sessionId);
  });

  test("only opens for an expired session", async ({ page }) => {
    await mockApi(page);
    await page.goto("/session-expired");
    await expect(page).toHaveURL(/\/$/);
    await start(page, "research");
    await page.goto("/session-expired");
    await expect(timeUp(page)).toHaveCount(0);
  });

  test("normal mode has no self-assessment", async ({ page }) => {
    await mockApi(page);
    await start(page, "normal");
    await page.goto("/self-assessment/pre/questions");
    await expect(page).not.toHaveURL(/self-assessment/);
  });
});
