import { useIsMobile, useMoneyFormatter } from "@flaner/shared/hooks";
import { Button, EmptyState, LoadingFallback, PageHeader } from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { PiggyBank, Plus, WifiOff } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import type { BudgetMonth, BudgetPlan, BudgetRecurring, BudgetTransaction } from "../../api/budget";
import { BudgetMonthSwitcher } from "../../components/BudgetMonthSwitcher";
import { BudgetInvitationsBanner } from "../../components/BudgetInvitationsBanner";
import { LostMainAccountDialog } from "../../components/LostMainAccountDialog";
import { BudgetOfflineBanner } from "../../components/BudgetOfflineBanner";
import {
  useDismissBudgetPlanRecurringMutation,
  useLinkBudgetOccurrenceMutation,
  useSetBudgetPlanAmountMutation,
  useStartBudgetPlanMutation,
  useUnlinkBudgetOccurrenceMutation,
} from "../../hooks/api/mutation";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetPlanQuery,
  useGetBudgetProfileQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsQuery,
  useGetLastBudgetPlanBeforeQuery,
} from "../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../hooks/useIsOnline";
import { useRecurringSyncPending } from "../../hooks/useRecurringSyncPending";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { buildPlannerMonth, findPlannerRow } from "../../utils/plannerMonth";
import { missingLimits, prefillLimits, startingPlan, type PrefillLimit } from "../../utils/plannerRecurring";
import {
  AddPlanAmountDialog,
  PlanCategoryCard,
  PlanDetailsSheet,
  PlanMissingLimitBanners,
  PlannerMonthHeader,
  PlanOutsideList,
  PlanStartCard,
  type AddPlanAmountPreset,
} from "./components";
import { budgetPlannerViewStyles as styles } from "./BudgetPlannerView.styles";

