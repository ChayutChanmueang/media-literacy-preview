import { test, expect, type Browser, type Page, type BrowserContext, type Route } from "@playwright/test";

// Research-mode pre/post self-assessment (US-DATA-03 Task-19, docs/software/10-research-pre-post-backend.md 9.5).
// Needs a server started with APP_MODE=research, e.g.
//   npm run build && APP_MODE=research npx next start -p 3100
//   E2E_BASE_URL=http://localhost:3100 npx playwright test self-assessment
// Every /api call is mocked, so no test DB is needed.

type SubmissionBody = {
  submission_uuid: string;
  phase: string;
  answers: Record<string, number>;
  item_order: string[];
  is_dev_skip: boolean;
};

// Reads the mode label on the landing page in a throwaway context: the landing page creates an unconsented
// session in localStorage, which would win over the session cookie the tests seed.
async function isResearchMode(browser: Browser) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  try {
    const page = await context.newPage();
    await page.goto("/");
    const mode = page.getByText(/\((research|normal)\)/);
    await expect(mode).toBeVisible();
    return (await mode.textContent())?.includes("research") ?? false;
  } finally {
    await context.close();
  }
}

/** Skips onboarding: a consented session cookie, as /consent/location would leave it. */
async function addSession(context: BrowserContext, extra: Record<string, unknown> = {}) {
  const session = {
    sessionId: crypto.randomUUID(),
    ageGroup: "61-69",
    consentGiven: true,
    location: { province: "เชียงใหม่", district: "เมืองเชียงใหม่", subdistrict: "ศรีภูมิ", source: "manual" },
    createdAt: new Date().toISOString(),
    ...extra,
  };
  await context.addCookies([
    { name: "naplab_ml_session", value: encodeURIComponent(JSON.stringify(session)), url: test.info().project.use.baseURL! },
  ]);
}

/** Mocks every API; POST /api/self-assessment goes to `onSubmit` (default: saved, 201). */
async function mockApi(page: Page, onSubmit?: (route: Route, body: SubmissionBody) => Promise<void>) {
  const submissions: SubmissionBody[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    if (request.url().includes("/api/self-assessment") && request.method() === "POST") {
      const body = request.postDataJSON() as SubmissionBody;
      if (onSubmit) return onSubmit(route, body);
      submissions.push(body);
      return route.fulfill({
        status: 201,
        json: { submission: { submission_uuid: body.submission_uuid, phase: body.phase, received_at: new Date().toISOString() } },
      });
    }
    if (request.url().includes("/api/self-assessment")) return route.fulfill({ json: { status: { pre: false, post: false } } });
    return route.fulfill({ json: {} });
  });
  return submissions;
}

const counter = (page: Page, n: number, total = 13) => page.getByText(`ข้อที่ ${n} จาก ${total}`, { exact: true });
const choice = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });

/** Taps a choice until it registers: taps in the first moments of a question are ignored on purpose. */
async function tapChoice(page: Page, name: string) {
  await expect(async () => {
    await choice(page, name).click();
    await expect(choice(page, name)).toBeChecked({ timeout: 200 });
  }).toPass();
}

const CHOICES = ["ใช่", "ไม่ใช่", "ไม่แน่ใจ"];
const VALUES = [5, 1, 3];

/** Answers questions `from`…`to` (ใช่, ไม่ใช่, ไม่แน่ใจ in turn), each confirmed by its 2-second countdown.
 *  Pre has 13 questions (sa-v3), post 17 (sa-v3-post adds sa3-14…sa3-17). The last one submits by itself. */
async function answer(page: Page, total = 13, from = 1, to = total) {
  for (let n = from; n <= to; n++) {
    await expect(counter(page, n, total)).toBeVisible();
    await expect(page.getByRole("radiogroup")).toHaveCount(1);
    await tapChoice(page, CHOICES[(n - 1) % 3]);
  }
}

