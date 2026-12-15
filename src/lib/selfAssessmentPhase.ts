import ITEMS from "@/data/self-assessment-items.json";
// Frozen copies of the retired sets (sa-v1*, sa-v2*) — only to validate submissions sent with those sets.
import ITEMS_V1 from "@/data/self-assessment-items-v1.json";
import ITEMS_V2 from "@/data/self-assessment-items-v2.json";

export const SELF_ASSESSMENT_PHASES = {
  pre: { title: "แบบทดสอบก่อนเรียน" },
  post: { title: "แบบทดสอบหลังเรียน" },
} as const;

export type SelfAssessmentPhase = keyof typeof SELF_ASSESSMENT_PHASES;

/**
 * Answer choices of the current sets (sa-v3 / sa-v3-post), in on-screen order (US-CF-54). The values are the two ends
 * and the middle of the 5-point scale used until sa-v2; the ids are new (sa3-…) so the two scales never pair.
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

/** Items shown in a phase: the pre-test skips the `postOnly` items (program feedback, sa3-14…sa3-17). */
export const selfAssessmentItemsFor = (phase: SelfAssessmentPhase) => forPhase(ITEMS, phase);

/**
 * Item set each phase submits. Pre = the 13 shared items (sa-v3); post = those 13 plus the postOnly items
 * (sa-v3-post, 17). sa-v3 has sa-v2's wording with 3 choices instead of 5. Change these whenever src/data/self-assessment-items.json changes (text, items added
 * or removed), and add matching rows to self_assessment_item_sets / self_assessment_items.
 */
export const SELF_ASSESSMENT_ITEM_SET_BY_PHASE: Readonly<Record<SelfAssessmentPhase, string>> = {
  pre: "sa-v3",
  post: "sa-v3-post",
};

/** Sets answered with SELF_ASSESSMENT_CHOICES; older sets use every value from 1 to 5. */
const THREE_CHOICE_SETS: ReadonlySet<string> = new Set(["sa-v3", "sa-v3-post"]);

/** Item ids of every set the server still accepts — keep old sets so queued offline submissions still save
 *  (posts queued before sa-v1-post existed were sent as sa-v1; anything queued before sa-v2 uses sa-v1*,
 *  before sa-v3 sa-v2*). */
export const SELF_ASSESSMENT_ITEM_SETS: Readonly<Record<string, readonly string[]>> = {
  "sa-v1": idsOf(forPhase(ITEMS_V1, "pre")),
  "sa-v1-post": idsOf(forPhase(ITEMS_V1, "post")),
  "sa-v2": idsOf(forPhase(ITEMS_V2, "pre")),
  "sa-v2-post": idsOf(forPhase(ITEMS_V2, "post")),
  "sa-v3": idsOf(selfAssessmentItemsFor("pre")),
  "sa-v3-post": idsOf(selfAssessmentItemsFor("post")),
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
  if (THREE_CHOICE_SETS.has(itemSet) && !Object.values(answers).every(isSelfAssessmentChoice)) {
    return "answers have a value that is not a choice of the item set";
  }
  return null;
}
