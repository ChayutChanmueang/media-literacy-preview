import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Keep the module's 3-second auto-sync from firing in the middle of a test.
vi.hoisted(() => vi.useFakeTimers());

vi.mock("@/services/apiClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/apiClient")>();
  return {
    ...actual,
    apiClient: { ...actual.apiClient, saveSelfAssessment: vi.fn(), getSelfAssessmentStatus: vi.fn() },
  };
});
vi.mock("@/services/loggingService", () => ({ loggingService: { logEvent: vi.fn() } }));

import ITEMS from "@/data/self-assessment-items.json";
import { apiClient, ApiHttpError } from "@/services/apiClient";
import { SELF_ASSESSMENT_DRAFT_KEY } from "@/lib/researchExpiry";
import { ELDERLY_RESEARCH } from "@/lib/researchTrack";
import { loggingService } from "@/services/loggingService";
import { progressService } from "@/services/progressService";
import {
  SELF_ASSESSMENT_PENDING_KEY,
  selfAssessmentService,
} from "@/services/selfAssessmentService";

const save = vi.mocked(apiClient.saveSelfAssessment);
const ids = ITEMS.filter((item) => !item.postOnly).map((item) => item.id);
const answers = Object.fromEntries(ids.map((id) => [id, 3]));

const clearCookies = () => {
  for (const name of document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter(Boolean)) {
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
  }
};

// The cases below use the elderly_research_v1 questions (sa-v4) unless they say otherwise.
beforeAll(() => progressService.configureAppMode("research", ELDERLY_RESEARCH));
afterAll(() => progressService.configureAppMode("normal", null));

describe("selfAssessmentService queue", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCookies();
    save.mockReset();
    vi.mocked(loggingService.logEvent).mockReset();
  });

  it("builds the submission from the session, queues it and sends it", async () => {
    save.mockResolvedValue({ submission: { submission_uuid: "x", phase: "pre", received_at: "" } });

    const sent = selfAssessmentService.submit({
      phase: "pre",
      answers,
      itemOrder: [...ids].reverse(),
      startedAt: "2026-10-28T03:00:00.000Z",
    });

    expect(sent).toMatchObject({
      session_id: progressService.getOrCreateSession()!.sessionId,
      phase: "pre",
      item_set: "sa-v4",
      item_order: [...ids].reverse(),
      started_at: "2026-10-28T03:00:00.000Z",
      is_dev_skip: false,
      app_mode: "research",
      research_track: ELDERLY_RESEARCH,
    });
    expect(selfAssessmentService.getPending()).toHaveLength(1); // queued before any network call finishes

    expect(await selfAssessmentService.syncPending()).toMatchObject({ sent: 1, remaining: 0 });
    expect(save).toHaveBeenCalledWith(sent);
    expect(selfAssessmentService.getPending()).toEqual([]);
  });

  it("keeps the submission when the request fails, and survives localStorage being wiped", async () => {
    save.mockRejectedValue(new TypeError("Failed to fetch"));
    const sent = selfAssessmentService.submit({ phase: "post", answers, itemOrder: ids });
    expect(await selfAssessmentService.syncPending()).toMatchObject({ sent: 0, remaining: 1 });

    localStorage.removeItem(SELF_ASSESSMENT_PENDING_KEY); // LINE in-app browser clearing storage
    expect(selfAssessmentService.getPending().map((s) => s.submission_uuid)).toEqual([sent.submission_uuid]);
  });

  it("keeps the track it was submitted on when the queue is sent after switching links", async () => {
    save.mockRejectedValue(new TypeError("offline"));
    selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids });
    await selfAssessmentService.syncPending();
    progressService.configureAppMode("research", "research");
    try {
      save.mockReset();
      save.mockResolvedValue({ submission: { submission_uuid: "x", phase: "pre", received_at: "" } });
      await selfAssessmentService.syncPending();
      expect(save.mock.calls[0][0]).toMatchObject({ item_set: "sa-v4", research_track: ELDERLY_RESEARCH });
    } finally {
      progressService.configureAppMode("research", ELDERLY_RESEARCH);
    }
  });

  it("drops duplicates from the queue and stops at the first server error to keep the order", async () => {
    save.mockRejectedValue(new TypeError("offline"));
    selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids });
    vi.setSystemTime(Date.now() + 1000);
    selfAssessmentService.submit({ phase: "post", answers, itemOrder: ids });
    await selfAssessmentService.syncPending();

    save.mockReset();
    save.mockResolvedValueOnce({ duplicate: true, reason: "same_submission" }).mockRejectedValueOnce(new ApiHttpError(503));
    expect(await selfAssessmentService.syncPending()).toMatchObject({ duplicates: 1, remaining: 1 });
    expect(selfAssessmentService.getPending().map((s) => s.phase)).toEqual(["post"]);
  });

  it("does not send later submissions ahead of one that hit a server error", async () => {
    save.mockRejectedValue(new TypeError("offline"));
    selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids });
    vi.setSystemTime(Date.now() + 1000);
    selfAssessmentService.submit({ phase: "post", answers, itemOrder: ids });
    await selfAssessmentService.syncPending();

    save.mockReset();
    save
      .mockRejectedValueOnce(new ApiHttpError(500))
      .mockResolvedValue({ submission: { submission_uuid: "x", phase: "post", received_at: "" } });
    expect(await selfAssessmentService.syncPending()).toMatchObject({ sent: 0, remaining: 2 });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("moves a submission the server rejects as invalid out of the queue and logs it", async () => {
    save.mockRejectedValue(new ApiHttpError(400));
    const sent = selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids });

    expect(await selfAssessmentService.syncPending()).toMatchObject({ rejected: 1, remaining: 0 });
    expect(selfAssessmentService.getRejected().map((s) => s.submission_uuid)).toEqual([sent.submission_uuid]);
    expect(loggingService.logEvent).toHaveBeenCalledWith(
      "self_assessment_sync_rejected",
      expect.objectContaining({ submission_uuid: sent.submission_uuid, status: 400 }),
    );
  });

  it("shares one run between overlapping sync calls", async () => {
    let resolve!: (value: Awaited<ReturnType<typeof apiClient.saveSelfAssessment>>) => void;
    save.mockReturnValue(new Promise((r) => (resolve = r)));
    selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids }); // starts a run
    const second = selfAssessmentService.syncPending();
    resolve({ submission: { submission_uuid: "x", phase: "pre", received_at: "" } });

    expect(await second).toMatchObject({ sent: 1 });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("knows a phase is done from saved answers or a queued submission, and reset keeps the queue", async () => {
    save.mockRejectedValue(new TypeError("offline"));
    expect(selfAssessmentService.hasCompleted("pre")).toBe(false);

    selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids });
    await selfAssessmentService.syncPending();
    expect(selfAssessmentService.hasCompleted("pre")).toBe(true);
    expect(selfAssessmentService.hasCompleted("post")).toBe(false);

    progressService.saveProgress({ ...progressService.getProgress(), selfAssessment: { post: answers } });
    expect(selfAssessmentService.hasCompleted("post")).toBe(true);

    progressService.resetAll(); // new session: the old submission must still be sent
    expect(selfAssessmentService.getPending()).toHaveLength(1);
    expect(selfAssessmentService.hasCompleted("pre")).toBe(false);
  });
});

