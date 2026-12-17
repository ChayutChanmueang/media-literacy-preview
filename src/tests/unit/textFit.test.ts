import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TEXT_SIZE, getMeasuredTextZoom, getTextSize, setTextSize, TEXT_FIT_SCRIPT, TEXT_SIZE_KEY, TEXT_SIZES } from "@/lib/textFit";

const DEFAULT = DEFAULT_TEXT_SIZE / 100;
const root = document.documentElement;
const fit = () => root.style.getPropertyValue("--text-fit");

/** Pretend the in-app browser reports a 100px font as this computed size. */
function reportFontSize(value: string) {
  vi.spyOn(window, "getComputedStyle").mockReturnValue({ fontSize: value } as CSSStyleDeclaration);
}
const run = () => new Function(TEXT_FIT_SCRIPT)();

describe("text fit script (US-CF-53)", () => {
  const clear = () => {
    vi.restoreAllMocks();
    setTextSize(DEFAULT_TEXT_SIZE);
    root.style.removeProperty("--text-fit");
    delete (window as unknown as { __naplabTextZoom?: number }).__naplabTextZoom;
  };
  beforeEach(clear);
  afterEach(clear);

  it("starts at 90% and goes down to 50% (US-CF-64)", () => {
    expect(DEFAULT_TEXT_SIZE).toBe(90);
    expect(TEXT_SIZES[0]).toBe(50);
    expect(TEXT_SIZES).toContain(DEFAULT_TEXT_SIZE);
  });

  it("reports no zoom when the script did not run (normal mode)", () => {
    expect(getMeasuredTextZoom()).toBeNull();
    expect(fit()).toBe("");
  });

  it.each([1.3, 2, 0.9])("cancels a phone text zoom of %s", (zoom) => {
    reportFontSize(`${zoom * 100}px`);
    const children = root.children.length;
    run();
    expect(Number(fit() || 1) * zoom).toBeCloseTo(DEFAULT, 6); // unset = 1
    expect(getMeasuredTextZoom()).toBe(zoom);
    expect(root.children.length).toBe(children); // probe removed
  });

  it.each(["100px", "", "0px", "9000px"])("applies only the default size when the reading is %j", (value) => {
    reportFontSize(value);
    run();
    expect(Number(fit())).toBeCloseTo(DEFAULT, 6);
    expect(getMeasuredTextZoom()).toBe(1);
  });

  it("applies the picked size on top of the phone correction, also after a reload", () => {
    reportFontSize("130px");
    run();
    setTextSize(120);
    expect(Number(fit())).toBeCloseTo(1.2 / 1.3, 6);
    // fixed-size buttons use this one: phone correction only
    expect(Number(root.style.getPropertyValue("--text-fit-base"))).toBeCloseTo(1 / 1.3, 6);
    root.style.removeProperty("--text-fit");
    localStorage.clear(); // LINE clears storage: the cookie still has it
    run();
    expect(Number(fit())).toBeCloseTo(1.2 / 1.3, 6);
    expect(getTextSize()).toBe(120);
    setTextSize(DEFAULT_TEXT_SIZE);
    expect(Number(fit())).toBeCloseTo(DEFAULT / 1.3, 6);
    expect(document.cookie).not.toContain(TEXT_SIZE_KEY);
  });

  it.each([50, 100])("remembers a picked size of %s%%", (size) => {
    reportFontSize("100px");
    setTextSize(size);
    run();
    expect(getTextSize()).toBe(size);
    expect(fit()).toBe(size === 100 ? "" : String(size / 100)); // 100% = the designed size, nothing to set
  });

  it("ignores a stored size that is not one of the steps", () => {
    localStorage.setItem(TEXT_SIZE_KEY, "900");
    reportFontSize("100px");
    run();
    expect(Number(fit())).toBeCloseTo(DEFAULT, 6);
    expect(getTextSize()).toBe(DEFAULT_TEXT_SIZE);
  });

  it("drops the correction when the phone setting goes back to normal", () => {
    reportFontSize("130px");
    run();
    expect(Number(fit())).toBeCloseTo(DEFAULT / 1.3, 6);
    vi.restoreAllMocks();
    reportFontSize("100px");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(Number(fit())).toBeCloseTo(DEFAULT, 6);
  });
});
