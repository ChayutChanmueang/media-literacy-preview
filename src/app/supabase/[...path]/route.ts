import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_PREFIXES = ["auth/v1/", "rest/v1/"];
const HOP_BY_HOP_REQ = new Set(["host", "connection", "content-length", "transfer-encoding"]);
const HOP_BY_HOP_RES = new Set(["connection", "keep-alive", "transfer-encoding", "content-encoding"]);

async function proxySupabase(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const joined = path.join("/");

  if (!ALLOWED_PREFIXES.some((prefix) => joined.startsWith(prefix) || `${joined}/` === prefix)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const target = (
    process.env.SUPABASE_INTERNAL_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "http://ageconnect-ml-envoy:8000"
  ).replace(/\/+$/, "");

  const upstreamUrl = `${target}/${joined}${req.nextUrl.search}`;
  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQ.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const upstream = await fetch(upstreamUrl, {
    method: req.method,
    headers,
    body: hasBody ? await req.arrayBuffer() : undefined,
    redirect: "manual",
  });

  const resHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_RES.has(key.toLowerCase())) {
      resHeaders.set(key, value);
    }
  });

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: resHeaders,
  });
}

export const GET = proxySupabase;
export const POST = proxySupabase;
export const PUT = proxySupabase;
export const PATCH = proxySupabase;
export const DELETE = proxySupabase;
export const OPTIONS = proxySupabase;