describe("selfAssessmentService draft", () => {
  const started = "2026-12-10T03:00:00.000Z";
  const partial = { [ids[0]]: 5, [ids[1]]: 1 };

  beforeEach(() => {
    localStorage.clear();
    clearCookies();
    save.mockReset();
    save.mockRejectedValue(new TypeError("Failed to fetch"));
  });

  it("brings back unfinished answers and the time they were started", () => {
    selfAssessmentService.saveDraft("pre", partial, started);

    expect(selfAssessmentService.loadDraft("pre")).toEqual({ answers: partial, startedAt: started });
    expect(selfAssessmentService.loadDraft("post")).toBeNull();
  });

  it("survives localStorage being wiped", () => {
    selfAssessmentService.saveDraft("pre", partial, started);
    localStorage.removeItem(`${SELF_ASSESSMENT_DRAFT_KEY}_pre`);

    expect(selfAssessmentService.loadDraft("pre")?.answers).toEqual(partial);
  });

  it("ignores a draft left by another session", () => {
    selfAssessmentService.saveDraft("pre", partial, started);
    progressService.resetAll();

    expect(selfAssessmentService.loadDraft("pre")).toBeNull();
  });

  it("drops unknown items and values that are not a choice", () => {
    selfAssessmentService.saveDraft("pre", { ...partial, [ids[2]]: 9, [ids[3]]: 4, "sa-old-01": 3 }, started);

    expect(selfAssessmentService.loadDraft("pre")?.answers).toEqual(partial);
  });

  it("?code=research uses its own question set and keeps every value from 1 to 5", () => {
    progressService.configureAppMode("research", "research");
    try {
      selfAssessmentService.saveDraft("pre", { "sa2-01": 4, "sa2-02": 2, "sa2-03": 6, [ids[0]]: 5 }, started);
      expect(selfAssessmentService.loadDraft("pre")?.answers).toEqual({ "sa2-01": 4, "sa2-02": 2 });
      expect(selfAssessmentService.submit({ phase: "post", answers, itemOrder: ids })).toMatchObject({ item_set: "sa-v2-post", research_track: "research" });
      progressService.configureAppMode("normal", null);
      expect(selfAssessmentService.submit({ phase: "post", answers, itemOrder: ids })).not.toHaveProperty("research_track");
    } finally {
      progressService.configureAppMode("research", ELDERLY_RESEARCH);
    }
  });

  it("is removed once the answers are submitted", () => {
    selfAssessmentService.saveDraft("pre", partial, started);
    selfAssessmentService.submit({ phase: "pre", answers, itemOrder: ids });

    expect(selfAssessmentService.loadDraft("pre")).toBeNull();
  });
});
