/**
 * elderly_research_v1 only: the fixed rounds every participant plays (US-CF-56), in play order, and how the games open
 * (US-CF-57: straight on the first item, no GameIntro). Change the items here — the games hold no copy.
 *
 * The game page passes these props on that track. Without them (normal mode, ?code=research, dev hub, /admin/games) each game
 * draws its usual random round and shows its intro.
 */
export type GameRoundProps = {
  /** Item ids to play, in order. Omitted = the game's own random round. */
  itemIds?: readonly string[];
  /** Open on the first item instead of the GameIntro page. */
  skipIntro?: boolean;
  /** Position of the game in the research track (elderlyGameNumber in flow.ts), shown as "เกมที่ N". */
  gameNumber?: number;
};

type ResearchGameRound = Required<Omit<GameRoundProps, "gameNumber">> & {
  /** G15 only: itemIds are the topics offered, this is how many the player asks. */
  questionsToAsk?: number;
};

/** Keyed by lesson id (same ids as ELDERLY_FLOW_STEPS in flow.ts). */
export const ELDERLY_GAME_ROUNDS = {
  // G16 คิดก่อนโพสต์: ไม่ควรโพสต์, โพสต์ได้
  g16: { skipIntro: true, itemIds: ["chiangmai-trip", "temple-merit"] },
  // G3 เอไอ หรือ ของจริง: ปลอม (ตัดต่อ), จริง, ปลอม (เอไอ)
  "topic-3": { skipIntro: true, itemIds: ["g3-edited-naga", "g3-real-songkran", "g3-ai-market"] },
  // G15 ลองถาม เอไอ: เลือกถาม 1 จาก 3 เรื่อง — ทางสำรองแบบเรื่องเดียว: เหลือแค่ "g15-01"
  g15: { skipIntro: true, itemIds: ["g15-01", "g15-05", "g15-07"], questionsToAsk: 1 },
  // G1 จริงหรือมั่ว: ปลอม, จริง
  "topic-1": { skipIntro: true, itemIds: ["g1-v2-q6", "g1-v2-q9"] },
  // G6 จำลองแชทไลน์: ใบสั่งจราจร, หลานเปลี่ยนเบอร์
  "topic-6": { skipIntro: true, itemIds: ["g6-v2-s1", "g6-v2-s5"] },
} as const satisfies Record<string, ResearchGameRound>;

/** The items with these ids, in the order of `ids`. Unknown ids are dropped (researchGames.test.ts guards the list). */
export function pickItemsById<T extends { id: string }>(pool: readonly T[], ids: readonly string[]): T[] {
  return ids.flatMap((id) => pool.find((item) => item.id === id) ?? []);
}