const MONTH_PARAM = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `/planning/budget/planner?month=YYYY-MM`: the month's limits against its spending. */
export const BudgetPlannerView = () => {
  const { t, i18n } = usePlanningTranslations();
  const { format: formatMoney } = useMoneyFormatter();
  const [searchParams, setSearchParams] = useSearchParams();
  const monthParam = searchParams.get("month") ?? "";
  const month: BudgetMonth = MONTH_PARAM.test(monthParam) ? monthParam : format(new Date(), "yyyy-MM");
  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: "long", year: "numeric" });
  const monthLabel = monthFormat.format(parseISO(`${month}-01`));
  const today = format(new Date(), "yyyy-MM-dd");
  const isOnline = useIsOnline();
  const isMobile = useIsMobile();
  const showWriteError = useBudgetWriteErrorToast();

  const [addPreset, setAddPreset] = useState<AddPlanAmountPreset | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { mutateAsync: setPlanAmount, isPending: isSaving } = useSetBudgetPlanAmountMutation();
  const { mutateAsync: startPlan, isPending: isStarting } = useStartBudgetPlanMutation();
  const { mutateAsync: dismissRecurring } = useDismissBudgetPlanRecurringMutation();
  const { mutateAsync: linkOccurrence } = useLinkBudgetOccurrenceMutation();
  const { mutateAsync: unlinkOccurrence } = useUnlinkBudgetOccurrenceMutation();

  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  const categories = useGetBudgetCategoriesQuery();
  const transactions = useGetBudgetTransactionsQuery(month);
  const plan = useGetBudgetPlanQuery(month);
  const recurring = useGetBudgetRecurringQuery();
  const syncPendingAccountIds = useRecurringSyncPending();
  // An empty month offers Copy from <last planned month>
  const isUnplanned = plan.isSuccess && plan.data === null;
  const lastPlan = useGetLastBudgetPlanBeforeQuery(month, { enabled: isUnplanned });

  const planner = useMemo(
    () =>
      categories.data
        ? buildPlannerMonth({
            month,
            transactions: transactions.data ?? [],
            accounts: accounts.data ?? [],
            categories: categories.data,
            plan: plan.data ?? null,
            recurring: { list: recurring.data ?? [], today },
          })
        : null,
    [month, transactions.data, accounts.data, categories.data, plan.data, recurring.data, today],
  );

  // The limits recurring adds to each start of an empty month (Copy / Start empty)
  const start = useMemo(() => {
    const tree = categories.data;
    if (!isUnplanned || !tree || lastPlan.isPending) return null;
    const prefillOn = (limits: Record<string, number>): PrefillLimit[] =>
      prefillLimits({
        month,
        accounts: accounts.data ?? [],
        categories: tree,
        limits,
        recurring: { list: recurring.data ?? [], today },
      });
    return {
      copy: lastPlan.data ? { plan: lastPlan.data, prefill: prefillOn(lastPlan.data.limits) } : null,
      emptyPrefill: prefillOn({}),
    };
  }, [isUnplanned, categories.data, accounts.data, recurring.data, lastPlan.isPending, lastPlan.data, month, today]);

  const setMonth = (next: BudgetMonth) =>
    setSearchParams(
      (params) => {
        params.set("month", next);
        return params;
      },
      { preventScrollReset: true },
    );

  const saveAmount = async (categoryId: string, amount: number | null) => {
    try {
      await setPlanAmount({ month, type: "expense", categoryId, amount });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void saveAmount(categoryId, amount),
          fallbackKey: "toasts.budget.planSaveError",
        });
      }
      throw error;
    }
  };
  const startMonth = async (next: BudgetPlan) => {
    try {
      await startPlan(next);
    } catch (error) {
      if (error instanceof Error) {
        // Started meanwhile (e.g. on another device): show the stored plan
        if (error.message === "planning:errors.budget.planAlreadyStarted") void plan.refetch();
        showWriteError(error, { retry: () => void startMonth(next), fallbackKey: "toasts.budget.planSaveError" });
      }
    }
  };
  const dismiss = async (recurringId: string) => {
    try {
      await dismissRecurring({ month, recurringId });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void dismiss(recurringId), fallbackKey: "toasts.budget.planSaveError" });
      }
    }
  };
  const link = async (item: BudgetRecurring, dueDate: string, transaction: BudgetTransaction) => {
    try {
      await linkOccurrence({ recurring: item, dueDate, transaction });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void link(item, dueDate, transaction).catch(() => undefined),
          fallbackKey: "toasts.budget.recurringLinkError",
        });
      }
      throw error;
    }
  };
  const unlink = async (item: BudgetRecurring, dueDate: string) => {
    try {
      await unlinkOccurrence({ recurring: item, dueDate });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void unlink(item, dueDate).catch(() => undefined),
          fallbackKey: "toasts.budget.recurringLinkError",
        });
      }
      throw error;
    }
  };

  const isLoading =
    profile.isPending ||
    accounts.isPending ||
    categories.isPending ||
    transactions.isPending ||
    plan.isPending ||
    recurring.isPending;
  const isError =
    profile.isError || accounts.isError || categories.isError || transactions.isError || plan.isError || recurring.isError;
  const writesDisabled = !isOnline;

  const renderContent = () => {
    // A month never opened before cannot load offline: its queries wait paused for the connection
    if ((transactions.isPending && transactions.fetchStatus === "paused") || (plan.isPending && plan.fetchStatus === "paused")) {
      return <EmptyState icon={<WifiOff aria-hidden="true" />} title={t("budget.offline.monthUnavailable")} />;
    }
    if (isLoading) return <LoadingFallback />;
    if (isError || !profile.data || !categories.data || !accounts.data || !planner) {
      return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
    }
    const { mainCurrency } = profile.data;
    // A month without a plan shows only its start (Copy / Start empty), once the last planned month is known
    if (isUnplanned) {
      if (!start) return <LoadingFallback />;
      return (
        <PlanStartCard
          monthLabel={monthLabel}
          mainCurrency={mainCurrency}
          copy={
            start.copy && {
              monthLabel: monthFormat.format(parseISO(`${start.copy.plan.month}-01`)),
              prefill: start.copy.prefill,
            }
          }
          emptyPrefill={start.emptyPrefill}
          onCopy={() => start.copy && void startMonth(startingPlan(month, start.copy.plan, start.copy.prefill))}
          onStartEmpty={() => void startMonth(startingPlan(month, null, start.emptyPrefill))}
          isBusy={isStarting}
          disabled={writesDisabled}
        />
      );
    }
    const selectedRow = selectedId && findPlannerRow(planner, categories.data, selectedId);

    return (
      <>
        <PlanMissingLimitBanners
          missing={missingLimits(planner, plan.data ?? null)}
          monthLabel={monthLabel}
          mainCurrency={mainCurrency}
          onCreate={({ categoryId, amount }) => setAddPreset({ categoryId, amount })}
          onDismiss={({ planRecurring }) => void dismiss(planRecurring.recurring.id)}
          disabled={writesDisabled}
        />

        <section className={styles.section} aria-labelledby="planner-expenses">
          <div className={styles.sectionHeader}>
            <h2 id="planner-expenses" className={styles.sectionTitle}>
              {t("budget.planner.sections.expenses")}
            </h2>
            <span className={styles.sectionHint} />
            <Button
              variant="outline"
              size="sm"
              disabled={writesDisabled}
              onClick={() => setAddPreset({ categoryId: null, amount: null })}
            >
              <Plus aria-hidden="true" />
              {t("budget.planner.addLimit")}
            </Button>
          </div>
          {planner.cards.length === 0 ? (
            <p className={styles.empty}>{t("budget.planner.noLimits")}</p>
          ) : (
            <div className={styles.cards}>
              {planner.cards.map((card) => (
                <PlanCategoryCard
                  // Another month opens collapsed too
                  key={`${month}-${card.category.id}`}
                  card={card}
                  mainCurrency={mainCurrency}
                  onAmountChange={saveAmount}
                  onOpen={setSelectedId}
                  disabled={writesDisabled}
                />
              ))}
            </div>
          )}
        </section>

        {planner.outside.length > 0 && (
          <section className={styles.section} aria-labelledby="planner-outside">
            <div className={styles.sectionHeader}>
              <h2 id="planner-outside" className={styles.sectionTitle}>
                {t("budget.planner.sections.outside")}
              </h2>
              <span className={styles.sectionHint}>
                {t("budget.planner.sections.outsideHint", {
                  amount: formatMoney(planner.outsideSpent, mainCurrency),
                })}
              </span>
            </div>
            <PlanOutsideList
              rows={planner.outside}
              mainCurrency={mainCurrency}
              month={month}
              onAdd={(row) =>
                setAddPreset({
                  categoryId: row.id,
                  amount: Math.max(row.spent, row.recurringExpected),
                  spent: row.spent,
                })
              }
              onOpen={setSelectedId}
              disabled={writesDisabled}
            />
          </section>
        )}

        <AddPlanAmountDialog
          preset={addPreset}
          onClose={() => setAddPreset(null)}
          categories={categories.data}
          mainCurrency={mainCurrency}
          monthLabel={monthLabel}
          isSaving={isSaving}
          saveDisabled={writesDisabled}
          onSave={saveAmount}
        />

        <PlanDetailsSheet
          detail={selectedRow && selectedId ? { ...selectedRow, categoryId: selectedId } : null}
          onClose={() => setSelectedId(null)}
          accounts={accounts.data}
          mainCurrency={mainCurrency}
          monthLabel={monthLabel}
          month={month}
          disabled={writesDisabled}
          onAmountChange={(detail, amount) => saveAmount(detail.categoryId, amount)}
          monthTransactions={transactions.data ?? []}
          allRecurring={recurring.data ?? []}
          onLink={link}
          onUnlink={unlink}
          syncPendingAccountIds={syncPendingAccountIds}
        />
      </>
    );
  };

  return (
    <div className={styles.root}>
      <PageHeader
        title={t("nav.budgetPlanner")}
        icon={<PiggyBank />}
        description={
          !isLoading &&
          plan.data &&
          planner &&
          profile.data && <PlannerMonthHeader planner={planner} mainCurrency={profile.data.mainCurrency} />
        }
        actions={!isMobile && <BudgetMonthSwitcher month={month} onChange={setMonth} />}
      />
      {isMobile && <BudgetMonthSwitcher month={month} onChange={setMonth} layout="full" />}
      {!isOnline && <BudgetOfflineBanner />}
      <BudgetInvitationsBanner />
      <LostMainAccountDialog />
      {renderContent()}
    </div>
  );
};

export default BudgetPlannerView;
