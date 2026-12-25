import { useToday } from "@flaner/shared/hooks";
import type { WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Skeleton } from "@flaner/ui-components";
import { lazy, Suspense, useMemo } from "react";
import type { BudgetCategoryTree, BudgetMonth, BudgetTransaction } from "../../api/budget";
import { useGetBudgetCategoriesQuery } from "../../hooks/api/query/useGetBudgetCategoriesQuery";
import { useBudgetMonthTransactions } from "../../hooks/useBudgetMonthTransactions";
import { useBudgetWidgetMonth } from "../../hooks/useBudgetWidgetMonth";
import { buildSpendingBreakdown, compareWithPreviousMonth, shiftMonth } from "../../utils/budgetSummary";
import { BudgetWidget, budgetWidgetMeta, NoTransactions } from "../BudgetWidget";
import { useIsWide } from "../CalendarWidget/useIsWide";
import { donutVariants, summaryVariants } from "./BudgetSummaryWidget.styles";
import { SpendingList } from "./components/SpendingList";
import { SummaryTotals } from "./components/SummaryTotals";
import { getSummaryLayout } from "./getSummaryLayout";

// A failed load is remembered until the page is reloaded, so "Try again" could not help: the rest shows without it
const SpendingDonut = lazy(() =>
  import("./components/SpendingDonut").catch((error) => {
    reportError(error);
    return { default: () => null };
  }),
);

const META = budgetWidgetMeta("budget-summary");

const NO_TRANSACTIONS: BudgetTransaction[] = [];

/** Width of the content in rem from which income and expenses stand side by side (small), or categories beside the totals (large) */
const WIDE_FROM = { small: 16.75, medium: 0, large: 26 };

type MonthData = NonNullable<ReturnType<typeof useBudgetWidgetMonth>["data"]>;

type SummaryProps = Required<Pick<WidgetProps, "size" | "rows" | "contentHeight" | "skeleton" | "isOffline">>;

type SummaryContentProps = Pick<SummaryProps, "size" | "rows" | "contentHeight"> & {
  month: BudgetMonth;
  monthName: string;
  data: MonthData;
  categories: BudgetCategoryTree;
  /** None when they could not be loaded: the month shows without the comparison */
  previousTransactions: BudgetTransaction[];
};

const SummaryContent = ({
  size,
  rows,
  contentHeight,
  month,
  monthName,
  data,
  categories,
  previousTransactions,
}: SummaryContentProps) => {
  const { ref, isWide } = useIsWide(WIDE_FROM[size]);
  const today = useToday();
  const { mainCurrency: currency, accounts, transactions, ledger } = data;
  const comparison = useMemo(
    () => compareWithPreviousMonth({ today, transactions: [...previousTransactions, ...transactions], accounts }),
    [today, previousTransactions, transactions, accounts],
  );
  const breakdown = useMemo(() => buildSpendingBreakdown(ledger.entries, categories), [ledger, categories]);
  // Others is for the donut: the list goes on for as long as it fits
  const ranked = [...breakdown.top, ...breakdown.others];
  const layout = getSummaryLayout({
    size,
    rows,
    contentHeight,
    isWide,
    hasComparison: comparison !== null,
    categoryCount: ranked.length,
  });
  const isBeside = layout.form === "beside";
  const donutClassName = donutVariants({ isBeside });

  return (
    <div ref={ref} className={summaryVariants({ isBeside })}>
      <div>
        <SummaryTotals
          form={layout.form}
          totals={ledger.totals}
          comparison={layout.isCompared ? comparison : null}
          monthName={monthName}
          currency={currency}
        />
        {layout.hasDonut && (
          <Suspense fallback={<Skeleton className={cn(donutClassName, "rounded-full")} />}>
            <SpendingDonut
              breakdown={breakdown}
              month={month}
              monthName={monthName}
              currency={currency}
              className={donutClassName}
            />
          </Suspense>
        )}
      </div>
      {layout.categories > 0 && (
        <SpendingList
          categories={ranked.slice(0, layout.categories)}
          total={breakdown.total}
          month={month}
          currency={currency}
          isBeside={isBeside}
          isNarrow={layout.form === "stackedNarrow"}
        />
      )}
    </div>
  );
};

/** This month's totals against the previous month, the largest expense categories and their donut, as far as they fit. */
const Summary = ({ skeleton, isOffline, ...props }: SummaryProps) => {
  const { month, monthName, data } = useBudgetWidgetMonth(META, isOffline);
  const { query: previous } = useBudgetMonthTransactions(shiftMonth(month, -1), META, isOffline);
  const categories = useGetBudgetCategoriesQuery({ meta: META });

  if (!data) return skeleton;
  // As on the Transactions page: a month with only excluded rows is empty
  if (data.ledger.days.length === 0) return <NoTransactions monthName={monthName} />;

  if (categories.data === undefined && categories.error) throw categories.error;
  if (categories.data === null) throw new Error("The budget has no categories");
  // Paused: offline, and the previous month was never opened on this device
  const isPreviousLoading = previous.isPending && previous.fetchStatus !== "paused";
  if (!categories.data || isPreviousLoading) return skeleton;

  return (
    <SummaryContent
      {...props}
      month={month}
      monthName={monthName}
      data={data}
      categories={categories.data}
      previousTransactions={previous.data ?? NO_TRANSACTIONS}
    />
  );
};

/** The Budget Summary on Start (loaded by core through the `./BudgetSummaryWidget` expose). */
export const BudgetSummaryWidget = ({
  size = "medium",
  rows = 0,
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
}: WidgetProps) => (
  <BudgetWidget meta={META} skeleton={skeleton} onHeaderChange={onHeaderChange}>
    <Summary size={size} rows={rows} contentHeight={contentHeight} skeleton={skeleton} isOffline={isOffline} />
  </BudgetWidget>
);

export default BudgetSummaryWidget;
