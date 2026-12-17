import type { Queryable } from "@/lib/export/queries";

export const ALLOWED_WINDOWS = [15, 60, 360, 1440] as const;
export type MonitorWindowMinutes = (typeof ALLOWED_WINDOWS)[number];
export type MonitorAppModeFilter = "all" | "research" | "normal";

export interface MonitorQuery {
  windowMinutes: MonitorWindowMinutes;
  appMode: MonitorAppModeFilter;
  cohortCode: string | null;
}

export interface MonitorSummary {
  totalSessions: number;
  researchSessions: number;
  normalSessions: number;
  registeredSessions: number;
  totalEvents: number;
  preAssessments: number;
  postAssessments: number;
}

export interface MonitorTimelinePoint {
  bucketLabel: string;
  sessions: number;
  events: number;
}

export interface MonitorEventCount {
  eventName: string;
  count: number;
}

export interface MonitorCohortCount {
  appMode: string;
  cohortCode: string;
  sessions: number;
}

export interface MonitorRecentEvent {
  id: string;
  createdAt: string;
  eventName: string;
  pageUrl: string | null;
  sessionId: string | null;
  appMode: string | null;
  cohortCode: string | null;
}

export interface MonitorSnapshot {
  generatedAt: string;
  windowMinutes: MonitorWindowMinutes;
  bucketMinutes: number;
  summary: MonitorSummary;
  timeline: MonitorTimelinePoint[];
  topEvents: MonitorEventCount[];
  cohorts: MonitorCohortCount[];
  recentEvents: MonitorRecentEvent[];
}

const BUCKET_MINUTES_BY_WINDOW: Record<MonitorWindowMinutes, number> = {
  15: 1,
  60: 5,
  360: 30,
  1440: 60,
};

export function parseMonitorQuery(searchParams: URLSearchParams): MonitorQuery {
  const rawWindow = Number(searchParams.get("windowMinutes") ?? "60");
  const windowMinutes: MonitorWindowMinutes = (ALLOWED_WINDOWS as readonly number[]).includes(rawWindow)
    ? (rawWindow as MonitorWindowMinutes)
    : 60;

  const rawMode = (searchParams.get("appMode") ?? "all").trim().toLowerCase();
  const appMode: MonitorAppModeFilter =
    rawMode === "research" || rawMode === "normal" ? rawMode : "all";

  const cohortCode = searchParams.get("cohortCode")?.trim() || null;
  return { windowMinutes, appMode, cohortCode };
}

