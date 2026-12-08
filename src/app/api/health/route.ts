import { NextResponse } from "next/server";
import pkg from "../../../../package.json";

export const dynamic = "force-dynamic";

/** Public build/health metadata endpoint for verifying the deployed version on CAMT. */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      version: pkg.version,
      commit: process.env.BUILD_SHA || "local",
      builtAt: process.env.BUILT_AT || null,
      appMode: process.env.APP_MODE?.trim().toLowerCase() === "research" ? "research" : "normal",
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
