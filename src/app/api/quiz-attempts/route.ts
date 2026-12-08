import { NextRequest, NextResponse } from "next/server";
import { upsertRow } from "@/lib/dataApi";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { session_id, test_type, score, completed_at } = body;

    const attempt = await upsertRow("quiz_attempts", {
      session_id,
      test_type,
      score,
      completed_at: completed_at || new Date().toISOString(),
    }, "session_id,test_type");

    return NextResponse.json({ success: true, attempt }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/quiz-attempts:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
