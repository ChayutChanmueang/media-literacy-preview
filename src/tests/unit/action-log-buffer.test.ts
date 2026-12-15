import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn<(table: string, rows: Record<string, unknown>[]) => Promise<void>>();
vi.mock("@/lib/dataApi", () => ({ insertIgnoreDuplicates: insert, callRpc: vi.fn() }));

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";

async function load() {
  vi.resetModules();
  const buffer = await import("@/lib/actionLogBuffer");
  const route = await import("@/app/api/action-logs/route");
  const post = (body: Record<string, unknown>) =>
    route.POST(new NextRequest("http://localhost/api/action-logs", { method: "POST", body: JSON.stringify(body) }));
  return { ...buffer, post };
}
const rowsFor = (table: string) => insert.mock.calls.filter(([t]) => t === table).flatMap(([, rows]) => rows);

describe("action log write-behind buffer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    insert.mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("answers before writing, then writes one batch: each session once, then the logs", async () => {
    const { post } = await load();
    for (const session_id of [S1, S1, S2]) expect((await post({ session_id, event_name: "e" })).status).toBe(201);
    expect(insert).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(insert.mock.calls.map(([table, rows]) => [table, rows.length])).toEqual([["sessions", 2], ["action_logs", 3]]);

    await post({ session_id: S1, event_name: "again" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(rowsFor("sessions")).toHaveLength(2); // S1 is remembered
  });

  it("keeps rows through an outage and writes them once it is over", async () => {
    const { post } = await load();
    insert.mockRejectedValueOnce(new Error("fetch failed"));
    await post({ session_id: S1, event_name: "kept" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(rowsFor("action_logs")).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1000);
    expect(rowsFor("action_logs").map((r) => r.event_name)).toEqual(["kept"]);
  });

  it("drops only the row the database refuses", async () => {
    const { post } = await load();
    const written: unknown[] = [];
    insert.mockImplementation(async (table, rows) => {
      if (rows.some((r) => r.event_name === "bad")) throw Object.assign(new Error("bad value"), { code: "22P05" });
      if (table === "action_logs") written.push(...rows.map((r) => r.event_name));
    });
    for (const event_name of ["a", "bad", "b"]) await post({ session_id: S1, event_name });
    await vi.advanceTimersByTimeAsync(1000);
    expect(written).toEqual(["a", "b"]);
  });

  it("rejects a log without an event name", async () => {
    const { post } = await load();
    expect((await post({ session_id: S1 })).status).toBe(400);
  });

  it("writes before answering where the buffer is off (Vercel)", async () => {
    vi.stubEnv("VERCEL", "1");
    const { post } = await load();
    await post({ session_id: S1, event_name: "now" });
    expect(rowsFor("action_logs")).toHaveLength(1);
  });
});