export async function readMonitorSnapshot(
  db: Queryable,
  query: MonitorQuery,
  now: Date = new Date(),
): Promise<MonitorSnapshot> {
  const bucketMinutes = BUCKET_MINUTES_BY_WINDOW[query.windowMinutes];
  const sinceIso = new Date(now.getTime() - query.windowMinutes * 60_000).toISOString();
  const modeFilter = query.appMode === "all" ? null : query.appMode;
  const cohortFilter = query.cohortCode;

  const summaryRows = (
    await db.query(
      `SELECT
         count(*)::int AS total_sessions,
         count(*) FILTER (WHERE s.app_mode = 'research')::int AS research_sessions,
         count(*) FILTER (WHERE s.app_mode = 'normal')::int AS normal_sessions,
         count(*) FILTER (WHERE s.location_consent = true)::int AS registered_sessions
       FROM public.sessions s
       WHERE s.created_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.app_mode = $2)
         AND ($3::text IS NULL OR s.cohort_code = $3)`,
      [sinceIso, modeFilter, cohortFilter],
    )
  ).rows as Array<{
    total_sessions: number;
    research_sessions: number;
    normal_sessions: number;
    registered_sessions: number;
  }>;

  const eventTotalRows = (
    await db.query(
      `SELECT count(*)::int AS total_events
       FROM public.action_logs l
       LEFT JOIN public.sessions s ON s.id = l.session_id
       WHERE l.created_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.app_mode = $2)
         AND ($3::text IS NULL OR s.cohort_code = $3)`,
      [sinceIso, modeFilter, cohortFilter],
    )
  ).rows as Array<{ total_events: number }>;

  const assessmentRows = (
    await db.query(
      `SELECT
         count(*) FILTER (WHERE a.phase = 'pre')::int AS pre_count,
         count(*) FILTER (WHERE a.phase = 'post')::int AS post_count
       FROM public.self_assessment_all_submissions a
       LEFT JOIN public.sessions s ON s.id = a.session_id
       WHERE a.submitted_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.app_mode = $2)
         AND ($3::text IS NULL OR s.cohort_code = $3)`,
      [sinceIso, modeFilter, cohortFilter],
    )
  ).rows as Array<{ pre_count: number; post_count: number }>;

  const bucketSeconds = bucketMinutes * 60;
  const timelineRows = (
    await db.query(
      `WITH session_buckets AS (
         SELECT
           to_timestamp(floor(extract(epoch FROM s.created_at) / $4) * $4) AS bucket_ts,
           count(*)::int AS cnt
         FROM public.sessions s
         WHERE s.created_at >= $1::timestamptz
           AND ($2::text IS NULL OR s.app_mode = $2)
           AND ($3::text IS NULL OR s.cohort_code = $3)
         GROUP BY 1
       ),
       event_buckets AS (
         SELECT
           to_timestamp(floor(extract(epoch FROM l.created_at) / $4) * $4) AS bucket_ts,
           count(*)::int AS cnt
         FROM public.action_logs l
         LEFT JOIN public.sessions s ON s.id = l.session_id
         WHERE l.created_at >= $1::timestamptz
           AND ($2::text IS NULL OR s.app_mode = $2)
           AND ($3::text IS NULL OR s.cohort_code = $3)
         GROUP BY 1
       ),
       all_buckets AS (
         SELECT bucket_ts FROM session_buckets
         UNION
         SELECT bucket_ts FROM event_buckets
       )
       SELECT
         to_char(b.bucket_ts AT TIME ZONE 'Asia/Bangkok', 'HH24:MI') AS bucket_label,
         COALESCE(sb.cnt, 0)::int AS sessions,
         COALESCE(eb.cnt, 0)::int AS events
       FROM all_buckets b
       LEFT JOIN session_buckets sb ON sb.bucket_ts = b.bucket_ts
       LEFT JOIN event_buckets eb ON eb.bucket_ts = b.bucket_ts
       ORDER BY b.bucket_ts ASC`,
      [sinceIso, modeFilter, cohortFilter, bucketSeconds],
    )
  ).rows as Array<{ bucket_label: string; sessions: number; events: number }>;

  const topEventRows = (
    await db.query(
      `SELECT l.event_name, count(*)::int AS cnt
       FROM public.action_logs l
       LEFT JOIN public.sessions s ON s.id = l.session_id
       WHERE l.created_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.app_mode = $2)
         AND ($3::text IS NULL OR s.cohort_code = $3)
       GROUP BY l.event_name
       ORDER BY cnt DESC, l.event_name ASC
       LIMIT 8`,
      [sinceIso, modeFilter, cohortFilter],
    )
  ).rows as Array<{ event_name: string; cnt: number }>;

  const cohortRows = (
    await db.query(
      `SELECT
         COALESCE(s.app_mode, 'normal') AS app_mode,
         COALESCE(NULLIF(s.cohort_code, ''), '(none)') AS cohort_code,
         count(*)::int AS cnt
       FROM public.sessions s
       WHERE s.created_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.app_mode = $2)
         AND ($3::text IS NULL OR s.cohort_code = $3)
       GROUP BY 1, 2
       ORDER BY cnt DESC, 1, 2
       LIMIT 10`,
      [sinceIso, modeFilter, cohortFilter],
    )
  ).rows as Array<{ app_mode: string; cohort_code: string; cnt: number }>;

  const recentRows = (
    await db.query(
      `SELECT
         l.id::text AS id,
         to_char(l.created_at AT TIME ZONE 'Asia/Bangkok', 'HH24:MI:SS') AS created_at,
         l.event_name,
         l.page_url,
         l.session_id::text AS session_id,
         s.app_mode,
         s.cohort_code
       FROM public.action_logs l
       LEFT JOIN public.sessions s ON s.id = l.session_id
       WHERE l.created_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.app_mode = $2)
         AND ($3::text IS NULL OR s.cohort_code = $3)
       ORDER BY l.created_at DESC
       LIMIT 12`,
      [sinceIso, modeFilter, cohortFilter],
    )
  ).rows as Array<{
    id: string;
    created_at: string;
    event_name: string;
    page_url: string | null;
    session_id: string | null;
    app_mode: string | null;
    cohort_code: string | null;
  }>;

  const s = summaryRows[0] ?? {
    total_sessions: 0,
    research_sessions: 0,
    normal_sessions: 0,
    registered_sessions: 0,
  };
  const e = eventTotalRows[0] ?? { total_events: 0 };
  const a = assessmentRows[0] ?? { pre_count: 0, post_count: 0 };

  return {
    generatedAt: now.toISOString(),
    windowMinutes: query.windowMinutes,
    bucketMinutes,
    summary: {
      totalSessions: s.total_sessions,
      researchSessions: s.research_sessions,
      normalSessions: s.normal_sessions,
      registeredSessions: s.registered_sessions,
      totalEvents: e.total_events,
      preAssessments: a.pre_count,
      postAssessments: a.post_count,
    },
    timeline: timelineRows.map((r) => ({
      bucketLabel: r.bucket_label,
      sessions: r.sessions,
      events: r.events,
    })),
    topEvents: topEventRows.map((r) => ({
      eventName: r.event_name,
      count: r.cnt,
    })),
    cohorts: cohortRows.map((r) => ({
      appMode: r.app_mode,
      cohortCode: r.cohort_code,
      sessions: r.cnt,
    })),
    recentEvents: recentRows.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      eventName: r.event_name,
      pageUrl: r.page_url,
      sessionId: r.session_id,
      appMode: r.app_mode,
      cohortCode: r.cohort_code,
    })),
  };
}
