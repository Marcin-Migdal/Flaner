import type {
  BudgetAccount,
  BudgetCategoryTree,
  BudgetCategoryType,
  BudgetMonth,
  BudgetRecurring,
  BudgetTransaction,
} from "../../api/budget";
import { buildSpendingBreakdown } from "../budgetSummary";
import { buildMonthLedger, resolveTransactionCategory, type MonthLedger } from "../monthLedger";
import { countedAmountMain } from "../splitOffs";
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

/** Largest one-off expenses and Top payees list this many. */
export const ANALYSIS_TOP_COUNT = 5;

/**
 * The range's counted expenses (whole transactions, newest first) that are not matched to any recurring
 * transaction's occurrence: rent, loan instalments and subscriptions would always top both lists.
 */
const oneOffExpenses = (range: RangeMonth[], recurring: BudgetRecurring[]) => {
  const matched = new Set(
    recurring.flatMap((item) => Object.values(item.occurrences).map((match) => match.transactionId)),
  );
  return range
    .flatMap(({ ledger }) => ledger.days.flatMap((day) => day.transactions))
    .filter((transaction) => transaction.type === "expense" && !matched.has(transaction.id))
    .map((transaction) => ({ transaction, amount: countedAmountMain(transaction) }))
    // A fully refunded purchase spent nothing
    .filter(({ amount }) => amount > 0)
    .sort((a, b) => b.transaction.date.localeCompare(a.transaction.date));
};

export type OneOffExpense = {
  transaction: BudgetTransaction;
  /** `amountMain` without excluded split-offs (a linked refund lowers it). */
  amount: number;
};

/** The largest one-off expenses of the range; ties keep the newer date first. */
export const largestOneOffExpenses = (range: RangeMonth[], recurring: BudgetRecurring[]): OneOffExpense[] =>
  oneOffExpenses(range, recurring)
    // `sort` is stable: equal amounts stay newest first
    .sort((a, b) => b.amount - a.amount)
    .slice(0, ANALYSIS_TOP_COUNT);

export type TopPayee = {
  /** The counterparty's account number, else the normalised payee. */
  id: string;
  /** The group's most recent payee text. */
  name: string;
  total: number;
  count: number;
};

/**
 * One-off expenses by counterparty: its account number when the statement gives one, else the payee lowercased,
 * trimmed and with runs of whitespace collapsed. Largest total first.
 */
export const topPayees = (range: RangeMonth[], recurring: BudgetRecurring[]): TopPayee[] => {
  const payees = new Map<string, TopPayee>();
  for (const { transaction, amount } of oneOffExpenses(range, recurring)) {
    // Prefixed: an account number never merges with a payee spelled like one
    const id = transaction.counterpartyAccount
      ? `account:${transaction.counterpartyAccount}`
      : `payee:${transaction.payee.trim().toLowerCase().replace(/\s+/g, " ")}`;
    // Newest first, so the first one seen names the group
    const payee = payees.get(id) ?? { id, name: transaction.payee.trim(), total: 0, count: 0 };
    payee.total += amount;
    payee.count += 1;
    payees.set(id, payee);
  }
  return [...payees.values()].sort((a, b) => b.total - a.total).slice(0, ANALYSIS_TOP_COUNT);
};
