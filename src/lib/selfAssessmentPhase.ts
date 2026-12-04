import ITEMS from "@/data/self-assessment-items.json";
// Frozen copy of the retired sa-v1 / sa-v1-post wording — only to validate submissions sent with those sets.
import ITEMS_V1 from "@/data/self-assessment-items-v1.json";

export const SELF_ASSESSMENT_PHASES = {
  pre: { title: "แบบทดสอบก่อนเรียน" },
  post: { title: "แบบทดสอบหลังเรียน" },
} as const;

export type SelfAssessmentPhase = keyof typeof SELF_ASSESSMENT_PHASES;

type Item = { id: string; text: string; postOnly?: boolean };
const forPhase = (items: Item[], phase: SelfAssessmentPhase): Item[] =>
  phase === "pre" ? items.filter((item) => !item.postOnly) : items;
const idsOf = (items: readonly Item[]) => items.map((item) => item.id);

/** Items shown in a phase: the pre-test skips the `postOnly` items (program feedback, sa2-14…sa2-17). */
export const selfAssessmentItemsFor = (phase: SelfAssessmentPhase) => forPhase(ITEMS, phase);

/**
 * Item set each phase submits. Pre = the 13 shared items (sa-v2); post = those 13 plus the postOnly items
 * (sa-v2-post, 17). Change these whenever src/data/self-assessment-items.json changes (text, items added
 * or removed), and add matching rows to self_assessment_item_sets / self_assessment_items.
 */
export const SELF_ASSESSMENT_ITEM_SET_BY_PHASE: Readonly<Record<SelfAssessmentPhase, string>> = {
  pre: "sa-v2",
  post: "sa-v2-post",
};

/** Item ids of every set the server still accepts — keep old sets so queued offline submissions still save
 *  (posts queued before sa-v1-post existed were sent as sa-v1; anything queued before sa-v2 uses sa-v1*). */
export const SELF_ASSESSMENT_ITEM_SETS: Readonly<Record<string, readonly string[]>> = {
  "sa-v1": idsOf(forPhase(ITEMS_V1, "pre")),
  "sa-v1-post": idsOf(forPhase(ITEMS_V1, "post")),
  "sa-v2": idsOf(selfAssessmentItemsFor("pre")),
  "sa-v2-post": idsOf(selfAssessmentItemsFor("post")),
};

export const isSelfAssessmentPhase = (value: unknown): value is SelfAssessmentPhase =>
  value === "pre" || value === "post";

/**
 * Checks that a submission answers exactly the items of its set: every id once in `itemOrder`,
 * the same ids as keys of `answers`. Returns a reason when it doesn't, null when it does.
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
  return null;
}
