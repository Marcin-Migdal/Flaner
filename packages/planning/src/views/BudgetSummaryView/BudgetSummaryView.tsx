import { useIsMobile } from "@flaner/shared/hooks";
import {
  EmptyState,
  LoadingFallback,
  PageHeader,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { ChartPie, WifiOff } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import type { BudgetMonth } from "../../api/budget";
import { BudgetMonthSwitcher } from "../../components/BudgetMonthSwitcher";
import { BudgetInvitationsBanner } from "../../components/BudgetInvitationsBanner";
import { LostMainAccountDialog } from "../../components/LostMainAccountDialog";
import { BudgetOfflineBanner } from "../../components/BudgetOfflineBanner";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetPlanQuery,
  useGetBudgetProfileQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsMonthsQuery,
} from "../../hooks/api/query";
import { useIsOnline } from "../../hooks/useIsOnline";
import { useRecurringSyncPending } from "../../hooks/useRecurringSyncPending";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import {
  buildMonthlyTotals,
  buildPlanProgress,
  buildSpendingBreakdown,
  countToReview,
  monthsEndingOn,
  SUMMARY_BAR_MONTHS,
  summarizeRecurringMonth,
  totalsChange,
} from "../../utils/budgetSummary";
import { buildPlannerMonth } from "../../utils/plannerMonth";
import { buildMonthLedger } from "../../utils/monthLedger";
import { todayDay } from "../../utils/repeatRules";
import {
  SummaryAnalysisTab,
  SummaryBarsCard,
  SummaryPlanCard,
  SummaryRecurringCard,
  SummaryReviewCard,
  SummarySpendingCard,
  SummaryTotalsCard,
} from "./components";
import { transactionsHref } from "../../utils/transactionFilters";
import { plannerHref } from "./summaryHrefs";
import { budgetSummaryViewStyles as styles } from "./BudgetSummaryView.styles";

const MONTH_PARAM = /^\d{4}-(0[1-9]|1[0-2])$/;
const TABS = ["overview", "analysis"] as const;
type SummaryTab = (typeof TABS)[number];
const RANGES = [3, 6, 12] as const;
const DEFAULT_RANGE = 6;

const isSummaryTab = (value: string): value is SummaryTab => TABS.some((tab) => tab === value);

/**
 * `/planning/budget/summary?month=YYYY-MM&tab=analysis&range=3|6|12`: tabs Overview (the month at a glance in the main
 * currency, layout B) | Analysis (a range of months ending on the current month). Each tab has one date control.
 */