const idsOf = (total: number) => Array.from({ length: total }, (_, i) => `sa3-${String(i + 1).padStart(2, "0")}`);
const expectedAnswers = (total: number) => Object.fromEntries(idsOf(total).map((id, i) => [id, VALUES[i % 3]]));
const isSubmit = (r: { url(): string; method(): string }) => r.url().includes("/api/self-assessment") && r.method() === "POST";

test.describe("Research pre/post self-assessment", () => {
  test.describe.configure({ timeout: 120_000 }); // 13–17 questions with a 2-second countdown each

  test.beforeEach(async ({ browser }) => {
    test.skip(!(await isResearchMode(browser)), "needs a server with APP_MODE=research");
  });

  test("submit posts answers keyed by item id with the on-screen order", async ({ page, context }) => {
    await addSession(context);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    const request = page.waitForRequest(isSubmit, { timeout: 100_000 });
    await answer(page);
    const body = (await request).postDataJSON() as SubmissionBody;

    expect(body.phase).toBe("pre");
    expect(body.answers).toEqual(expectedAnswers(13));
    expect(body.item_order).toEqual(idsOf(13));
    expect(body.is_dev_skip).toBe(false);
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    await expect.poll(() => submissions.length).toBe(1);
  });

  test("changing the choice restarts the countdown; back keeps answers and drops an unconfirmed choice", async ({ page, context }) => {
    await addSession(context);
    await mockApi(page);
    const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_sa_draft_pre") ?? "{}").answers ?? {});
    const back = page.getByRole("button", { name: "ย้อนกลับ" });
    const next = page.getByRole("button", { name: "ไปต่อ" });
    await page.goto("/self-assessment/pre/questions");
    await expect(counter(page, 1)).toBeVisible();
    await expect(page.getByRole("radio")).toHaveText(CHOICES);
    await expect(back).toHaveCount(0);

    // changed after 1.2 s: 1.2 s later (2.4 s after the first tap) the page must still wait
    await tapChoice(page, "ใช่");
    await page.waitForTimeout(1200);
    await tapChoice(page, "ไม่ใช่");
    await page.waitForTimeout(1200);
    await expect(counter(page, 1)).toBeVisible();
    expect(await draft()).toEqual({});
    await expect(counter(page, 2)).toBeVisible();
    expect(await draft()).toEqual({ "sa3-01": 1 });

    // the furthest question has no next button; back drops the waiting choice
    await expect(next).toHaveCount(0);
    await tapChoice(page, "ไม่แน่ใจ");
    await back.click();
    await expect(counter(page, 1)).toBeVisible();
    await expect(choice(page, "ไม่ใช่")).toBeChecked();
    await page.waitForTimeout(2300);
    await expect(counter(page, 1)).toBeVisible();
    expect(await draft()).toEqual({ "sa3-01": 1 });

    // next moves on without changing anything
    await next.click();
    await expect(counter(page, 2)).toBeVisible();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);

    // an answer changed on the way back is saved, also when next is tapped before the countdown ends
    await back.click();
    await tapChoice(page, "ใช่");
    await next.click();
    await expect(counter(page, 2)).toBeVisible();
    expect(await draft()).toEqual({ "sa3-01": 5 });

    // a reload continues at the first unanswered question
    await page.reload();
    await expect(counter(page, 2)).toBeVisible();
  });

  test("the last question is submitted once, with the latest answers", async ({ page, context }) => {
    await addSession(context);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answer(page, 13, 1, 12);
    await expect(counter(page, 13)).toBeVisible();
    await page.getByRole("button", { name: "ย้อนกลับ" }).click();
    await tapChoice(page, "ไม่ใช่"); // question 12 was ไม่แน่ใจ
    await expect(counter(page, 13)).toBeVisible();
    await tapChoice(page, "ใช่");
    await choice(page, "ใช่").click();
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    await page.waitForTimeout(2500);
    expect(submissions).toHaveLength(1);
    expect(submissions[0].answers).toEqual({ ...expectedAnswers(13), "sa3-12": 1 });
  });

  test("offline submit moves on, then sends once the network is back", async ({ page, context }) => {
    await addSession(context);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answer(page, 13, 1, 12); // the questions page prefetches the complete page meanwhile
    await page.waitForLoadState("networkidle");

    await context.setOffline(true);
    await answer(page, 13, 13);
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    const pending = await page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_sa_pending") ?? "[]").length);
    expect(pending).toBe(1);
    expect(submissions).toHaveLength(0);

    await context.setOffline(false);
    await expect.poll(() => submissions.length).toBeGreaterThan(0);
    // Next.js reloads the page once back online (it retries the request that failed offline), so a read may
    // land mid-reload; retry until it doesn't.
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_sa_pending") ?? "[]").length).catch(() => -1))
      .toBe(0);
    // The reload can cut off the response before the queue drops the item, so the next sync resends it —
    // fine, the server dedupes by submission_uuid. What matters is one submission, never a new one.
    expect(new Set(submissions.map((s) => s.submission_uuid)).size).toBe(1);
  });

  test("pre-test can be done once: reopening it goes to the lessons", async ({ page, context }) => {
    await addSession(context);
    await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answer(page);
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);

    for (const path of ["/self-assessment/pre", "/self-assessment/pre/questions"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/lessons/);
      await expect(page.getByRole("radiogroup")).toHaveCount(0);
    }
  });

  test("post-test can be done once: reopening it goes to the course end", async ({ page, context }) => {
    await addSession(context);
    await mockApi(page);
    await page.goto("/self-assessment/post/questions");
    const request = page.waitForRequest(isSubmit, { timeout: 100_000 });
    await answer(page, 17);
    // Fixed order: the 13 shared items, then the postOnly items sa3-14…sa3-17 at the end.
    expect((await request).postDataJSON()).toMatchObject({
      phase: "post",
      item_set: "sa-v3-post",
      item_order: idsOf(17),
      answers: expectedAnswers(17),
    });
    await expect(page).toHaveURL(/\/self-assessment\/post\/complete$/);

    await page.goto("/self-assessment/post");
    await expect(page).toHaveURL(/\/lessons\/complete$/);
    await expect(page.getByText("แบบทดสอบหลังเรียน", { exact: true })).toHaveCount(0);
  });

  test("a submission still queued counts as done, and the failed send stays queued", async ({ page, context }) => {
    await addSession(context);
    await mockApi(page, (route) => route.fulfill({ status: 500, json: { error: "db down" } }));
    await page.goto("/self-assessment/pre/questions");
    await answer(page);
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);

    // Progress cleared (e.g. storage wiped) but the queue cookie survives → still counts as done.
    await page.evaluate(() => {
      localStorage.removeItem("naplab_ml_progress");
      document.cookie = "naplab_ml_progress=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC";
    });
    await page.goto("/self-assessment/pre");
    await expect(page).toHaveURL(/\/lessons/);
    const pending = await page.evaluate(() => JSON.parse(localStorage.getItem("naplab_ml_sa_pending") ?? "[]").length);
    expect(pending).toBe(1);
  });

  test("menu shows the reset button in research mode", async ({ page, context }) => {
    await addSession(context);
    await mockApi(page);
    await page.goto("/self-assessment/pre");
    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    await expect(page.getByRole("button", { name: "ไปหน้าแรก" })).toBeVisible();
    await expect(page.getByRole("button", { name: "รีเซ็ตข้อมูล" })).toBeVisible();
  });

  test("a stale isTestingGroup session never reaches the old multiple-choice tests", async ({ page, context }) => {
    await addSession(context, { isTestingGroup: true });
    await mockApi(page);

    await page.goto("/lessons");
    await expect(page).not.toHaveURL(/\/pretest/);

    await page.goto("/pretest");
    await expect(page).toHaveURL(/\/self-assessment\/pre$/);

    await page.goto("/posttest");
    await expect(page).not.toHaveURL(/\/posttest/);
  });
});
