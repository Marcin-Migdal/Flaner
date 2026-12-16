import { cn } from "@flaner/shared/utils";
import { buttonVariants, EmptyState, Skeleton } from "@flaner/ui-components";
import { ArrowRight, ChartColumn, WifiOff } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import type { BudgetMonth } from "../../../../api/budget";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetProfileQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsMonthsQuery,
} from "../../../../hooks/api/query";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { buildRangeLedgers, largestOneOffExpenses, topPayees } from "../../../../utils/budgetAnalysis";
import { todayDay } from "../../../../utils/repeatRules";
import { transactionsHref } from "../../../../utils/transactionFilters";
import { SummaryCategoryCard } from "../SummaryCategoryCard";
import { SummaryLargestCard } from "../SummaryLargestCard";
import { SummaryPayeesCard } from "../SummaryPayeesCard";
import { summaryAnalysisTabStyles as styles } from "./SummaryAnalysisTab.styles";

export type SummaryAnalysisTabProps = {
  /** The range's months, oldest first, ending on the current month. */
  months: BudgetMonth[];
  /** The range's last month, where the empty state's Transactions link opens. */
  currentMonth: BudgetMonth;
  /** The range as a label, e.g. "Jun – Nov 2026". */
  rangeLabel: string;
};

/** Summary's Analysis tab: a range of months ending on the current month, loaded with the same queries as Overview. */
export const SummaryAnalysisTab = ({ months, currentMonth, rangeLabel }: SummaryAnalysisTabProps) => {
  const { t } = usePlanningTranslations();
  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  const categories = useGetBudgetCategoriesQuery();
  const recurring = useGetBudgetRecurringQuery();
  const transactions = useGetBudgetTransactionsMonthsQuery(months);

  const range = useMemo(
    () =>
      accounts.data && transactions.data
        ? buildRangeLedgers({ months, transactions: transactions.data, accounts: accounts.data })
        : [],
    [months, transactions.data, accounts.data],
  );

  // No partial analysis: one month of the range missing offline hides the whole range
  const isPaused =
    transactions.isPaused ||
    [profile, accounts, categories, recurring].some((query) => query.isPending && query.fetchStatus === "paused");
  if (isPaused) {
    return (
      <EmptyState
        variant="card"
        icon={<WifiOff aria-hidden="true" />}
        title={t("budget.summary.analysis.offline.title")}
        description={t("budget.summary.analysis.offline.description", { range: rangeLabel })}
      />
    );
  }
  if (profile.isPending || accounts.isPending || categories.isPending || recurring.isPending || transactions.isPending) {
    return (
      <div className={styles.root}>
        <Skeleton className={styles.categorySkeleton} />
        <div className={styles.bottom}>
          <Skeleton className={styles.listSkeleton} />
          <Skeleton className={styles.listSkeleton} />
        </div>
      </div>
    );
  }
  if (
    profile.isError ||
    accounts.isError ||
    categories.isError ||
    recurring.isError ||
    transactions.isError ||
    !profile.data ||
    !categories.data ||
    !recurring.data
  ) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }
  if (!range.some(({ ledger }) => ledger.entries.length > 0)) {
    return (
      <EmptyState
        variant="card"
        icon={<ChartColumn aria-hidden="true" />}
        title={t("budget.summary.analysis.empty.title")}
        description={t("budget.summary.analysis.empty.description")}
        action={
          <Link to={transactionsHref(currentMonth)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            {t("budget.summary.analysis.empty.open")}
            <ArrowRight aria-hidden="true" />
          </Link>
        }
      />
    );
  }

  return (
    <div className={styles.root}>
      <SummaryCategoryCard
        range={range}
        categories={categories.data}
        rangeLabel={rangeLabel}
        today={todayDay()}
        mainCurrency={profile.data.mainCurrency}
      />
      <div className={styles.bottom}>
        <SummaryLargestCard
          expenses={largestOneOffExpenses(range, recurring.data)}
          categories={categories.data}
          rangeLabel={rangeLabel}
          mainCurrency={profile.data.mainCurrency}
        />
        <SummaryPayeesCard
          payees={topPayees(range, recurring.data)}
          rangeLabel={rangeLabel}
          mainCurrency={profile.data.mainCurrency}
        />
      </div>
    </div>
  );
};
