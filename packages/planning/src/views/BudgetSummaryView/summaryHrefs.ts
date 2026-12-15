import type { BudgetMonth } from "../../api/budget";

export const plannerHref = (month: BudgetMonth) => `../planner?month=${month}`;
