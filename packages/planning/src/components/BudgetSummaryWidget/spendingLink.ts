import { resolvePath } from "react-router";
import type { BudgetMonth } from "../../api/budget";
import { transactionsHref } from "../../utils/transactionFilters";

/** The month's expenses of these categories in Transactions; absolute, because Start is under no app's route. */
export const spendingLink = (month: BudgetMonth, categoryIds: string[]) =>
  resolvePath(transactionsHref(month, { direction: "expense", categoryIds }), "/planning/budget/summary");
