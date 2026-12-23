import type { Queryable } from "@/lib/export/queries";
import { readRegistration, readSelfAssessmentItems } from "@/lib/export/queries";
import type { ResearchTrack } from "@/lib/researchTrack";

/**
 * Aggregates for the monitoring API (docs/software/14-monitor-api.md). Everything returned here is a
 * count or an average: no session ids, no per-person answers. Groups smaller than `minGroup` are
 * reported as `null` so a small district or age band cannot single anyone out.
 */

export const DEFAULT_MIN_GROUP = 5;

// ---------------------------------------------------------------------------------------------
// Usage (event log)
// ---------------------------------------------------------------------------------------------

export const FUNNEL_EVENTS = [
  "landing_page_view",
  "consent_page_view",
  "consent_submitted",
  "enter_video",
  "game_start",
  "game_complete",
  "course_completion_view",
  "generate_certificate",
] as const;

export interface UsageQuery {
  from: Date;
  to: Date;
  excludeCohort: string | null;
  /** Only sessions of one research link; null or absent = all. */
  track?: ResearchTrack | null;
}

export interface UsageAggregate {
  from: string;
  to: string;
  sessions: number;
  events: number;
  funnel: Record<string, number>;
  peakActiveSessions5min: number;
  every5min: { slot: string; activeSessions: number; events: number }[];
  topEvents: { event: string; events: number; sessions: number }[];
}

const COHORT_FILTER = `($3::text IS NULL OR s.cohort_code IS DISTINCT FROM $3::text)`;

export async function readUsageAggregate(db: Queryable, q: UsageQuery): Promise<UsageAggregate> {
  const args = [q.from.toISOString(), q.to.toISOString(), q.excludeCohort, q.track ?? null];
  const from = `l.created_at >= $1::timestamptz AND l.created_at < $2::timestamptz`;
  const base = `FROM action_logs l LEFT JOIN sessions s ON s.id = l.session_id WHERE ${from} AND ${COHORT_FILTER}
    AND ($4::text IS NULL OR l.session_id IN (SELECT t.session_id FROM research_session_tracks t WHERE t.research_track = $4::text))`;

  const total = (await db.query(`SELECT count(DISTINCT l.session_id)::int AS sessions, count(*)::int AS events ${base}`, args))
    .rows[0] as { sessions: number; events: number };

  const byEvent = (await db.query(
    `SELECT l.event_name AS event, count(*)::int AS events, count(DISTINCT l.session_id)::int AS sessions ${base}
     GROUP BY l.event_name ORDER BY events DESC LIMIT 60`,
    args,
  )).rows as { event: string; events: number; sessions: number }[];

  const slots = (await db.query(
    `SELECT to_char(date_bin('5 minutes', l.created_at, TIMESTAMPTZ '2000-01-01') AT TIME ZONE 'Asia/Bangkok', 'HH24:MI') AS slot,
            count(DISTINCT l.session_id)::int AS active_sessions, count(*)::int AS events ${base}
     GROUP BY 1 ORDER BY 1`,
    args,
  )).rows as { slot: string; active_sessions: number; events: number }[];

  const funnelCounts = new Map(byEvent.map((row) => [row.event, row.sessions]));
  // byEvent is limited to the 60 busiest events; read the funnel steps directly so none is cut off
  const funnelRows = (await db.query(
    `SELECT l.event_name AS event, count(DISTINCT l.session_id)::int AS sessions ${base}
       AND l.event_name = ANY($5::text[]) GROUP BY l.event_name`,
    [...args, [...FUNNEL_EVENTS]],
  )).rows as { event: string; sessions: number }[];
  for (const row of funnelRows) funnelCounts.set(row.event, row.sessions);

  return {
    from: q.from.toISOString(),
    to: q.to.toISOString(),
    sessions: total.sessions,
    events: total.events,
    funnel: Object.fromEntries(FUNNEL_EVENTS.map((name) => [name, funnelCounts.get(name) ?? 0])),
    peakActiveSessions5min: Math.max(0, ...slots.map((s) => s.active_sessions)),
    every5min: slots.map((s) => ({ slot: s.slot, activeSessions: s.active_sessions, events: s.events })),
    topEvents: byEvent.slice(0, 40),
  };
}

// ---------------------------------------------------------------------------------------------
// Pre / post self-assessment
// ---------------------------------------------------------------------------------------------

export interface AnswerRow {
  session_id: string;
  phase: "pre" | "post";
  item_set: string;
  item_id: string;
  value: number;
}

export interface Registration {
  age_range?: string | null;
  province?: string | null;
  district?: string | null;
}

export interface ItemText {
  item_id: string;
  text: string;
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v: number[]) => (v.length < 2 ? 0 : Math.sqrt(v.reduce((s, x) => s + (x - mean(v)) ** 2, 0) / (v.length - 1)));
const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

