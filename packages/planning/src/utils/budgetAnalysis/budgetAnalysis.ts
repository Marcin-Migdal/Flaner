import type {
  BudgetAccount,
  BudgetCategoryTree,
  BudgetCategoryType,
  BudgetMonth,
  BudgetTransaction,
} from "../../api/budget";
import { buildSpendingBreakdown } from "../budgetSummary";
import { buildMonthLedger, resolveTransactionCategory, type MonthLedger } from "../monthLedger";
import { UNCATEGORIZED_FILTER } from "../transactionFilters";

/**
 * Summary's Analysis tab (spec #228): a range of months ending on the current month. Pure, built on the month ledger,
 * so its numbers match Overview, Transactions and the Planner (excluded transactions, hidden accounts, split-offs).
 */

/** A category or subcategory of one type's tree, or that type's Uncategorized (`UNCATEGORIZED_FILTER`). */
export type AnalysisCategory = { type: BudgetCategoryType; id: string };

export type RangeMonth = { month: BudgetMonth; ledger: MonthLedger };

/** The month ledger of each month of the range, oldest first. */
export const buildRangeLedgers = ({
  months,
  transactions,
  accounts,
}: {
  months: BudgetMonth[];
  transactions: BudgetTransaction[];
  accounts: BudgetAccount[];
}): RangeMonth[] => months.map((month) => ({ month, ledger: buildMonthLedger({ month, transactions, accounts }) }));

const isInCategory = (tree: BudgetCategoryTree, entry: BudgetTransaction, { type, id }: AnalysisCategory) => {
  if (entry.type !== type) return false;
  const resolved = resolveTransactionCategory(tree, entry);
  if (id === UNCATEGORIZED_FILTER) return !resolved;
  return resolved?.category.id === id || resolved?.subcategory?.id === id;
};

export type CategoryPoint = { month: BudgetMonth; amount: number };

/** The category's amount per month of the range; a category includes its subcategories, split-offs their own. */
export const categorySeries = (
  range: RangeMonth[],
  tree: BudgetCategoryTree,
  category: AnalysisCategory,
): CategoryPoint[] =>
  range.map(({ month, ledger }) => ({
    month,
    amount: ledger.entries
      .filter((entry) => isInCategory(tree, entry, category))
      .reduce((sum, entry) => sum + entry.amountMain, 0),
  }));

export type CategoryStats = {
  /** The current (last) month so far. */
  current: number;
  previous: number;
  /** `current - previous`. */
  previousChange: number;
  /** `null` without a counted month before the current one. */
  average: number | null;
  averageChange: number | null;
  /** The months the average covers. */
  averageMonths: BudgetMonth[];
};

/**
 * The current month against the previous one and against the average of the full months before it. Months without
 * an amount count as 0; the average starts at the first month with any counted transaction (a shorter history).
 */
export const categoryStats = (range: RangeMonth[], series: CategoryPoint[]): CategoryStats => {
  const current = series.at(-1)?.amount ?? 0;
  const previous = series.at(-2)?.amount ?? 0;
  const firstMonth = range.find(({ ledger }) => ledger.entries.length > 0)?.month;
  const earlier = firstMonth === undefined ? [] : series.slice(0, -1).filter(({ month }) => month >= firstMonth);
  const average =
    earlier.length > 0 ? Math.round(earlier.reduce((sum, point) => sum + point.amount, 0) / earlier.length) : null;
  return {
    current,
    previous,
    previousChange: current - previous,
    average,
    averageChange: average === null ? null : current - average,
    averageMonths: earlier.map(({ month }) => month),
  };
};

/** The expense category with the largest total in the range (Uncategorized included); `null` without expenses. */
export const defaultAnalysisCategory = (range: RangeMonth[], tree: BudgetCategoryTree): AnalysisCategory | null => {
  const largest = buildSpendingBreakdown(
    range.flatMap(({ ledger }) => ledger.entries),
    tree,
  ).top[0];
  return largest ? { type: "expense", id: largest.id } : null;
};
