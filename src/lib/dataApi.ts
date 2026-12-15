import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppMode } from "@/services/progressService";

/**
 * Server-side access to Supabase over HTTPS (PostgREST).
 * docs/software/13. The browser never receives the service role key.
 *
 * Tests bind a SQL executor so the same functions run on PGlite without a network.
 */

type SqlQuery = (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;

let testQuery: SqlQuery | null = null;

export function bindTestQuery(query: SqlQuery | null): void {
  if (process.env.VITEST !== "true") {
    throw new Error("bindTestQuery is only available under Vitest");
  }
  testQuery = query;
}

function runtimeEnv(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function serviceClient(): SupabaseClient {
  const url =
    runtimeEnv("SUPABASE_INTERNAL_URL") ||
    runtimeEnv("SUPABASE_URL") ||
    runtimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = runtimeEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    throw new Error("[DataApi] SUPABASE_INTERNAL_URL / SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function asError(error: { message: string }): Error {
  return new Error(error.message);
}

function readJson<T>(value: unknown): T {
  if (typeof value === "string") return JSON.parse(value) as T;
  return value as T;
}

/** Call a public SQL function. In tests this runs the function on the bound database. */
export async function callRpc<T>(fn: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (testQuery) {
    const { rows } = await testQuery(`SELECT public.${fn}($1::jsonb) AS result`, [JSON.stringify(payload)]);
    const result = (rows[0] as { result?: unknown } | undefined)?.result;
    if (result == null) throw new Error(`[DataApi] ${fn} returned nothing`);
    return readJson<T>(result);
  }

  // The argument is `req`. `payload` would be hidden by action_logs.payload inside a SQL function.
  const { data, error } = await serviceClient().rpc(fn, { req: payload });
  if (error) throw asError(error);
  if (data == null) throw new Error(`[DataApi] ${fn} returned nothing`);
  return readJson<T>(data);
}

export async function ensureSession(
  sessionId: string,
  meta?: { appMode?: AppMode; cohortCode?: string | null },
): Promise<void> {
  const { error } = await serviceClient()
    .from("sessions")
    .upsert(
      {
        id: sessionId,
        age_range: "unknown",
        role: "elder",
        location_consent: false,
        app_mode: meta?.appMode ?? "normal",
        cohort_code: meta?.cohortCode ?? null,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (error) throw asError(error);
}

/** Bulk insert that ignores rows already there (by `id`), so a retried batch never duplicates. */
export async function insertIgnoreDuplicates(table: string, rows: Record<string, unknown>[]): Promise<void> {
  const { error } = await serviceClient().from(table).upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  // Keep the Postgres error code: callers tell a bad row (22xxx/23xxx) from an outage.
  if (error) throw Object.assign(asError(error), { code: error.code });
}

export async function upsertRow<T>(
  table: string,
  values: Record<string, unknown>,
  onConflict: string,
): Promise<T> {
  const { data, error } = await serviceClient().from(table).upsert(values, { onConflict }).select("*").single();
  if (error) throw asError(error);
  return data as T;
}

export async function insertRow<T>(table: string, values: Record<string, unknown> | Record<string, unknown>[]): Promise<T> {
  const { data, error } = await serviceClient().from(table).insert(values).select("*");
  if (error) throw asError(error);
  return data as T;
}

export async function insertRowOrDuplicate<T>(
  table: string,
  values: Record<string, unknown>,
): Promise<{ duplicate: true } | { duplicate: false; row: T }> {
  const { data, error } = await serviceClient().from(table).insert(values).select("*").maybeSingle();
  if (error) {
    if (error.code === "23505") return { duplicate: true };
    throw asError(error);
  }
  if (!data) return { duplicate: true };
  return { duplicate: false, row: data as T };
}

export async function selectRows<T>(
  table: string,
  options: {
    columns?: string;
    eq?: Record<string, unknown>;
    in?: { column: string; values: readonly unknown[] };
    order?: { column: string; ascending?: boolean };
  } = {},
): Promise<T[]> {
  let query = serviceClient().from(table).select(options.columns ?? "*");
  for (const [column, value] of Object.entries(options.eq ?? {})) query = query.eq(column, value);
  if (options.in) query = query.in(options.in.column, options.in.values as never[]);
  if (options.order) query = query.order(options.order.column, { ascending: options.order.ascending ?? true });
  const { data, error } = await query;
  if (error) throw asError(error);
  return (data ?? []) as T[];
}

export async function selectMaybe<T>(
  table: string,
  columns: string,
  eq: Record<string, unknown>,
): Promise<T | null> {
  let query = serviceClient().from(table).select(columns);
  for (const [column, value] of Object.entries(eq)) query = query.eq(column, value);
  const { data, error } = await query.maybeSingle();
  if (error) throw asError(error);
  return (data as T | null) ?? null;
}
