import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/database";
import { toCsv, type CsvRow } from "@/lib/export/csv";
import { parseTrackFilter, type ResearchTrack } from "@/lib/researchTrack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const DATASETS = ["sessions", "action_logs", "self_assessment", "quiz"] as const;
type AnalyticsDataset = (typeof DATASETS)[number];

const APP_MODES = ["normal", "research"] as const;
type AnalyticsAppMode = (typeof APP_MODES)[number];

const FORMATS = ["json", "csv"] as const;
type AnalyticsFormat = (typeof FORMATS)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AnalyticsExportQuery {
  dataset: AnalyticsDataset;
  from?: string;
  to?: string;
  appMode?: AnalyticsAppMode;
  cohortCode?: string;
  track?: ResearchTrack;
  format: AnalyticsFormat;
  eventName?: string;
  sessionId?: string;
}

interface DatasetSpec {
  columns: readonly string[];
  baseSql: string;
  dateColumn: string;
  sessionAlias: string;
  sessionIdColumn: string;
  /** Column holding the row's own research track; without it the session's track is used. */
  trackColumn?: string;
  orderBy: string;
  supportsEventFilter?: boolean;
}

const DATASET_SPECS: Record<AnalyticsDataset, DatasetSpec> = {
  sessions: {
    columns: [
      "id",
      "age_range",
      "role",
      "location_consent",
      "selected_district",
      "selected_sub_district",
      "app_mode",
      "cohort_code",
      "created_at",
    ],
    baseSql: `
      SELECT s.id::text AS id,
             s.age_range,
             s.role,
             s.location_consent,
             s.selected_district,
             s.selected_sub_district,
             s.app_mode,
             s.cohort_code,
             s.created_at
      FROM public.sessions s
    `,
    dateColumn: "s.created_at",
    sessionAlias: "s",
    sessionIdColumn: "s.id",
    orderBy: "s.created_at ASC, s.id ASC",
  },
  action_logs: {
    columns: ["id", "session_id", "event_name", "page_url", "payload", "created_at", "app_mode", "cohort_code"],
    baseSql: `
      SELECT l.id::text AS id,
             l.session_id::text AS session_id,
             l.event_name,
             l.page_url,
             l.payload,
             l.created_at,
             s.app_mode,
             s.cohort_code
      FROM public.action_logs l
      LEFT JOIN public.sessions s ON s.id = l.session_id
    `,
    dateColumn: "l.created_at",
    sessionAlias: "s",
    sessionIdColumn: "l.session_id",
    orderBy: "l.created_at ASC, l.id ASC",
    supportsEventFilter: true,
  },
  self_assessment: {
    columns: [
      "submission_uuid",
      "session_id",
      "phase",
      "item_set",
      "started_at",
      "submitted_at",
      "received_at",
      "submission_app_mode",
      "research_track",
      "app_version",
      "is_dev_skip",
      "source",
      "item_id",
      "sort_order",
      "item_text",
      "value",
      "shown_position",
      "age_range",
      "role",
      "selected_district",
      "selected_sub_district",
      "app_mode",
      "cohort_code",
    ],
    baseSql: `
      SELECT sub.submission_uuid::text AS submission_uuid,
             sub.session_id::text AS session_id,
             sub.phase,
             sub.item_set,
             sub.started_at,
             sub.submitted_at,
             sub.received_at,
             sub.app_mode AS submission_app_mode,
             sub.research_track,
             sub.app_version,
             sub.is_dev_skip,
             sub.source,
             ans.item_id,
             itm.sort_order::int AS sort_order,
             itm.text AS item_text,
             ans.value::int AS value,
             ans.shown_position::int AS shown_position,
             s.age_range,
             s.role,
             s.selected_district,
             s.selected_sub_district,
             s.app_mode,
             s.cohort_code
      FROM public.self_assessment_all_submissions sub
      JOIN public.self_assessment_all_answers ans ON ans.submission_uuid = sub.submission_uuid
      JOIN public.self_assessment_items itm ON itm.item_set = ans.item_set AND itm.item_id = ans.item_id
      LEFT JOIN public.sessions s ON s.id = sub.session_id
    `,
    dateColumn: "sub.submitted_at",
    sessionAlias: "s",
    sessionIdColumn: "sub.session_id",
    trackColumn: "sub.research_track",
    orderBy: "sub.submitted_at ASC, sub.session_id ASC, sub.phase DESC, ans.shown_position ASC",
  },
  quiz: {
    columns: [
      "attempt_id",
      "session_id",
      "test_type",
      "score",
      "completed_at",
      "answer_id",
      "question_id",
      "sort_order",
      "question_text",
      "selected_option_id",
      "selected_option_text",
      "is_correct",
      "answered_at",
      "age_range",
      "role",
      "selected_district",
      "selected_sub_district",
      "app_mode",
      "cohort_code",
    ],
    baseSql: `
      SELECT qa.id::text AS attempt_id,
             qa.session_id::text AS session_id,
             qa.test_type,
             qa.score::int AS score,
             qa.completed_at,
             ans.id::text AS answer_id,
             ans.question_id,
             qq.sort_order::int AS sort_order,
             qq.question_text,
             ans.selected_option_id::text AS selected_option_id,
             qo.option_text AS selected_option_text,
             ans.is_correct,
             ans.created_at AS answered_at,
             s.age_range,
             s.role,
             s.selected_district,
             s.selected_sub_district,
             s.app_mode,
             s.cohort_code
      FROM public.quiz_attempts qa
      JOIN public.quiz_answers ans ON ans.attempt_id = qa.id
      JOIN public.quiz_questions qq ON qq.id = ans.question_id
      JOIN public.quiz_options qo ON qo.id = ans.selected_option_id
      LEFT JOIN public.sessions s ON s.id = qa.session_id
    `,
    dateColumn: "qa.completed_at",
    sessionAlias: "s",
    sessionIdColumn: "qa.session_id",
    orderBy: "qa.completed_at ASC, qa.id ASC, qq.sort_order ASC, ans.created_at ASC",
  },
};

