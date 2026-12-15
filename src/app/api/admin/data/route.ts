import { NextRequest, NextResponse } from "next/server";
import { isDataExportEnabled } from "@/lib/adminAuth";
import { checkApiKey, newApiKey } from "@/lib/adminData/apiKey";
import { ADMIN_OPS, canEdit, isAdminOp } from "@/lib/adminData/ops";
import { callRpc } from "@/lib/dataApi";
import { createSupabaseServerClient, getAdminIdentity } from "@/lib/supabase/server";

/**
 * POST /api/admin/data  { op, ...input } — browse, edit and import (docs/software/16).
 * Callers are signed-in staff (cookie) or scripts with an API key (docs/software/17).
 * The actor recorded in the audit log always comes from the session or the key, never from the body.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: HEADERS });

/** CSRF guard: the browser's Origin must be this site (the host may come through the reverse proxy). */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!isDataExportEnabled()) return new NextResponse(null, { status: 404, headers: HEADERS });
  // A bearer request is judged by its key alone: no cookie fallback, and no CSRF check because
  // browsers never attach this header by themselves.
  const key = /^Bearer\s/i.test(request.headers.get("authorization") ?? "") ? await checkApiKey(request) : null;
  if (key && key.status !== "ok") {
    if (key.status === "limited") return json({ error: "too_many_attempts" }, 429);
    if (key.status === "unavailable") return json({ error: "key_check_unavailable" }, 503);
    return json({ error: "unauthenticated" }, 401);
  }
  if (!key && !isSameOrigin(request)) return json({ error: "forbidden" }, 403);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isAdminOp(body.op)) return json({ error: "invalid_request" }, 400);
  const op = ADMIN_OPS[body.op];

  let actor: string | null;
  if (key) {
    // Removing someone from ADMIN_EDITOR_EMAILS also stops their write keys, for reading too.
    if (key.scope === "write" && !canEdit(key.owner)) return json({ error: "key_owner_not_editor" }, 403);
    if (!op.api) return json({ error: "not_available_to_api" }, 403);
    if (op.api === "write" && key.scope !== "write") return json({ error: "write_key_required" }, 403);
    actor = key.actor;
  } else {
    // Writes ask the Auth server, so a removed account stops working at once.
    const identity = await getAdminIdentity(await createSupabaseServerClient(), { fresh: op.write });
    if (identity.status === "anonymous") return json({ error: "unauthenticated" }, 401);
    if (identity.status === "forbidden") return json({ error: "forbidden" }, 403);
    if (op.write && !canEdit(identity.email)) return json({ error: "not_an_editor" }, 403);
    actor = identity.email;
  }

  // zod objects drop unknown keys, including `op` itself.
  const parsed = op.input.safeParse(body);
  if (!parsed.success) return json({ error: "invalid_request", details: parsed.error.flatten() }, 400);

  try {
    const payload = { ...(parsed.data as Record<string, unknown>), ...(op.write ? { actor } : {}) };
    if (body.op === "key_create") {
      // The only time the key exists in readable form: the database gets its hash.
      const { key: secret, keyHash } = newApiKey();
      const created = await callRpc<Record<string, unknown>>(op.rpc, { ...payload, key_hash: keyHash });
      return json({ ...created, key: secret });
    }
    return json(await callRpc(op.rpc, payload));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[AdminData] ${body.op} failed:`, message);
    if (/could not find the function|function .* does not exist/i.test(message)) {
      return json({ error: "admin_schema_missing" }, 503);
    }
    return json({ error: "query_failed", message: message.slice(0, 300) }, 500);
  }
}
