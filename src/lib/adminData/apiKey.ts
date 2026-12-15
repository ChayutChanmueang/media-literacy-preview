import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { callRpc } from "@/lib/dataApi";
import { bearerToken } from "@/lib/monitorAuth";

/**
 * API keys for scripts calling /api/admin/data (docs/software/17). Editors create them on /admin/api-keys.
 * The database holds only the hash, and every request asks it, so revoking takes effect at once.
 */

const KEY_PATTERN = /^mlk_[A-Za-z0-9_-]{43}$/;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 60_000;
const MAX_TRACKED_CLIENTS = 1000;

const failures = new Map<string, { count: number; resetAt: number }>();

/** Test hook. */
export function resetApiKeyAuthState(): void {
  failures.clear();
}

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** 256 random bits, so a plain SHA-256 is enough: there is nothing to guess from the hash. */
export function newApiKey(): { key: string; keyHash: string } {
  const key = `mlk_${randomBytes(32).toString("base64url")}`;
  return { key, keyHash: hash(key) };
}

export type ApiKeyCheck =
  | { status: "ok"; scope: "read" | "write"; owner: string; actor: string }
  | { status: "bad" | "limited" | "unavailable" };

type Found = { status: "ok"; name: string; scope: "read" | "write"; created_by: string } | { status: "invalid" };

export async function checkApiKey(request: NextRequest, now: number = Date.now()): Promise<ApiKeyCheck> {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const entry = failures.get(client);
  const recent = entry && entry.resetAt > now ? entry : null;
  if (recent && recent.count >= MAX_FAILURES) return { status: "limited" };

  const presented = bearerToken(request.headers.get("authorization"));
  let found: Found = { status: "invalid" };
  if (presented && KEY_PATTERN.test(presented)) {
    try {
      found = await callRpc<Found>("admin_api_key_check", { key_hash: hash(presented) });
    } catch (error) {
      console.error("[AdminApi] could not check a key:", error instanceof Error ? error.message : error);
      return { status: "unavailable" };
    }
  }

  if (found.status !== "ok") {
    if (failures.size >= MAX_TRACKED_CLIENTS) failures.clear();
    failures.set(client, { count: (recent?.count ?? 0) + 1, resetAt: recent?.resetAt ?? now + FAILURE_WINDOW_MS });
    return { status: "bad" };
  }
  failures.delete(client);
  return { status: "ok", scope: found.scope, owner: found.created_by, actor: `api:${found.name} (${found.created_by})` };
}
