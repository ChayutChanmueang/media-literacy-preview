/**
 * The two research links (US-CF-60). Both run in app mode "research"; the link code, kept as the cohort code, tells them apart.
 *
 * - "research" (`/?code=<RESEARCH_ACCESS_CODE>`): the app as released in 0.32.5.
 * - "elderly_research_v1" (`/?code=elderly_research_v1`): everything changed since 2026-12-15 (US-CF-61).
 *
 * On the client use progressService.getResearchTrack(); on the server getSessionModeFromCookies() in appMode.ts.
 */
export const ELDERLY_RESEARCH = "elderly_research_v1";

export const RESEARCH_TRACKS = ["research", ELDERLY_RESEARCH] as const;
export type ResearchTrack = (typeof RESEARCH_TRACKS)[number];

/** For `?track=` parameters and filters: null = no filter, undefined = not a track. */
export function parseTrackFilter(value: string | null | undefined): ResearchTrack | null | undefined {
  const track = value?.trim().toLowerCase();
  if (!track || track === "all") return null;
  return RESEARCH_TRACKS.find((known) => known === track);
}

/** Null in normal mode. Research mode without the elderly code (no code, or any cohort name) is the original track. */
export function researchTrackOf(appMode: "normal" | "research", cohortCode: string | null | undefined): ResearchTrack | null {
  if (appMode !== "research") return null;
  return cohortCode?.trim().toLowerCase() === ELDERLY_RESEARCH ? ELDERLY_RESEARCH : "research";
}
