import { NextRequest, NextResponse } from "next/server";
import { callRpc } from "@/lib/dataApi";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { session_id, lesson_id, video_completed_at, game_completed_at } = body;

    const progress = await callRpc("upsert_lesson_progress", {
      session_id,
      lesson_id,
      video_completed_at: video_completed_at || null,
      game_completed_at: game_completed_at || null,
    });

    return NextResponse.json({ success: true, progress });
  } catch (error) {
    console.error("Error in POST /api/lesson-progress:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