export interface ItemSummary {
  itemId: string;
  text: string | null;
  postOnly: boolean;
  pre: { n: number; mean: number; sd: number; share4to5: number } | null;
  post: { n: number; mean: number; sd: number; share4to5: number } | null;
  /** mean(post − pre) over people who did both; null for post-only items or fewer than minGroup pairs */
  pairedDelta: number | null;
}

export interface GroupSummary {
  group: string;
  preN: number;
  postN: number;
  pairN: number;
  preMean: number | null;
  postMean: number | null;
  pairedDelta: number | null;
}

export interface SelfAssessmentAggregate {
  minGroup: number;
  pre: { sessions: number; meanPerItem: number; sd: number; allFive: number; straightLine: number };
  post: { sessions: number; meanPerItem: number; sd: number; allFive: number; straightLine: number };
  both: number;
  preOnly: number;
  postOnly: number;
  commonItems: string[];
  paired: { n: number; preMean: number; postMean: number; delta: number; up: number; same: number; down: number } | null;
  items: ItemSummary[];
  byAge: GroupSummary[];
  byProvince: GroupSummary[];
  byDistrict: GroupSummary[];
}

function summarizePhase(people: Map<string, Map<string, number>>, keys: string[]) {
  const totals = [...people.values()].map((a) => mean(keys.map((k) => a.get(k) ?? NaN)));
  const valid = totals.filter(Number.isFinite);
  const answers = [...people.values()];
  const all = (fn: (a: Map<string, number>) => boolean) => answers.filter(fn).length;
  return {
    sessions: people.size,
    meanPerItem: valid.length ? round(mean(valid)) : 0,
    sd: round(sd(valid)),
    // ไม่มีข้อร่วมให้เทียบ (เช่น ยังไม่มี post เลย) — keys.every บน array ว่างได้ true ทำให้ทุกคนถูกนับ
    allFive: keys.length ? all((a) => keys.every((k) => a.get(k) === 5)) : 0,
    straightLine: keys.length ? all((a) => new Set(keys.map((k) => a.get(k))).size === 1) : 0,
  };
}

export function summarizeSelfAssessment(
  rows: AnswerRow[],
  registration: Map<string, Registration>,
  itemText: ItemText[],
  minGroup: number = DEFAULT_MIN_GROUP,
): SelfAssessmentAggregate {
  const phases = { pre: new Map<string, Map<string, number>>(), post: new Map<string, Map<string, number>>() };
  const idsByPhase = { pre: new Set<string>(), post: new Set<string>() };
  for (const r of rows) {
    const people = phases[r.phase];
    if (!people.has(r.session_id)) people.set(r.session_id, new Map());
    people.get(r.session_id)!.set(r.item_id, Number(r.value));
    idsByPhase[r.phase].add(r.item_id);
  }
  const commonItems = [...idsByPhase.pre].filter((id) => idsByPhase.post.has(id)).sort();
  const allItems = [...new Set([...idsByPhase.pre, ...idsByPhase.post])].sort();
  const text = new Map(itemText.map((i) => [i.item_id, i.text]));
  const avg = (a: Map<string, number>, keys: string[]) => mean(keys.map((k) => a.get(k) ?? NaN));
  const complete = (a: Map<string, number> | undefined, keys: string[]) => !!a && keys.every((k) => a.has(k));

  const preIds = [...phases.pre.keys()];
  const postIds = [...phases.post.keys()];
  const both = preIds.filter((s) => phases.post.has(s) && complete(phases.pre.get(s), commonItems) && complete(phases.post.get(s), commonItems));

  const preComplete = new Map([...phases.pre].filter(([, a]) => complete(a, commonItems)));
  const postComplete = new Map([...phases.post].filter(([, a]) => complete(a, commonItems)));

  const diffs = both.map((s) => avg(phases.post.get(s)!, commonItems) - avg(phases.pre.get(s)!, commonItems));
  const paired =
    both.length >= minGroup
      ? {
          n: both.length,
          preMean: round(mean(both.map((s) => avg(phases.pre.get(s)!, commonItems)))),
          postMean: round(mean(both.map((s) => avg(phases.post.get(s)!, commonItems)))),
          delta: round(mean(diffs)),
          up: diffs.filter((d) => d > 1e-9).length,
          same: diffs.filter((d) => Math.abs(d) <= 1e-9).length,
          down: diffs.filter((d) => d < -1e-9).length,
        }
      : null;

  const phaseItem = (people: Map<string, Map<string, number>>, id: string) => {
    const v = [...people.values()].map((a) => a.get(id)).filter((x): x is number => typeof x === "number");
    return v.length < minGroup ? null : { n: v.length, mean: round(mean(v)), sd: round(sd(v)), share4to5: round(v.filter((x) => x >= 4).length / v.length) };
  };
  const items: ItemSummary[] = allItems.map((id) => {
    const d = both.map((s) => phases.post.get(s)!.get(id)! - phases.pre.get(s)!.get(id)!).filter(Number.isFinite);
    return {
      itemId: id,
      text: text.get(id) ?? null,
      postOnly: !idsByPhase.pre.has(id),
      pre: phaseItem(phases.pre, id),
      post: phaseItem(phases.post, id),
      pairedDelta: d.length >= minGroup ? round(mean(d)) : null,
    };
  });

  const groupBy = (keyOf: (r: Registration | undefined) => string | null): GroupSummary[] => {
    const groups = new Map<string, { pre: number[]; post: number[]; pair: number[] }>();
    const slot = (k: string) => groups.get(k) ?? (groups.set(k, { pre: [], post: [], pair: [] }), groups.get(k)!);
    for (const [s, a] of preComplete) slot(keyOf(registration.get(s)) ?? "unknown").pre.push(avg(a, commonItems));
    for (const [s, a] of postComplete) slot(keyOf(registration.get(s)) ?? "unknown").post.push(avg(a, commonItems));
    for (const s of both) slot(keyOf(registration.get(s)) ?? "unknown").pair.push(avg(phases.post.get(s)!, commonItems) - avg(phases.pre.get(s)!, commonItems));
    return [...groups]
      .map(([group, g]) => ({
        group,
        preN: g.pre.length,
        postN: g.post.length,
        pairN: g.pair.length,
        preMean: g.pre.length >= minGroup ? round(mean(g.pre)) : null,
        postMean: g.post.length >= minGroup ? round(mean(g.post)) : null,
        pairedDelta: g.pair.length >= minGroup ? round(mean(g.pair)) : null,
      }))
      .sort((x, y) => y.preN + y.postN - (x.preN + x.postN));
  };

  return {
    minGroup,
    pre: summarizePhase(preComplete, commonItems),
    post: summarizePhase(postComplete, commonItems),
    both: both.length,
    preOnly: preIds.filter((s) => !phases.post.has(s)).length,
    postOnly: postIds.filter((s) => !phases.pre.has(s)).length,
    commonItems,
    paired,
    items,
    byAge: groupBy((r) => r?.age_range || null),
    byProvince: groupBy((r) => r?.province || null),
    byDistrict: groupBy((r) => (r?.province && r?.district ? `${r.province} · ${r.district}` : null)),
  };
}

