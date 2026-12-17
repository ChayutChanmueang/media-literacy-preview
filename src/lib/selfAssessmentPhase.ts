import ITEMS from "@/data/self-assessment-items.json";
import ITEMS_V2 from "@/data/self-assessment-items-v2.json";
// Frozen copies of the retired sets (sa-v1*, sa-v3*) — only to validate submissions sent with those sets.
import ITEMS_V1 from "@/data/self-assessment-items-v1.json";
import ITEMS_V3 from "@/data/self-assessment-items-v3.json";
import { ELDERLY_RESEARCH, type ResearchTrack } from "@/lib/researchTrack";

export const SELF_ASSESSMENT_PHASES = {
  pre: { title: "แบบทดสอบก่อนเรียน" },
  post: { title: "แบบทดสอบหลังเรียน" },
} as const;

export type SelfAssessmentPhase = keyof typeof SELF_ASSESSMENT_PHASES;

/**
 * Answer choices of elderly_research_v1 (sa-v4*, and sa-v3* before it), in on-screen order (US-CF-54). The values are the two ends
 * and the middle of the 5-point scale of sa-v2 (?code=research); the ids changed with them (sa3-…) so the two scales never pair.
 */
export const SELF_ASSESSMENT_CHOICES = [
  { value: 5, label: "ใช่" },
  { value: 1, label: "ไม่ใช่" },
  { value: 3, label: "ไม่แน่ใจ" },
] as const;

export const isSelfAssessmentChoice = (value: unknown) => SELF_ASSESSMENT_CHOICES.some((choice) => choice.value === value);

export type SelfAssessmentConfirmMode = "cooldown" | "button";

/**
 * How a tapped choice is confirmed (US-CF-54):
 * "cooldown" — saved after SELF_ASSESSMENT_CONFIRM_MS unless the user taps another choice;
 * "button" — no timer, the tapped choice shows a confirm button instead. Change this one value to switch.
 */
export const SELF_ASSESSMENT_CONFIRM_MODE = "cooldown" as SelfAssessmentConfirmMode;
export const SELF_ASSESSMENT_CONFIRM_MS = 2000;

type Item = { id: string; text: string; postOnly?: boolean };
const forPhase = (items: Item[], phase: SelfAssessmentPhase): Item[] =>
  phase === "pre" ? items.filter((item) => !item.postOnly) : items;
const idsOf = (items: readonly Item[]) => items.map((item) => item.id);

/**
 * The questions each track shows and the item set each phase submits; post = the pre items plus the `postOnly` ones
 * (program feedback). Normal mode's post-test uses the original set, like ?code=research.
 * - research: sa-v2 (13 items) / sa-v2-post (17), 5-point scale — as in 0.32.5
 * - elderly_research_v1: sa-v4 (9 items) / sa-v4-post (13), 3 choices (US-CF-62)
 *
 * Never edit the text of a set in use: add a new set with new ids, and matching rows in
 * self_assessment_item_sets / self_assessment_items.
 */
const TRACK_QUESTIONS: Readonly<Record<ResearchTrack, { items: Item[]; itemSet: Record<SelfAssessmentPhase, string> }>> = {
  research: { items: ITEMS_V2, itemSet: { pre: "sa-v2", post: "sa-v2-post" } },
  [ELDERLY_RESEARCH]: { items: ITEMS, itemSet: { pre: "sa-v4", post: "sa-v4-post" } },
};

/** Items shown in a phase of a track (null = normal mode). */
export const selfAssessmentItemsFor = (phase: SelfAssessmentPhase, track: ResearchTrack | null) =>
  forPhase(TRACK_QUESTIONS[track ?? "research"].items, phase);

/** Item set submitted in a phase of a track (null = normal mode). */
export const selfAssessmentItemSetFor = (phase: SelfAssessmentPhase, track: ResearchTrack | null) =>
  TRACK_QUESTIONS[track ?? "research"].itemSet[phase];

/** Sets answered with SELF_ASSESSMENT_CHOICES; older sets use every value from 1 to 5. */
const THREE_CHOICE_SETS: ReadonlySet<string> = new Set(["sa-v3", "sa-v3-post", "sa-v4", "sa-v4-post"]);

/** Whether `value` is an answer the set allows: 1, 3 or 5 for the 3-choice sets, otherwise 1–5. */
export const isSelfAssessmentAnswer = (itemSet: string, value: unknown) =>
  THREE_CHOICE_SETS.has(itemSet) ? isSelfAssessmentChoice(value) : Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5;

/** Item ids of every set the server still accepts — keep old sets so queued offline submissions still save
 *  (posts queued before sa-v1-post existed were sent as sa-v1; anything queued before sa-v2 uses sa-v1*). */
export const SELF_ASSESSMENT_ITEM_SETS: Readonly<Record<string, readonly string[]>> = {
  "sa-v1": idsOf(forPhase(ITEMS_V1, "pre")),
  "sa-v1-post": idsOf(forPhase(ITEMS_V1, "post")),
  "sa-v2": idsOf(forPhase(ITEMS_V2, "pre")),
  "sa-v2-post": idsOf(forPhase(ITEMS_V2, "post")),
  "sa-v3": idsOf(forPhase(ITEMS_V3, "pre")),
  "sa-v3-post": idsOf(forPhase(ITEMS_V3, "post")),
  "sa-v4": idsOf(forPhase(ITEMS, "pre")),
  "sa-v4-post": idsOf(forPhase(ITEMS, "post")),
};

export const isSelfAssessmentPhase = (value: unknown): value is SelfAssessmentPhase =>
  value === "pre" || value === "post";

/**
 * Checks that a submission answers exactly the items of its set: every id once in `itemOrder`,
 * the same ids as keys of `answers`, and only 1, 3 or 5 for the 3-choice sets. Returns a reason when it doesn't, null when it does.
 */
export function findItemSetProblem(
  itemSet: string,
  answers: Record<string, number>,
  itemOrder: readonly string[],
): string | null {
  const expected = SELF_ASSESSMENT_ITEM_SETS[itemSet];
  if (!expected) return `unknown item_set "${itemSet}"`;

  const expectedIds = new Set(expected);
  const answerIds = Object.keys(answers);
  if (new Set(itemOrder).size !== itemOrder.length) return "item_order has duplicate ids";
  if (itemOrder.length !== expected.length || itemOrder.some((id) => !expectedIds.has(id))) {
    return "item_order does not match the item set";
  }
  if (answerIds.length !== expected.length || answerIds.some((id) => !expectedIds.has(id))) {
    return "answers do not match the item set";
  }
  if (!Object.values(answers).every((value) => isSelfAssessmentAnswer(itemSet, value))) {
    return "answers have a value that is not a choice of the item set";
  }
  return null;
}
