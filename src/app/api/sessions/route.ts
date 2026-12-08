import { NextRequest, NextResponse } from "next/server";
import { getSessionModeFromCookies } from "@/lib/appMode";
import { upsertRow } from "@/lib/dataApi";
import type { AppMode } from "@/services/progressService";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      age_range,
      role,
      location_consent,
      selected_district,
      selected_sub_district,
      gps_latitude,
      gps_longitude,
      user_agent,
      device_metadata,
      app_mode,
      cohort_code,
    } = body;

    const cookieMeta = getSessionModeFromCookies(req.cookies);
    const resolvedAppMode: AppMode =
      app_mode === "research" || app_mode === "normal" ? app_mode : cookieMeta.appMode;
    const resolvedCohortCode =
      typeof cohort_code === "string" && cohort_code.trim() !== ""
        ? cohort_code.trim()
        : cookieMeta.cohortCode;

    const session = await upsertRow("sessions", {
      id,
      age_range,
      role: role || "elder",
      location_consent,
      selected_district: selected_district || null,
      selected_sub_district: selected_sub_district || null,
      gps_latitude: gps_latitude || null,
      gps_longitude: gps_longitude || null,
      user_agent: user_agent || null,
      device_metadata: device_metadata ?? null,
      app_mode: resolvedAppMode,
      cohort_code: resolvedCohortCode,
    }, "id");

    return NextResponse.json({ success: true, session });
  } catch (error) {
    console.error("Error in POST /api/sessions:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
