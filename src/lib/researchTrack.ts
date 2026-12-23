/**
 * The research links. All run in app mode "research"; the link code, kept as the cohort code, tells them apart.
 *
 * - "research" (`/?code=<RESEARCH_ACCESS_CODE>`): the app as released in 0.32.5.
 * - "elderly_research_v1" (`/?code=elderly_research_v1`): everything changed since 2026-12-15 (US-CF-61).
 * - "research_v2" (`/?code=research_v2`): "research" with the elderly pre/post test screen (one question per page)
 *   on research's questions and 5-point scale, plus the text-size panel (US-CF-69).
 *
 * On the client use progressService.getResearchTrack(); on the server getSessionModeFromCookies() in appMode.ts.
 */
export const ELDERLY_RESEARCH = "elderly_research_v1";
export const RESEARCH_V2 = "research_v2";

export const RESEARCH_TRACKS = ["research", ELDERLY_RESEARCH, RESEARCH_V2] as const;
export type ResearchTrack = (typeof RESEARCH_TRACKS)[number];

/** Codes that open their own track; any other cohort code in research mode is the original "research" track. */
const CODED_TRACKS: readonly ResearchTrack[] = [ELDERLY_RESEARCH, RESEARCH_V2];

export const isResearchTrack = (value: unknown): value is ResearchTrack =>
  RESEARCH_TRACKS.some((track) => track === value);

/** For `?track=` parameters and filters: null = no filter, undefined = not a track. */
export function parseTrackFilter(value: string | null | undefined): ResearchTrack | null | undefined {
  const track = value?.trim().toLowerCase();
  if (!track || track === "all") return null;
  return RESEARCH_TRACKS.find((known) => known === track);
}

/** Null in normal mode. Research mode without a track's own code (no code, or any cohort name) is the original track. */
export function researchTrackOf(appMode: "normal" | "research", cohortCode: string | null | undefined): ResearchTrack | null {
  if (appMode !== "research") return null;
  const code = cohortCode?.trim().toLowerCase();
  return CODED_TRACKS.find((track) => track === code) ?? "research";
}

/** Tracks with the ☰ text-size panel and the text-fit script (src/lib/textFit.ts, US-CF-53/64). */
export const hasTextSizeControl = (track: ResearchTrack | null | undefined) =>
  track === ELDERLY_RESEARCH || track === RESEARCH_V2;

/** Tracks whose pre/post test shows one question per page (OneByOneQuestions, US-CF-54). */
export const asksOneQuestionPerPage = (track: ResearchTrack | null | undefined) =>
  track === ELDERLY_RESEARCH || track === RESEARCH_V2;
