import type { LimitProgress } from "../../utils/budgetSummary";

/** `share`: of the limit used, over 1 once exceeded */
export type LimitShare = LimitProgress & { share: number };

/** The most used limit first; equally used ones in the Planner's order. */
export const sortByShare = (limits: LimitProgress[]): LimitShare[] =>
  limits.map((limit) => ({ ...limit, share: limit.spent / limit.limit })).sort((a, b) => b.share - a.share);
