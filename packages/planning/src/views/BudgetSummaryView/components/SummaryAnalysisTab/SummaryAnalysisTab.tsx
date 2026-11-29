import { buttonVariants, EmptyState, Skeleton } from "@flaner/ui-components";
import { ArrowRight, ChartColumn, WifiOff } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import type { BudgetMonth } from "../../../../api/budget";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsMonthsQuery,
} from "../../../../hooks/api/query";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { buildMonthLedger } from "../../../../utils/monthLedger";
import { transactionsHref } from "../../summaryHrefs";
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
  const accounts = useGetBudgetAccountsQuery();
  const categories = useGetBudgetCategoriesQuery();
  const recurring = useGetBudgetRecurringQuery();
  const transactions = useGetBudgetTransactionsMonthsQuery(months);

  const hasCounted = useMemo(() => {
    if (!accounts.data || !transactions.data) return false;
    const input = { transactions: transactions.data, accounts: accounts.data };
    return months.some((month) => buildMonthLedger({ ...input, month }).entries.length > 0);
  }, [months, transactions.data, accounts.data]);

  // No partial analysis: one month of the range missing offline hides the whole range
  const isPaused =
    transactions.isPaused ||
    [accounts, categories, recurring].some((query) => query.isPending && query.fetchStatus === "paused");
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
  if (accounts.isPending || categories.isPending || recurring.isPending || transactions.isPending) {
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
  if (accounts.isError || categories.isError || recurring.isError || transactions.isError) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }
  if (!hasCounted) {
    return (
      <EmptyState
        variant="card"
        icon={<ChartColumn aria-hidden="true" />}
        title={t("budget.summary.analysis.empty.title")}
        description={t("budget.summary.analysis.empty.description")}
        action={
          <Link to={transactionsHref(currentMonth)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("budget.summary.analysis.empty.open")}
            <ArrowRight aria-hidden="true" />
          </Link>
        }
      />
    );
  }

  return (
    <div className={styles.root}>
      {/* Slot: Category analysis (full width) */}
      <div className={styles.bottom}>
        {/* Slots: Largest one-off expenses, Top payees */}
      </div>
    </div>
  );
};
