import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callRpc, selectMaybe } from "@/lib/dataApi";
import { isSupportedLeaderboardGid, type LeaderboardEntry } from "@/lib/leaderboard";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

export async function GET(request: NextRequest) {
  const gid = request.nextUrl.searchParams.get("gid")?.toUpperCase() ?? "";
  const requestedLimit = Number(request.nextUrl.searchParams.get("limit") ?? DEFAULT_LIMIT);
  const requestedPlayerUuid = request.nextUrl.searchParams.get("player_uuid");

  if (!isSupportedLeaderboardGid(gid)) {
    return NextResponse.json({ error: "ไม่พบเกมที่ต้องการดูอันดับ" }, { status: 400 });
  }

  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > MAX_LIMIT) {
    return NextResponse.json(
      { error: `limit ต้องเป็นจำนวนเต็มระหว่าง 1–${MAX_LIMIT}` },
      { status: 400 },
    );
  }

  const parsedPlayerUuid = requestedPlayerUuid
    ? z.string().uuid().safeParse(requestedPlayerUuid)
    : null;
  if (parsedPlayerUuid && !parsedPlayerUuid.success) {
    return NextResponse.json({ error: "player_uuid ไม่ถูกต้อง" }, { status: 400 });
  }
  const playerUuid = parsedPlayerUuid?.data ?? null;

  try {
    const [game, board] = await Promise.all([
      selectMaybe<{ gid: string; name: string }>("game_id", "gid, name", { gid }),
      callRpc<{ entries: LeaderboardEntry[]; currentPlayer: LeaderboardEntry | null }>("get_leaderboard", {
        gid,
        limit: requestedLimit,
        player_uuid: playerUuid,
      }),
    ]);

    if (!game) {
      return NextResponse.json({ error: "ยังไม่ได้เปิดใช้ Leaderboard สำหรับเกมนี้" }, { status: 404 });
    }

    return NextResponse.json(
      {
        game,
        entries: board.entries,
        currentPlayer: board.currentPlayer,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Error in GET /api/leaderboard:", error);
    return NextResponse.json({ error: "ไม่สามารถโหลดกระดานคะแนนได้" }, { status: 500 });
  }
}