function jsonError(error: string, status: number, message?: string) {
  return NextResponse.json(message ? { error, message } : { error }, { status, headers: BASE_HEADERS });
}

function isOneOf<const T extends readonly string[]>(value: string, allowed: T): value is T[number] {
  return (allowed as readonly string[]).includes(value);
}

function verifyBearerToken(authHeader: string | null, expectedKey: string): boolean {
  if (!authHeader) return false;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!match) return false;

  const provided = Buffer.from(match[1], "utf8");
  const expected = Buffer.from(expectedKey, "utf8");
  const maxLen = Math.max(provided.length, expected.length);
  const paddedProvided = Buffer.alloc(maxLen);
  const paddedExpected = Buffer.alloc(maxLen);
  provided.copy(paddedProvided);
  expected.copy(paddedExpected);

  return crypto.timingSafeEqual(paddedProvided, paddedExpected) && provided.length === expected.length;
}

type ParseResult =
  | { ok: true; value: AnalyticsExportQuery }
  | { ok: false; message: string };

function parseDateParam(searchParams: URLSearchParams, name: "from" | "to"): { ok: true; value?: string } | { ok: false; message: string } {
  const raw = searchParams.get(name)?.trim();
  if (!raw) return { ok: true, value: undefined };
  if (Number.isNaN(Date.parse(raw))) {
    return { ok: false, message: `Invalid ${name} date parameter` };
  }
  return { ok: true, value: raw };
}

