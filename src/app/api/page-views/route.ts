import { NextRequest, NextResponse } from "next/server";
import { getSessionModeFromCookies } from "@/lib/appMode";
import { ensureSession, insertRow } from "@/lib/dataApi";
import { isUuid } from "@/lib/sessionRows";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { session_id, page_path, referrer, duration_seconds } = body;

    if (isUuid(session_id)) await ensureSession(session_id, getSessionModeFromCookies(req.cookies));

    const rows = await insertRow<Record<string, unknown>[]>("page_views", {
      session_id: isUuid(session_id) ? session_id : null,
      page_path,
      referrer: referrer || null,
      duration_seconds: duration_seconds || 0,
    });

    return NextResponse.json({ success: true, page_view: rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/page-views:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
