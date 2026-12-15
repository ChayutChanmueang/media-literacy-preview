import { ISSUE_REASONS, type IssueReason } from "@/lib/clientSupport";

/**
 * In-memory tally of "this device cannot run the app" reports sent by the inline notice script
 * (docs/software/15-client-support-notice.md). Counts reset when the process restarts; the detail
 * lines also go to the server log. Nothing here identifies a person: reason, OS/browser family, screen size.
 */

const MAX_KEYS = 200;
const counts = new Map<string, { count: number; reason: IssueReason; os: string; browser: string; detail: string }>();
let total = 0;
const processStart = new Date().toISOString();

const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[^\p{L}\p{N} .,:+_\-]/gu, "").slice(0, max) : "";

export interface ClientIssueInput {
  reason?: unknown;
  os?: unknown;
  browser?: unknown;
  detail?: unknown;
  w?: unknown;
  h?: unknown;
}

/** Returns false when the report is not valid. */
export function recordClientIssue(input: ClientIssueInput): boolean {
  if (typeof input.reason !== "string" || !(ISSUE_REASONS as readonly string[]).includes(input.reason)) return false;
  const reason = input.reason as IssueReason;
  const os = clean(input.os, 20);
  const browser = clean(input.browser, 20);
  const detail = clean(input.detail, 80);
  const key = `${reason}|${os}|${browser}|${detail}`;
  total += 1;
  const entry = counts.get(key);
  if (entry) entry.count += 1;
  else if (counts.size < MAX_KEYS) counts.set(key, { count: 1, reason, os, browser, detail });
  console.warn(`[ClientIssue] ${reason} os=${os || "?"} browser=${browser || "?"} detail=${detail || "-"} screen=${Number(input.w) || "?"}x${Number(input.h) || "?"}`);
  return true;
}

export function readClientIssues() {
  const byReason: Record<string, number> = {};
  for (const e of counts.values()) byReason[e.reason] = (byReason[e.reason] ?? 0) + e.count;
  return {
    since: processStart,
    total,
    byReason,
    groups: [...counts.values()].sort((a, b) => b.count - a.count),
  };
}

/** Test hook. */
export function resetClientIssues(): void {
  counts.clear();
  total = 0;
}
