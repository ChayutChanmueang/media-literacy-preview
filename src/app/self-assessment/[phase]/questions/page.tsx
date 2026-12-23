import { cookies } from "next/headers";
import { getSessionModeFromCookies } from "@/lib/appMode";
import { asksOneQuestionPerPage } from "@/lib/researchTrack";
import OneByOneQuestions from "./OneByOneQuestions";
import ScaleQuestions from "./ScaleQuestions";

/** Each research link has its own questions and page (US-CF-61, US-CF-69). Chosen on the server so the first paint is already the right one. */
export default async function SelfAssessmentQuestionsPage() {
  const { researchTrack } = getSessionModeFromCookies(await cookies());
  return asksOneQuestionPerPage(researchTrack) ? <OneByOneQuestions track={researchTrack} /> : <ScaleQuestions />;
}
