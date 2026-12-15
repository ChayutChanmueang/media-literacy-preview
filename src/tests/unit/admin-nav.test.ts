// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_SECTIONS, visibleSections } from "@/lib/adminNav";
import { isTrialPage } from "@/lib/trialPage";

const adminDir = path.resolve(__dirname, "../../app/admin");
const hrefs = ADMIN_SECTIONS.flatMap((s) => s.pages.map((p) => p.href));

describe("admin menu", () => {
  it("lists every admin page, so none can be reached only by typing its URL", () => {
    const pages = fs
      .readdirSync(adminDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== "login" && fs.existsSync(path.join(adminDir, d.name, "page.tsx")))
      .map((d) => `/admin/${d.name}`);
    expect([...hrefs].sort()).toEqual(pages.sort());
  });

  it("hides editor-only pages, and sections left empty, from other accounts", () => {
    const seen = visibleSections(false);
    expect(seen.map((s) => s.id)).toEqual(["data", "monitor", "games"]);
    expect(seen.flatMap((s) => s.pages.map((p) => p.href))).not.toContain("/admin/import");
    expect(visibleSections(true).flatMap((s) => s.pages)).toHaveLength(hrefs.length);
  });
});

describe("trying games on staff pages", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts /admin and /dev as trial pages, not learner pages", () => {
    expect(["/admin", "/admin/games", "/dev/games"].every((p) => isTrialPage(p))).toBe(true);
    expect(["/", "/lessons/g18/game", "/administrator", "/developer"].some((p) => isTrialPage(p))).toBe(false);
  });

  it("sends nothing to the server from a trial page, and still does from a learner page", async () => {
    const sent = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", sent);
    const { apiClient } = await import("@/services/apiClient");
    const score = { player_uuid: "p", attempt_uuid: "a", name: "x", gid: "G18", score: 1 };

    vi.stubGlobal("window", { location: { pathname: "/admin/games" } });
    await apiClient.saveGameResult(score);
    await apiClient.logEvent({ session_id: "s", event_name: "game_start" });
    expect(sent).not.toHaveBeenCalled();

    vi.stubGlobal("window", { location: { pathname: "/lessons/g18/game" } });
    await apiClient.saveGameResult(score);
    expect(sent).toHaveBeenCalledTimes(1);
  });
});
