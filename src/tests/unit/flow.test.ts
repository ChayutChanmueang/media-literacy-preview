import { describe, expect, it } from "vitest";
import {
  ELDERLY_FLOW_STEPS,
  RESEARCH_FLOW_STEPS,
  SCAM_FLOW_STEPS,
  SECTION_CARDS,
  firstIncompleteResearchStep,
  elderlyGameNumber,
  researchResumeTarget,
  flowStepPath,
  isStepTrack,
  nextFlowLessonAfterGame,
  nextFlowStep,
  sectionCooldownMs,
} from "@/lib/flow";
import { getVideoByLessonId } from "@/lib/videos";
import { getLeaderboardGame } from "@/lib/leaderboard";
import { ELDERLY_RESEARCH, type ResearchTrack } from "@/lib/researchTrack";

describe("online-scam flow track", () => {
  it("runs EP.1 → G16 → EP.5 → G15 → EP.6 → G17 → G19", () => {
    expect(SCAM_FLOW_STEPS.map((s) => `${s.kind}:${s.id}`)).toEqual([
      "video:drama-ep-1",
      "game:g16",
      "video:drama-ep-5",
      "game:g15",
      "video:drama-ep-6",
      "game:g17",
      "game:g19",
    ]);
  });

  it("walks the steps in order and stops after the last game", () => {
    let step = SCAM_FLOW_STEPS[0];
    const paths = [flowStepPath(step)];
    for (let next = nextFlowStep("online-scam", step.kind, step.id); next; next = nextFlowStep("online-scam", step.kind, step.id)) {
      step = next;
      paths.push(flowStepPath(step));
    }
    expect(paths).toEqual([
      "/lessons/drama-ep-1/video",
      "/lessons/g16/game",
      "/lessons/drama-ep-5/video",
      "/lessons/g15/game",
      "/lessons/drama-ep-6/video",
      "/lessons/g17/game",
      "/lessons/g19/game",
    ]);
  });

  it("returns null for ids outside the track and for the wrong kind", () => {
    expect(nextFlowStep("online-scam", "game", "topic-1")).toBeNull();
    expect(nextFlowStep("online-scam", "game", "drama-ep-1")).toBeNull();
  });

  it("every clip in the track is a playable video with the clip intro page (like topic-1/6/3)", () => {
    for (const s of SCAM_FLOW_STEPS.filter((s) => s.kind === "video")) {
      const video = getVideoByLessonId(s.id);
      expect(video.lessonId).toBe(s.id);
      expect(video.skip).toBe(false);
    }
    for (const id of ["drama-ep-1", "drama-ep-5", "drama-ep-6"]) expect(getVideoByLessonId(id).showClipIntro).toBe(true);
  });

  it("ends on a leaderboard game, so the game page finishes through the leaderboard to the course end", () => {
    expect(getLeaderboardGame("g19")).toBeTruthy();
    for (const s of SCAM_FLOW_STEPS.slice(0, -1).filter((s) => s.kind === "game")) {
      expect(getLeaderboardGame(s.id)).toBeFalsy();
    }
  });

  it("leaves the media-ai track unchanged", () => {
    expect(nextFlowLessonAfterGame("topic-1")).toBe("topic-6");
    expect(nextFlowLessonAfterGame("topic-6")).toBe("topic-3");
  });
});

describe.each<[ResearchTrack, typeof RESEARCH_FLOW_STEPS, string[]]>([
  ["research", RESEARCH_FLOW_STEPS, ["/lessons/flow-g13/game"]], // as in 0.32.5
  [ELDERLY_RESEARCH, ELDERLY_FLOW_STEPS, []],
])("%s flow track", (track, steps, ending) => {
  it("runs section → G16 → G3 → G15 → (section on ?code=research only) → G1 → G6, then G13 only on ?code=research, with no videos", () => {
    let step = steps[0];
    const paths = [flowStepPath(step)];
    for (let next = nextFlowStep(track, step.kind, step.id); next; next = nextFlowStep(track, step.kind, step.id)) {
      step = next;
      paths.push(flowStepPath(step));
    }
    expect(paths).toEqual([
      "/lessons/section-media-ai/section",
      "/lessons/g16/game",
      "/lessons/topic-3/game",
      "/lessons/g15/game",
      ...(track === "research" ? ["/lessons/section-online-scam/section"] : []),
      "/lessons/topic-1/game",
      "/lessons/topic-6/game",
      ...ending,
    ]);
    expect(steps.some((s) => s.kind === "video")).toBe(false);
  });

  it("has a title for every section card", () => {
    for (const s of steps.filter((s) => s.kind === "section")) expect(SECTION_CARDS[s.id]?.title).toBeTruthy();
    expect(SECTION_CARDS["section-media-ai"].title).toBe("รู้ทันสื่อ รู้ทันเอไอ");
    expect(SECTION_CARDS["section-online-scam"].title).toBe("รู้ทันภัยหลอกลวงออนไลน์");
  });

  it("resumes at the first unplayed game, or at its section card when it opens a section", () => {
    const id = (stars: Record<string, number>) => firstIncompleteResearchStep(track, stars)?.id;
    expect(id({})).toBe("section-media-ai");
    expect(id({ g16: 3 })).toBe("topic-3");
    expect(id({ g16: 3, "topic-3": 3 })).toBe("g15");
    expect(id({ g16: 3, "topic-3": 3, g15: 3 })).toBe(track === "research" ? "section-online-scam" : "topic-1");
    expect(id({ g16: 3, "topic-3": 3, g15: 3, "topic-1": 3 })).toBe("topic-6");
  });
});

