/**
 * Staff and developer pages where games can be tried (/admin, /dev). Nothing done there may reach the
 * database the research team reads, so the learner write path (apiClient, loggingService) sends nothing.
 * The staff tools themselves call /api/admin/* with their own fetch and are not affected.
 */
export function isTrialPage(pathname: string | undefined = typeof window === "undefined" ? undefined : window.location.pathname): boolean {
  return /^\/(admin|dev)(\/|$)/.test(pathname ?? "");
}
