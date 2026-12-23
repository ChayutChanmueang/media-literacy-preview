import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSectionWait, sectionWaitRemainingMs } from "@/lib/sectionWait";

describe("section card wait that survives a refresh (US-CF-66)", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const left = (session = "s1") => sectionWaitRemainingMs(session, "section-media-ai", 60_000);

  it("counts down from the first visit and ends at 0", () => {
    expect(left()).toBe(60_000);
    vi.advanceTimersByTime(25_000);
    expect(left()).toBe(35_000);
    vi.advanceTimersByTime(60_000);
    expect(left()).toBe(0);
  });

  it("starts again for another session, or after the card was passed", () => {
    left();
    vi.advanceTimersByTime(25_000);
    expect(left("s2")).toBe(60_000);
    clearSectionWait("s1", "section-media-ai");
    expect(left()).toBe(60_000);
  });

  it("never waits longer than the card's time, and waits in full without storage", () => {
    left();
    vi.setSystemTime(0);
    expect(left()).toBe(60_000);
    vi.stubGlobal("localStorage", undefined);
    expect(left()).toBe(60_000);
  });
});
