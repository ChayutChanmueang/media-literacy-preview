import { describe, expect, it } from "vitest";
import { ELDERLY_FLOW_STEPS } from "@/lib/flow";
import { ELDERLY_GAME_ROUNDS, pickItemsById } from "@/lib/researchGames";
import G16_ITEMS from "@/data/g16-post-items.json";
import G15_ITEMS from "@/data/g15-chat-items.json";
import G3_QUESTIONS from "@/data/g3-questions.json";
import { QUESTIONS as G1_QUESTIONS } from "@/components/G1FactCheck";
import { SCENARIOS as G6_SCENARIOS } from "@/components/G6LineSimulation";

const POOLS: Record<keyof typeof ELDERLY_GAME_ROUNDS, { id: string }[]> = {
  g16: G16_ITEMS.filter((p) => p.enabled),
  "topic-3": G3_QUESTIONS.pool,
  g15: G15_ITEMS,
  "topic-1": G1_QUESTIONS,
  "topic-6": G6_SCENARIOS,
};

describe("research game rounds (US-CF-56)", () => {
  it("covers every game in the elderly_research_v1 track", () => {
    const games = ELDERLY_FLOW_STEPS.filter((s) => s.kind === "game").map((s) => s.id);
    expect(Object.keys(ELDERLY_GAME_ROUNDS).sort()).toEqual([...games].sort());
  });

  it("only names items that exist (and are enabled), so no round comes out short", () => {
    for (const [lessonId, round] of Object.entries(ELDERLY_GAME_ROUNDS)) {
      const picked = pickItemsById(POOLS[lessonId as keyof typeof POOLS], round.itemIds);
      expect(picked.map((item) => item.id), lessonId).toEqual([...round.itemIds]);
    }
  });

  it("mixes right and wrong answers as agreed", () => {
    const g16 = pickItemsById(G16_ITEMS, ELDERLY_GAME_ROUNDS.g16.itemIds);
    expect(g16.map((p) => p.should_post)).toEqual([false, true]);
    const g3 = pickItemsById(G3_QUESTIONS.pool, ELDERLY_GAME_ROUNDS["topic-3"].itemIds);
    expect(g3.map((q) => q.isAi)).toEqual([true, false, true]);
    const g1 = pickItemsById(G1_QUESTIONS, ELDERLY_GAME_ROUNDS["topic-1"].itemIds);
    expect(g1.map((q) => q.answer)).toEqual(["fake", "real"]);
  });

  it("G15 never asks for more questions than it offers", () => {
    const { itemIds, questionsToAsk } = ELDERLY_GAME_ROUNDS.g15;
    expect(questionsToAsk).toBeLessThanOrEqual(itemIds.length);
  });
});
