import { useToday } from "@flaner/shared/hooks";
import { useQueryClient, type QueryMeta } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useUnlockedBudget } from "../../context/BudgetContext";
import { useGetBudgetCategoriesQuery, useGetBudgetPlanQuery, useGetBudgetRecurringQuery } from "../../hooks/api/query";
import { budgetKeys } from "../../hooks/api/queryKeys";
import { useBudgetWidgetMonth } from "../../hooks/useBudgetWidgetMonth";
import { buildPlanProgress, summarizeRecurringMonth } from "../../utils/budgetSummary";
import { buildPlannerMonth } from "../../utils/plannerMonth";
import { sortByShare } from "./sortByShare";

/**
 * This month as the Planner counts it, on top of what every Budget widget reads. `data` is undefined until all of it is
 * there (see `useBudgetWidgetMonth`); its `plan` is `null` in a month without a plan.
 */
export const usePlannerWidgetMonth = (meta: QueryMeta, isOffline: boolean) => {
  const queryClient = useQueryClient();
  const { uid } = useUnlockedBudget();
  const today = useToday();
  const { month, monthName, data: budget } = useBudgetWidgetMonth(meta, isOffline);
  const categories = useGetBudgetCategoriesQuery({ meta });
  const plan = useGetBudgetPlanQuery(month, { meta });
  const recurring = useGetBudgetRecurringQuery({ meta });

  // Offline, "none" may only mean "not saved on this device"; neither goes stale by itself, so the next visit asks again
  const isPlanInDoubt = isOffline && plan.data === null;
  const isRecurringInDoubt = isOffline && recurring.data?.length === 0;
  useEffect(() => {
    if (isPlanInDoubt) void queryClient.invalidateQueries({ queryKey: budgetKeys.plan(uid, month), refetchType: "none" });
    if (isRecurringInDoubt) void queryClient.invalidateQueries({ queryKey: budgetKeys.recurring(uid), refetchType: "none" });
  }, [isPlanInDoubt, isRecurringInDoubt, queryClient, uid, month]);

  const data = useMemo(() => {
    if (!budget || !categories.data || plan.data === undefined || !recurring.data) return undefined;
    const { mainCurrency, accounts, transactions, ledger } = budget;
    if (!plan.data) return { plan: null };
    const planner = buildPlannerMonth({ month, transactions, accounts, categories: categories.data, plan: plan.data });
    const { limits, daysLeft } = buildPlanProgress(planner, month, today);
    const { occurrences } = summarizeRecurringMonth({ recurring: recurring.data, accounts, month, today });
    return {
      plan: {
        planner,
        mainCurrency,
        hasTransactions: ledger.days.length > 0,
        daysLeft,
        limits: sortByShare(limits),
        // By due date, so overdue ones come first
        upcoming: occurrences.filter(({ recurring: { type }, status }) => type === "expense" && status !== "paid"),
      },
    };
  }, [budget, categories.data, plan.data, recurring.data, month, today]);

  const error = categories.error ?? plan.error ?? recurring.error;
  if (!data && error) throw error;
  if (categories.data === null) throw new Error("The budget has no categories");

  return { monthName, data: isPlanInDoubt ? undefined : data };
};

export type PlanMonth = NonNullable<NonNullable<ReturnType<typeof usePlannerWidgetMonth>["data"]>["plan"]>;