describe("research tracks", () => {
  it("wait 10 s on the first topic card on elderly_research_v1; research stays 5 s / 60 s (US-CF-66, US-CF-68)", () => {
    const waits = (track: ResearchTrack) =>
      ["section-media-ai", "section-online-scam"].map((id) => sectionCooldownMs(id, track));
    expect(waits(ELDERLY_RESEARCH)[0]).toBe(10_000);
    expect(waits("research")).toEqual([5000, 60_000]);
    expect(sectionCooldownMs("unknown", ELDERLY_RESEARCH)).toBeUndefined();
  });

  it("number the games in play order on elderly_research_v1, without counting the section cards (US-CF-55)", () => {
    expect(["g16", "topic-3", "g15", "topic-1", "topic-6"].map(elderlyGameNumber)).toEqual([1, 2, 3, 4, 5]);
    expect(elderlyGameNumber("flow-g13")).toBeUndefined();
    expect(elderlyGameNumber("section-media-ai")).toBeUndefined();
  });

  it("only the step tracks use the step engine", () => {
    expect(isStepTrack("research")).toBe(true);
    expect(isStepTrack(ELDERLY_RESEARCH)).toBe(true);
    expect(isStepTrack("online-scam")).toBe(true);
    expect(isStepTrack("media-ai")).toBe(false);
    expect(isStepTrack(undefined)).toBe(false);
  });
});

describe.each<ResearchTrack>(["research", ELDERLY_RESEARCH])("researchResumeTarget (returning to /lessons on %s)", (track) => {
  const allGames = { g16: 3, "topic-3": 3, g15: 3, "topic-1": 3, "topic-6": 3 };

  it("sends a player who left during the pre-test back to it, whatever their progress", () => {
    expect(researchResumeTarget(track, { stars: {} }, { pre: false, post: false })).toEqual({ path: "/self-assessment/pre", step: null });
    expect(researchResumeTarget(track, { stars: allGames }, { pre: false, post: false }).path).toBe("/self-assessment/pre");
  });

  it("sends a player who left during the post-test back to it instead of replaying the last game", () => {
    const target = researchResumeTarget(track, { stars: allGames, currentStep: "post-test" }, { pre: true, post: false });
    expect(target).toEqual({ path: "/self-assessment/post", step: null });
  });

  it("after G6 goes to G13 on ?code=research (it saves no stars) and to the post-test on elderly_research_v1", () => {
    const target = researchResumeTarget(track, { stars: allGames, currentStep: "game" }, { pre: true, post: false });
    expect(target.path).toBe(track === "research" ? "/lessons/flow-g13/game" : "/self-assessment/post");
  });

  it("sends a player who left on G13's leaderboard to the post-test", () => {
    const progress = { stars: allGames, currentStep: "leaderboard", currentLessonId: "flow-g13" };
    expect(researchResumeTarget(track, progress, { pre: true, post: false }).path).toBe("/self-assessment/post");
  });

  it("starts over from the first card when everything is done and the player comes back", () => {
    const target = researchResumeTarget(track, { stars: allGames, currentStep: "landing" }, { pre: true, post: true });
    expect(target.path).toBe("/lessons/section-media-ai/section");
  });

  it("goes to the course-complete page once the post-test is submitted", () => {
    const target = researchResumeTarget(track, { stars: allGames, currentStep: "post-test" }, { pre: true, post: true });
    expect(target.path).toBe("/lessons/complete");
  });

  it("otherwise resumes the track", () => {
    expect(researchResumeTarget(track, { stars: {} }, { pre: true, post: false })).toEqual({
      path: "/lessons/section-media-ai/section",
      step: { kind: "section", id: "section-media-ai" },
    });
    expect(researchResumeTarget(track, { stars: { g16: 3 }, currentStep: "game" }, { pre: true, post: false }).path).toBe(
      "/lessons/topic-3/game",
    );
  });
});
