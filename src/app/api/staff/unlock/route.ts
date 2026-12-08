import { NextRequest, NextResponse } from "next/server";
import { STAFF_MODE_COOKIE, verifyStaffPin } from "@/lib/appMode";

const STAFF_COOKIE_MAX_AGE = 86400;

export async function POST(req: NextRequest) {
  if (!process.env.STAFF_MODE_PIN?.trim()) {
    return NextResponse.json({ error: "Staff unlock is not configured" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const pin = typeof body === "object" && body !== null ? (body as { pin?: unknown }).pin : undefined;
  if (typeof pin !== "string") {
    return NextResponse.json({ error: "PIN must be a string" }, { status: 400 });
  }

  if (!verifyStaffPin(pin)) {
    return NextResponse.json({ error: "Invalid PIN" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(STAFF_MODE_COOKIE, "1", {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    maxAge: STAFF_COOKIE_MAX_AGE,
  });
  return response;
}
