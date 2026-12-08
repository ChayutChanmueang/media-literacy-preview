import { callRpc } from "@/lib/dataApi";

export interface ActionLogAnalyticsFilters {
  from?: string; // ISO date string, inclusive lower bound on created_at
  to?: string; // ISO date string, inclusive upper bound on created_at
  eventName?: string;
  sessionId?: string;
}

export interface ActionLogAnalytics {
  totalEvents: number;
  byEventName: { event_name: string; count: number }[];
  byPageUrl: { page_url: string | null; count: number }[];
  byDay: { day: string; count: number }[];
}

export async function getActionLogAnalytics(
  filters: ActionLogAnalyticsFilters = {}
): Promise<ActionLogAnalytics> {
  const { from, to, eventName, sessionId } = filters;

  return callRpc<ActionLogAnalytics>("get_action_log_analytics", {
    from: from ?? null,
    to: to ?? null,
    eventName: eventName ?? null,
    sessionId: sessionId ?? null,
  });
}
