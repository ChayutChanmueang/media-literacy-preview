import { test, expect, type Page, type BrowserContext, type Route } from "@playwright/test";

// Research-mode pre/post self-assessment (US-DATA-03 Task-19, docs/software/10-research-pre-post-backend.md 9.5).
// Each research link has its own questions and page (US-CF-61). The tests set the cookies the links set, so any server works.
// Every /api call is mocked, so no test DB is needed.

type SubmissionBody = {
  submission_uuid: string;
  phase: string;
  answers: Record<string, number>;
  item_order: string[];
  is_dev_skip: boolean;
};

const ELDERLY = "elderly_research_v1";
const RESEARCH_V2 = "research_v2";

/** Skips the link and onboarding: the link's cookies and a consented session cookie, as /consent/location would leave it. */
async function addSession(
  context: BrowserContext,
  track: "research" | typeof ELDERLY | typeof RESEARCH_V2,
  extra: Record<string, unknown> = {},
) {
  const url = test.info().project.use.baseURL!;
  const session = {
    sessionId: crypto.randomUUID(),
    ageGroup: "61-69",
    consentGiven: true,
    location: { province: "เชียงใหม่", district: "เมืองเชียงใหม่", subdistrict: "ศรีภูมิ", source: "manual" },
    createdAt: new Date().toISOString(),
    researchTrack: track,
    ...extra,
  };
  await context.addCookies([
    { name: "naplab_ml_session", value: encodeURIComponent(JSON.stringify(session)), url },
    { name: "naplab_ml_app_mode", value: "research", url },
    { name: "naplab_ml_cohort_code", value: track, url },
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

const counter = (page: Page, n: number, total = 9) => page.getByText(`ข้อที่ ${n} จาก ${total}`, { exact: true });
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
 *  Pre has 9 questions (sa-v4), post 13 (sa-v4-post adds sa4-10…sa4-13). The last one submits by itself. */
async function answer(page: Page, total = 9, from = 1, to = total) {
  for (let n = from; n <= to; n++) {
    await expect(counter(page, n, total)).toBeVisible();
    await expect(page.getByRole("radiogroup")).toHaveCount(1);
    await tapChoice(page, CHOICES[(n - 1) % 3]);
  }
}

const idsOf = (total: number) => Array.from({ length: total }, (_, i) => `sa4-${String(i + 1).padStart(2, "0")}`);
const expectedAnswers = (total: number) => Object.fromEntries(idsOf(total).map((id, i) => [id, VALUES[i % 3]]));
const isSubmit = (r: { url(): string; method(): string }) => r.url().includes("/api/self-assessment") && r.method() === "POST";

test.describe("elderly_research_v1 pre/post self-assessment", () => {
  test.describe.configure({ timeout: 120_000 }); // 9–13 questions with a 2-second countdown each

  test("submit posts answers keyed by item id with the on-screen order", async ({ page, context }) => {
    await addSession(context, ELDERLY);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    const request = page.waitForRequest(isSubmit, { timeout: 100_000 });
    await answer(page);
    const body = (await request).postDataJSON() as SubmissionBody;

    expect(body.phase).toBe("pre");
    expect(body.answers).toEqual(expectedAnswers(9));
    expect(body.item_order).toEqual(idsOf(9));
    expect(body.is_dev_skip).toBe(false);
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    await expect.poll(() => submissions.length).toBe(1);
  });

  test("changing the choice restarts the countdown; back keeps answers and drops an unconfirmed choice", async ({ page, context }) => {
    await addSession(context, ELDERLY);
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
    expect(await draft()).toEqual({ "sa4-01": 1 });

    // the furthest question has no next button; back drops the waiting choice
    await expect(next).toHaveCount(0);
    await tapChoice(page, "ไม่แน่ใจ");
    await back.click();
    await expect(counter(page, 1)).toBeVisible();
    await expect(choice(page, "ไม่ใช่")).toBeChecked();
    await page.waitForTimeout(2300);
    await expect(counter(page, 1)).toBeVisible();
    expect(await draft()).toEqual({ "sa4-01": 1 });

    // next moves on without changing anything
    await next.click();
    await expect(counter(page, 2)).toBeVisible();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);

    // an answer changed on the way back is saved, also when next is tapped before the countdown ends
    await back.click();
    await tapChoice(page, "ใช่");
    await next.click();
    await expect(counter(page, 2)).toBeVisible();
    expect(await draft()).toEqual({ "sa4-01": 5 });

    // a reload continues at the first unanswered question
    await page.reload();
    await expect(counter(page, 2)).toBeVisible();
  });

  test("the last question is submitted once, with the latest answers", async ({ page, context }) => {
    await addSession(context, ELDERLY);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answer(page, 9, 1, 8);
    await expect(counter(page, 9)).toBeVisible();
    await page.getByRole("button", { name: "ย้อนกลับ" }).click();
    await tapChoice(page, "ไม่แน่ใจ"); // question 8 was ไม่ใช่
    await expect(counter(page, 9)).toBeVisible();
    await tapChoice(page, "ไม่แน่ใจ");
    await choice(page, "ไม่แน่ใจ").click();
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    await page.waitForTimeout(2500);
    expect(submissions).toHaveLength(1);
    expect(submissions[0].answers).toEqual({ ...expectedAnswers(9), "sa4-08": 3 });
  });

  test("offline submit moves on, then sends once the network is back", async ({ page, context }) => {
    await addSession(context, ELDERLY);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answer(page, 9, 1, 8); // the questions page prefetches the complete page meanwhile
    await page.waitForLoadState("networkidle");

    await context.setOffline(true);
    await answer(page, 9, 9);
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
    await addSession(context, ELDERLY);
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
    await addSession(context, ELDERLY);
    await mockApi(page);
    await page.goto("/self-assessment/post/questions");
    const request = page.waitForRequest(isSubmit, { timeout: 100_000 });
    await answer(page, 13);
    // Fixed order: the 9 shared items, then the postOnly items sa4-10…sa4-13 at the end.
    expect((await request).postDataJSON()).toMatchObject({
      phase: "post",
      item_set: "sa-v4-post",
      item_order: idsOf(13),
      answers: expectedAnswers(13),
    });
    await expect(page).toHaveURL(/\/self-assessment\/post\/complete$/);

    await page.goto("/self-assessment/post");
    await expect(page).toHaveURL(/\/lessons\/complete$/);
    await expect(page.getByText("แบบทดสอบหลังเรียน", { exact: true })).toHaveCount(0);
  });

  test("a submission still queued counts as done, and the failed send stays queued", async ({ page, context }) => {
    await addSession(context, ELDERLY);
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
    await addSession(context, ELDERLY);
    await mockApi(page);
    await page.goto("/self-assessment/pre");
    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    await expect(page.getByRole("button", { name: "ไปหน้าแรก" })).toBeVisible();
    await expect(page.getByRole("button", { name: "รีเซ็ตข้อมูล" })).toBeVisible();
  });

  test("a stale isTestingGroup session never reaches the old multiple-choice tests", async ({ page, context }) => {
    await addSession(context, ELDERLY, { isTestingGroup: true });
    await mockApi(page);

    await page.goto("/lessons");
    await expect(page).not.toHaveURL(/\/pretest/);

    await page.goto("/pretest");
    await expect(page).toHaveURL(/\/self-assessment\/pre$/);

    await page.goto("/posttest");
    await expect(page).not.toHaveURL(/\/posttest/);
  });
});

test.describe("research_v2 pre/post self-assessment (US-CF-69)", () => {
  test.describe.configure({ timeout: 150_000 }); // 13 questions with a 2-second countdown each

  const SCALE = ["เห็นด้วยอย่างยิ่ง", "เห็นด้วย", "ไม่แน่ใจ", "ไม่เห็นด้วย", "ไม่เห็นด้วยอย่างยิ่ง"];
  const sa2 = (total: number) => Array.from({ length: total }, (_, i) => `sa2-${String(i + 1).padStart(2, "0")}`);

  test("research's 13 questions one per page with five choices, sent as research_v2", async ({ page, context }) => {
    await addSession(context, RESEARCH_V2);
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await expect(page.getByRole("radio")).toHaveCount(5);
    expect(await page.getByRole("radio").allTextContents()).toEqual(SCALE);

    const request = page.waitForRequest(isSubmit, { timeout: 120_000 });
    for (let n = 1; n <= 13; n++) {
      await expect(counter(page, n, 13)).toBeVisible();
      await tapChoice(page, SCALE[(n - 1) % 5]);
    }
    const body = (await request).postDataJSON() as SubmissionBody & { item_set: string; research_track: string };

    expect(body.item_set).toBe("sa-v2");
    expect(body.research_track).toBe(RESEARCH_V2);
    expect(body.item_order).toEqual(sa2(13));
    expect(body.answers).toEqual(Object.fromEntries(sa2(13).map((id, i) => [id, 5 - (i % 5)])));
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    await expect.poll(() => submissions.length).toBe(1);
  });

  test("the ☰ menu has the text size buttons", async ({ page, context }) => {
    await addSession(context, RESEARCH_V2);
    await mockApi(page);
    await page.goto("/self-assessment/pre");
    await page.getByLabel("เปิดเมนู").first().click();
    await expect(page.getByRole("region", { name: "ขนาดตัวอักษร" })).toBeVisible();
  });

  test("going home inside the app keeps the code in the address, so a refresh stays on research_v2 (US-CF-71)", async ({ page, context }) => {
    await addSession(context, RESEARCH_V2);
    await mockApi(page);
    await page.goto("/self-assessment/pre");
    await page.getByLabel("เปิดเมนู").first().click();
    await page.getByRole("button", { name: /หน้าแรก/ }).first().click();
    await expect(page).toHaveURL(/\/\?code=research_v2$/);
    await page.reload();
    await expect(page).toHaveURL(/\/\?code=research_v2$/);
    const mode = (await context.cookies()).find((c) => c.name === "naplab_ml_cohort_code")?.value;
    expect(mode).toBe(RESEARCH_V2);
  });
});

/** Answers every statement with 4 and returns the item ids in on-screen order.
 *  Pre shows 13 statements (sa-v2); post shows 17 (sa-v2-post adds sa2-14…sa2-17). */
async function answerAll(page: Page, count = 13) {
  const groups = page.getByRole("radiogroup");
  await expect(groups).toHaveCount(count);
  const order = await groups.evaluateAll((els) => els.map((el) => el.getAttribute("aria-labelledby")!.replace(/-text$/, "")));
  for (let i = 0; i < order.length; i++) await groups.nth(i).getByRole("radio", { name: /^4 / }).click();
  return order;
}

test.describe("?code=research pre/post self-assessment (as in 0.32.5)", () => {
  test("submit posts answers keyed by item id with the on-screen order", async ({ page, context }) => {
    await addSession(context, "research");
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    const order = await answerAll(page);

    const request = page.waitForRequest((r) => r.url().includes("/api/self-assessment") && r.method() === "POST");
    await page.getByRole("button", { name: "ต่อไป" }).click();
    const body = (await request).postDataJSON() as SubmissionBody;

    expect(body.phase).toBe("pre");
    expect(Object.keys(body.answers).sort()).toEqual([...order].sort());
    expect(Object.keys(body.answers).every((id) => /^sa2-\d{2}$/.test(id))).toBe(true);
    expect(Object.values(body.answers).every((v) => v === 4)).toBe(true);
    expect(body.item_order).toEqual(order);
    expect(order).toEqual(Array.from({ length: 13 }, (_, i) => `sa2-${String(i + 1).padStart(2, "0")}`));
    expect(body.is_dev_skip).toBe(false);
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);
    await expect.poll(() => submissions.length).toBe(1);
  });

  test("offline submit moves on, then sends once the network is back", async ({ page, context }) => {
    await addSession(context, "research");
    const submissions = await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answerAll(page); // the questions page prefetches the complete page meanwhile
    await page.waitForLoadState("networkidle");

    await context.setOffline(true);
    await page.getByRole("button", { name: "ต่อไป" }).click();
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
    await addSession(context, "research");
    await mockApi(page);
    await page.goto("/self-assessment/pre/questions");
    await answerAll(page);
    await page.getByRole("button", { name: "ต่อไป" }).click();
    await expect(page).toHaveURL(/\/self-assessment\/pre\/complete$/);

    for (const path of ["/self-assessment/pre", "/self-assessment/pre/questions"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/lessons/);
      await expect(page.getByRole("radiogroup")).toHaveCount(0);
    }
  });

  test("post-test can be done once: reopening it goes to the course end", async ({ page, context }) => {
    await addSession(context, "research");
    await mockApi(page);
    await page.goto("/self-assessment/post/questions");
    const order = await answerAll(page, 17);
    // Fixed order: the 13 shared items, then the postOnly items sa2-14…sa2-17 at the end.
    expect(order).toEqual(Array.from({ length: 17 }, (_, i) => `sa2-${String(i + 1).padStart(2, "0")}`));
    const request = page.waitForRequest((r) => r.url().includes("/api/self-assessment") && r.method() === "POST");
    await page.getByRole("button", { name: "ต่อไป" }).click();
    expect((await request).postDataJSON()).toMatchObject({ phase: "post", item_set: "sa-v2-post", item_order: order });
    await expect(page).toHaveURL(/\/self-assessment\/post\/complete$/);

    await page.goto("/self-assessment/post");
    await expect(page).toHaveURL(/\/lessons\/complete$/);
    await expect(page.getByText("แบบทดสอบหลังเรียน", { exact: true })).toHaveCount(0);
  });

  test("a submission still queued counts as done, and the failed send stays queued", async ({ page, context }) => {
    await addSession(context, "research");
    await mockApi(page, (route) => route.fulfill({ status: 500, json: { error: "db down" } }));
    await page.goto("/self-assessment/pre/questions");
    await answerAll(page);
    await page.getByRole("button", { name: "ต่อไป" }).click();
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
    await addSession(context, "research");
    await mockApi(page);
    await page.goto("/self-assessment/pre");
    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    await expect(page.getByRole("button", { name: "ไปหน้าแรก" })).toBeVisible();
    await expect(page.getByRole("button", { name: "รีเซ็ตข้อมูล" })).toBeVisible();
  });

  test("a stale isTestingGroup session never reaches the old multiple-choice tests", async ({ page, context }) => {
    await addSession(context, "research", { isTestingGroup: true });
    await mockApi(page);

    await page.goto("/lessons");
    await expect(page).not.toHaveURL(/\/pretest/);

    await page.goto("/pretest");
    await expect(page).toHaveURL(/\/self-assessment\/pre$/);

    await page.goto("/posttest");
    await expect(page).not.toHaveURL(/\/posttest/);
  });
});