/** "sa-v3-post" → "sa-v3": a pre set and its post set belong together. */
const setFamily = (itemSet: string) => itemSet.replace(/-post$/, "");

/** One aggregate per question set; the newest set found is the main result, older ones are under `otherSets`. */
export interface SelfAssessmentBySet extends SelfAssessmentAggregate {
  itemSet: string | null;
  otherSets: (SelfAssessmentAggregate & { itemSet: string })[];
}

/**
 * Summarizes each set on its own. Sets differ in wording or answer scale (sa-v3 has 3 choices, sa-v2 had 5) and share
 * no item ids, so mixing them would average two scales and leave nobody with all the common items.
 */
export function summarizeSelfAssessmentBySet(
  rows: AnswerRow[],
  registration: Map<string, Registration>,
  itemText: ItemText[],
  minGroup?: number,
): SelfAssessmentBySet {
  const families = [...new Set(rows.map((r) => setFamily(r.item_set)))].sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  const [main, ...others] = families.map((itemSet) => ({
    itemSet,
    ...summarizeSelfAssessment(rows.filter((r) => setFamily(r.item_set) === itemSet), registration, itemText, minGroup),
  }));
  return { ...(main ?? { itemSet: null, ...summarizeSelfAssessment([], registration, itemText, minGroup) }), otherSets: others };
}

export async function readSelfAssessmentAggregate(
  db: Queryable,
  opts: { from: Date; excludeCohort: string | null; track?: ResearchTrack | null; minGroup?: number },
): Promise<SelfAssessmentBySet> {
  const rows = (await db.query(
    `WITH picked AS (
       SELECT DISTINCT ON (sub.session_id, sub.phase) sub.submission_uuid, sub.session_id, sub.phase, sub.item_set
       FROM self_assessment_all_submissions sub
       JOIN sessions s ON s.id = sub.session_id
       WHERE NOT sub.is_dev_skip AND sub.submitted_at >= $1::timestamptz
         AND ($2::text IS NULL OR s.cohort_code IS DISTINCT FROM $2::text)
         AND ($3::text IS NULL OR sub.research_track = $3::text)
       ORDER BY sub.session_id, sub.phase, sub.submitted_at, sub.received_at
     )
     SELECT p.session_id::text AS session_id, p.phase, p.item_set, a.item_id, a.value::int AS value
     FROM picked p JOIN self_assessment_all_answers a ON a.submission_uuid = p.submission_uuid`,
    [opts.from.toISOString(), opts.excludeCohort, opts.track ?? null],
  )).rows as AnswerRow[];

  const ids = [...new Set(rows.map((r) => r.session_id))];
  const registration = ids.length ? await readRegistration(db, ids) : new Map();
  const itemText = (await readSelfAssessmentItems(db)).map((i) => ({ item_id: i.item_id, text: i.text }));
  return summarizeSelfAssessmentBySet(rows, registration as Map<string, Registration>, itemText, opts.minGroup);
}
