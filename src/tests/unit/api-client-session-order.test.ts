// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/services/apiClient";
import type { UserSession } from "@/services/progressService";

const session = { sessionId: "11111111-1111-4111-8111-111111111111", ageGroup: "60-69", consentGiven: true } as UserSession;

/** fetch stub: /api/sessions stays pending until release() is called; everything else answers at once. */
function stubFetch(sessionStatus = 200) {
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/sessions") {
      expect(init?.keepalive).toBe(true);
      await gate;
    }
    calls.push(url);
    return new Response(JSON.stringify({ success: true }), { status: url === "/api/sessions" ? sessionStatus : 200 });
  }));
  return { calls, release };
}

afterEach(() => vi.unstubAllGlobals());

describe("apiClient session ordering", () => {
  it("sends lesson progress only after the pending session request finished", async () => {
    const { calls, release } = stubFetch();
    const sessionReq = apiClient.saveSession(session);
    const progressReq = apiClient.saveLessonProgress(session.sessionId, "topic-1", undefined, "2026-12-07T00:00:00Z");
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([]);            // progress is held back while the session is in flight
    release();
    await Promise.all([sessionReq, progressReq]);
    expect(calls).toEqual(["/api/sessions", "/api/lesson-progress"]);
  });

  it("still sends lesson progress when the session request failed", async () => {
    const { calls, release } = stubFetch(500);
    const sessionReq = apiClient.saveSession(session).catch(() => "failed");
    const progressReq = apiClient.saveLessonProgress(session.sessionId, "topic-1");
    release();
    expect(await sessionReq).toBe("failed");
    await progressReq;
    expect(calls).toEqual(["/api/sessions", "/api/lesson-progress"]);
  });
});
