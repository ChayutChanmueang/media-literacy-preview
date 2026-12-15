import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLIENT_SUPPORT_SCRIPT, LOAD_TIMEOUT_MS } from "@/lib/clientSupport";
import { readClientIssues, recordClientIssue, resetClientIssues } from "@/lib/clientIssues";

type W = Window & { __naplabReady?: boolean; CSS?: unknown };
const win = () => window as unknown as W;
const IPHONE_15 =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";
const sent: { url: string; body: string }[] = [];

function setUa(ua: string) {
  Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
}
function supportCss(on: boolean) {
  win().CSS = on ? { registerProperty() {}, supports: () => true } : undefined;
}
function run() {
  new Function(CLIENT_SUPPORT_SCRIPT)();
}
const notice = () => document.querySelector<HTMLElement>("[data-naplab-notice]");

describe("client support notice script", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    sessionStorage.clear();
    delete win().__naplabReady;
    sent.length = 0;
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: (url: string, blob: Blob) => {
        sent.push({ url, body: String((blob as unknown as { _text?: string })._text ?? "beacon") });
        return true;
      },
    });
    setUa("Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36");
    supportCss(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows nothing on a capable device that finishes loading", () => {
    run();
    win().__naplabReady = true;
    vi.advanceTimersByTime(LOAD_TIMEOUT_MS + 1000);
    expect(notice()).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it("names the cause and the fix when the browser lacks features (old iPhone)", () => {
    setUa(IPHONE_15);
    supportCss(false);
    run();
    const n = notice()!;
    expect(n.getAttribute("data-naplab-notice")).toBe("unsupported");
    expect(n.getAttribute("role")).toBe("alertdialog");
    expect(n.textContent).toContain("เครื่องนี้เก่าเกินไปแล้วน้า");
    expect(n.textContent).toContain("มิจฉาชีพ");
    const img = n.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("/assets/icons/g6-line-sim.jpg");
    expect(img.getAttribute("alt")).toContain("มิจฉาชีพ");
    expect(n.textContent).not.toContain("วิธีแก้");
    expect(n.textContent).toContain("iOS 15.8");
    expect(n.textContent).toContain("Safari 15.6");
    expect(n.textContent).toContain("CSS @property");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("/api/client-issues");
  });

  it("treats iOS below 16.4 as unsupported on policy even when every feature exists", () => {
    setUa(IPHONE_15);
    supportCss(true);
    run();
    expect(notice()?.getAttribute("data-naplab-notice")).toBe("unsupported");
    expect(notice()!.textContent).toContain("iOS 15.8 ต่ำกว่า 16.4");
  });

  it("lets iOS 16.4 and newer through", () => {
    setUa(IPHONE_15.replace("15_8", "16_4").replace("Version/15.6", "Version/16.4"));
    supportCss(true);
    run();
    win().__naplabReady = true;
    expect(notice()).toBeNull();
    sessionStorage.clear();
    setUa(IPHONE_15.replace("15_8", "17_2").replace("Version/15.6", "Version/17.2"));
    run();
    expect(notice()).toBeNull();
  });

  it("reports each reason only once per tab", () => {
    supportCss(false);
    run();
    run();
    expect(sent).toHaveLength(1);
  });

  it("tells the user when the app never finishes loading, and clears it if it finishes later", () => {
    run();
    vi.advanceTimersByTime(LOAD_TIMEOUT_MS - 1);
    expect(notice()).toBeNull();
    vi.advanceTimersByTime(2);
    expect(notice()?.getAttribute("data-naplab-notice")).toBe("timeout");
    expect(notice()!.textContent).toContain("ลองใหม่");
    win().__naplabReady = true;
    vi.advanceTimersByTime(1000);
    expect(notice()).toBeNull();
  });

  it("explains blocked storage (private mode)", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    run();
    expect(notice()!.textContent).toContain("ปิดการเก็บข้อมูล");
  });

  it("only warns, never blocks, on a low-memory device", () => {
    Object.defineProperty(navigator, "deviceMemory", { value: 1, configurable: true });
    run();
    const n = notice()!;
    expect(n.getAttribute("data-naplab-notice")).toBe("warn");
    expect(n.getAttribute("role")).toBe("status");
    expect(n.textContent).toContain("หน่วยความจำน้อย");
    Object.defineProperty(navigator, "deviceMemory", { value: undefined, configurable: true });
  });

  it("is valid ES5-style code: no arrow functions, let/const or template literals", () => {
    expect(CLIENT_SUPPORT_SCRIPT).not.toMatch(/=>|\blet\b|\bconst\b|`/);
  });
});

describe("client issue tally", () => {
  beforeEach(() => {
    resetClientIssues();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("counts valid reports by reason and ignores unknown ones", () => {
    expect(recordClientIssue({ reason: "unsupported-browser", os: "iOS 15.8", browser: "Safari 15.6", detail: "CSS @property", w: 375, h: 667 })).toBe(true);
    expect(recordClientIssue({ reason: "unsupported-browser", os: "iOS 15.8", browser: "Safari 15.6", detail: "CSS @property" })).toBe(true);
    expect(recordClientIssue({ reason: "load-timeout" })).toBe(true);
    expect(recordClientIssue({ reason: "<script>" })).toBe(false);
    expect(recordClientIssue({})).toBe(false);
    const r = readClientIssues();
    expect(r.total).toBe(3);
    expect(r.byReason).toEqual({ "unsupported-browser": 2, "load-timeout": 1 });
    expect(r.groups[0]).toMatchObject({ count: 2, os: "iOS 15.8" });
  });

  it("strips unexpected characters from free text", () => {
    recordClientIssue({ reason: "script-error", detail: "a<b>\n'; DROP" });
    expect(readClientIssues().groups[0].detail).toBe("ab DROP");
  });
});