export const BudgetSummaryView = () => {
  const { t, i18n } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const monthParam = searchParams.get("month") ?? "";
  const currentMonth = format(new Date(), "yyyy-MM");
  const month: BudgetMonth = MONTH_PARAM.test(monthParam) ? monthParam : currentMonth;
  const tabParam = searchParams.get("tab") ?? "";
  const tab: SummaryTab = isSummaryTab(tabParam) ? tabParam : "overview";
  const range = RANGES.find((value) => String(value) === searchParams.get("range")) ?? DEFAULT_RANGE;
  const analysisMonths = useMemo(() => monthsEndingOn(currentMonth, range), [currentMonth, range]);
  const rangeLabel = new Intl.DateTimeFormat(i18n.language, { month: "short", year: "numeric" }).formatRange(
    parseISO(`${analysisMonths[0]}-01`),
    parseISO(`${currentMonth}-01`),
  );
  const monthLabel = new Intl.DateTimeFormat(i18n.language, { month: "long", year: "numeric" }).format(
    parseISO(`${month}-01`),
  );
  const isOnline = useIsOnline();

  const months = useMemo(() => monthsEndingOn(month, SUMMARY_BAR_MONTHS), [month]);
  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  const categories = useGetBudgetCategoriesQuery();
  const plan = useGetBudgetPlanQuery(month);
  const recurring = useGetBudgetRecurringQuery();
  const syncPendingAccountIds = useRecurringSyncPending();
  // Analysis loads its own range: Overview's months (around `?month`) are read only on Overview
  const transactions = useGetBudgetTransactionsMonthsQuery(tab === "overview" ? months : []);

  const summary = useMemo(() => {
    if (!categories.data || !accounts.data || !transactions.data) return null;
    const input = { month, transactions: transactions.data, accounts: accounts.data };
    const ledger = buildMonthLedger(input);
    const planner = buildPlannerMonth({ ...input, categories: categories.data, plan: plan.data ?? null });
    const monthly = buildMonthlyTotals({ months, transactions: transactions.data, accounts: accounts.data });
    const previous = monthly.at(-2)?.totals ?? { income: 0, expenses: 0, balance: 0 };
    const today = todayDay();
    return {
      ledger,
      monthly,
      change: totalsChange(ledger.totals, previous),
      spending: buildSpendingBreakdown(ledger.entries, categories.data),
      plan: buildPlanProgress(planner, month, today),
      toReview: countToReview(ledger, categories.data),
      recurring: summarizeRecurringMonth({ recurring: recurring.data ?? [], accounts: accounts.data, month, today }),
    };
  }, [month, months, transactions.data, accounts.data, categories.data, plan.data, recurring.data]);

  // Each tab's parameters stay in the URL while the other tab is open
  const setParam = (name: string, value: string | null) =>
    setSearchParams(
      (params) => {
        if (value === null) params.delete(name);
        else params.set(name, value);
        return params;
      },
      { preventScrollReset: true },
    );
  const setMonth = (next: BudgetMonth) => setParam("month", next);

  const rangeOptions = RANGES.map((value) => ({
    value: String(value),
    label: t("budget.summary.analysis.lastMonths", { count: value }),
  }));
  const monthSwitcher = <BudgetMonthSwitcher month={month} onChange={setMonth} layout={isMobile ? "full" : "inline"} />;
  const rangeSelect = (
    <Select
      aria-label={t("budget.summary.analysis.rangeLabel")}
      options={rangeOptions}
      value={rangeOptions.find((option) => option.value === String(range))}
      onChange={(option) => option && setParam("range", option.value)}
      isSearchable={false}
      containerClassName={styles.rangeSelect}
    />
  );

  const renderContent = () => {
    // A month never opened before cannot load offline: its queries wait paused for the connection
    if (transactions.isPaused || (plan.isPending && plan.fetchStatus === "paused")) {
      return <EmptyState icon={<WifiOff aria-hidden="true" />} title={t("budget.offline.monthUnavailable")} />;
    }
    const isLoading =
      profile.isPending ||
      accounts.isPending ||
      categories.isPending ||
      transactions.isPending ||
      plan.isPending ||
      recurring.isPending;
    if (isLoading) return <LoadingFallback />;
    if (
      profile.isError ||
      accounts.isError ||
      categories.isError ||
      transactions.isError ||
      plan.isError ||
      recurring.isError
    ) {
      return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
    }
    if (!profile.data || !summary) return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
    const { mainCurrency } = profile.data;
    const previousMonthLabel = new Intl.DateTimeFormat(i18n.language, { month: "long" }).format(
      parseISO(`${months.at(-2) ?? month}-01`),
    );

    return (
      <div className={styles.grid}>
        <SummarySpendingCard
          // A new month starts at All categories
          key={month}
          breakdown={summary.spending}
          month={month}
          monthLabel={monthLabel}
          mainCurrency={mainCurrency}
        />
        <div className={styles.side}>
          <SummaryTotalsCard
            totals={summary.ledger.totals}
            change={summary.change}
            previousMonthLabel={previousMonthLabel}
            mainCurrency={mainCurrency}
          />
          <SummaryPlanCard progress={summary.plan} mainCurrency={mainCurrency} plannerHref={plannerHref(month)} />
          <SummaryReviewCard count={summary.toReview} reviewHref={transactionsHref(month, { status: "unconfirmed" })} />
          <SummaryRecurringCard
            recurring={summary.recurring}
            mainCurrency={mainCurrency}
            recurringHref={transactionsHref(month, {}, "#recurring")}
            syncPendingAccountIds={syncPendingAccountIds}
          />
        </div>
        {/* In its own box, so the card keeps its height beside a taller side column */}
        <div>
          <SummaryBarsCard months={summary.monthly} month={month} monthLabel={monthLabel} mainCurrency={mainCurrency} />
        </div>
      </div>
    );
  };

  return (
    <div className={styles.root}>
      <PageHeader
        title={t("nav.budgetSummary")}
        icon={<ChartPie />}
        actions={isMobile ? undefined : tab === "overview" ? monthSwitcher : rangeSelect}
      />
      {!isOnline && <BudgetOfflineBanner />}
      <BudgetInvitationsBanner />
      <LostMainAccountDialog />
      <Tabs
        value={tab}
        onValueChange={(next) => isSummaryTab(next) && setParam("tab", next === "overview" ? null : next)}
      >
        <TabsList className={styles.tabsList}>
          {TABS.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`budget.summary.tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className={styles.tab}>
          {isMobile && monthSwitcher}
          {renderContent()}
        </TabsContent>
        <TabsContent value="analysis" className={styles.tab}>
          {isMobile && (
            <div className={styles.rangeBar}>
              <span className={styles.rangeLabel}>{rangeLabel}</span>
              {rangeSelect}
            </div>
          )}
          <SummaryAnalysisTab months={analysisMonths} currentMonth={currentMonth} rangeLabel={rangeLabel} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default BudgetSummaryView;
