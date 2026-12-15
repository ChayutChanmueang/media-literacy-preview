import { insertIgnoreDuplicates } from "@/lib/dataApi";
import type { AppMode } from "@/services/progressService";

/**
 * Write-behind buffer for `action_logs`, so a burst of learners does not mean one session check and
 * one insert per event. POST /api/action-logs queues the row and answers at once; rows are written
 * in batches. Only action logs go through here: consent and self-assessment answers are research
 * data and are still written before the request returns.
 *
 * Rows still queued when the process stops are lost (normally under a second's worth).
 * Needs a long-running server: off on Vercel, or with ACTION_LOG_BUFFER=off.
 */

export interface ActionLogRow {
  id: string;
  session_id: string | null;
  event_name: string;
  page_url: string | null;
  payload: unknown;
  created_at: string;
}

interface Entry {
  row: ActionLogRow;
  appMode: AppMode;
  cohortCode: string | null;
}

const FLUSH_MS = 1000;
const BATCH_SIZE = 500;
const MAX_QUEUED = 20_000;
const MAX_KNOWN_SESSIONS = 50_000;

const queue: Entry[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing: Promise<void> | null = null;
const knownSessions = new Set<string>();

export function isActionLogBufferEnabled(): boolean {
  return !process.env.VERCEL && process.env.ACTION_LOG_BUFFER?.trim().toLowerCase() !== "off";
}

// 22xxx = bad value, 23xxx = broken constraint: retrying the same row cannot succeed.
const isBadRow = (error: unknown) => /^2[23]/.test(String((error as { code?: unknown })?.code ?? ""));

async function write(entries: Entry[]): Promise<void> {
  const sessions = new Map<string, Entry>();
  for (const entry of entries) {
    const id = entry.row.session_id;
    if (id && !knownSessions.has(id) && !sessions.has(id)) sessions.set(id, entry);
  }
  if (sessions.size > 0) {
    // Never overwrites: consent data saved by POST /api/sessions stays as it is.
    await insertIgnoreDuplicates(
      "sessions",
      [...sessions].map(([id, entry]) => ({
        id,
        age_range: "unknown",
        role: "elder",
        location_consent: false,
        app_mode: entry.appMode,
        cohort_code: entry.cohortCode,
      })),
    );
    if (knownSessions.size + sessions.size > MAX_KNOWN_SESSIONS) knownSessions.clear();
    for (const id of sessions.keys()) knownSessions.add(id);
  }
  await insertIgnoreDuplicates("action_logs", entries.map((entry) => ({ ...entry.row })));
}

/** One bad row fails a whole insert, so write the batch row by row and drop only what the database refuses. */
async function writeOneByOne(entries: Entry[]): Promise<void> {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    try {
      // The session may have been deleted since it was remembered (admin reset).
      if (entry.row.session_id) knownSessions.delete(entry.row.session_id);
      await write([entry]);
    } catch (error) {
      if (!isBadRow(error)) {
        queue.unshift(...entries.slice(i));
        throw error;
      }
      console.error(`[ActionLogBuffer] Dropped a row the database refused (${entry.row.event_name}):`, error);
    }
  }
}

async function drain(): Promise<void> {
  while (queue.length > 0) {
    const batch = queue.splice(0, BATCH_SIZE);
    try {
      await write(batch);
    } catch (error) {
      if (!isBadRow(error)) {
        queue.unshift(...batch);
        throw error;
      }
      await writeOneByOne(batch);
    }
  }
}

/** Writes everything queued. A failed write stays queued and is retried on the next tick. */
export function flushActionLogs(): Promise<void> {
  flushing ??= drain()
    .catch((error) => console.error(`[ActionLogBuffer] Write failed, ${queue.length} rows waiting:`, error))
    .finally(() => {
      flushing = null;
      schedule();
    });
  return flushing;
}

function schedule(): void {
  if (timer || queue.length === 0) return;
  timer = setTimeout(() => {
    timer = null;
    void flushActionLogs();
  }, FLUSH_MS);
}

/** false = the buffer is full (database down for a long time); the device should keep the log and retry. */
export function enqueueActionLog(row: ActionLogRow, appMode: AppMode, cohortCode: string | null): boolean {
  if (queue.length >= MAX_QUEUED) return false;
  queue.push({ row, appMode, cohortCode });
  schedule();
  return true;
}

/** Direct write, used where the buffer is off. */
export async function writeActionLog(row: ActionLogRow, appMode: AppMode, cohortCode: string | null): Promise<void> {
  if (row.session_id) knownSessions.delete(row.session_id);
  await write([{ row, appMode, cohortCode }]);
}