function parseAnalyticsQuery(searchParams: URLSearchParams): ParseResult {
  const rawDataset = searchParams.get("dataset")?.trim() || "action_logs";
  if (!isOneOf(rawDataset, DATASETS)) {
    return { ok: false, message: `Invalid dataset: ${rawDataset}` };
  }

  const rawFormat = searchParams.get("format")?.trim() || "json";
  if (!isOneOf(rawFormat, FORMATS)) {
    return { ok: false, message: `Invalid format: ${rawFormat}` };
  }

  const from = parseDateParam(searchParams, "from");
  if (!from.ok) return from;

  const to = parseDateParam(searchParams, "to");
  if (!to.ok) return to;

  const rawAppMode = searchParams.get("app_mode")?.trim();
  let appMode: AnalyticsAppMode | undefined;
  if (rawAppMode) {
    if (!isOneOf(rawAppMode, APP_MODES)) {
      return { ok: false, message: `Invalid app_mode: ${rawAppMode}` };
    }
    appMode = rawAppMode;
  }

  const cohortCode = searchParams.get("cohort_code")?.trim() || undefined;
  const track = parseTrackFilter(searchParams.get("track"));
  if (track === undefined) return { ok: false, message: "Invalid track parameter" };
  const eventName = (searchParams.get("event_name") ?? searchParams.get("event"))?.trim() || undefined;
  const rawSessionId = (searchParams.get("session_id") ?? searchParams.get("session"))?.trim();
  if (rawSessionId && !UUID_RE.test(rawSessionId)) {
    return { ok: false, message: "Invalid session_id parameter" };
  }

  return {
    ok: true,
    value: {
      dataset: rawDataset,
      from: from.value,
      to: to.value,
      appMode,
      cohortCode,
      track: track ?? undefined,
      format: rawFormat,
      eventName,
      sessionId: rawSessionId || undefined,
    },
  };
}

function buildDatasetSql(spec: DatasetSpec, query: AnalyticsExportQuery): { text: string; values: unknown[] } {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (query.from) {
    values.push(query.from);
    conditions.push(`${spec.dateColumn} >= $${values.length}::timestamptz`);
  }
  if (query.to) {
    values.push(query.to);
    conditions.push(`${spec.dateColumn} <= $${values.length}::timestamptz`);
  }
  if (query.appMode) {
    values.push(query.appMode);
    conditions.push(`${spec.sessionAlias}.app_mode = $${values.length}`);
  }
  if (query.cohortCode) {
    values.push(query.cohortCode);
    conditions.push(`${spec.sessionAlias}.cohort_code = $${values.length}`);
  }
  if (query.track) {
    values.push(query.track);
    conditions.push(
      spec.trackColumn
        ? `${spec.trackColumn} = $${values.length}`
        : `EXISTS (SELECT 1 FROM public.research_session_tracks t WHERE t.session_id = ${spec.sessionIdColumn} AND t.research_track = $${values.length})`,
    );
  }
  if (query.eventName && spec.supportsEventFilter) {
    values.push(query.eventName);
    conditions.push(`l.event_name = $${values.length}`);
  }
  if (query.sessionId) {
    values.push(query.sessionId);
    conditions.push(`${spec.sessionIdColumn} = $${values.length}::uuid`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  return {
    text: `${spec.baseSql} ${whereClause} ORDER BY ${spec.orderBy}`,
    values,
  };
}

export async function GET(request: NextRequest) {
  const expectedKey = process.env.ANALYTICS_EXPORT_KEY?.trim();
  if (!expectedKey) {
    return jsonError("analytics_export_disabled", 404);
  }

  if (!verifyBearerToken(request.headers.get("authorization"), expectedKey)) {
    return jsonError("unauthorized", 401);
  }

  const parsed = parseAnalyticsQuery(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return jsonError("invalid_request", 400, parsed.message);
  }

  const query = parsed.value;
  const spec = DATASET_SPECS[query.dataset];
  const sql = buildDatasetSql(spec, query);

  let client: PoolClient | null = null;
  try {
    const dbClient = await getDatabasePool().connect();
    client = dbClient;
    await dbClient.query("BEGIN READ ONLY");
    const result = await dbClient.query(sql.text, sql.values);
    await dbClient.query("COMMIT");

    const rows = result.rows as CsvRow[];
    if (query.format === "csv") {
      const csv = toCsv(spec.columns, rows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          ...BASE_HEADERS,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${query.dataset}.csv"`,
        },
      });
    }

    return NextResponse.json(
      {
        dataset: query.dataset,
        count: rows.length,
        rows,
      },
      { status: 200, headers: BASE_HEADERS },
    );
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }
    console.error("[AnalyticsExport] Export failed:", error);
    return jsonError("export_failed", 500);
  } finally {
    client?.release();
  }
}
