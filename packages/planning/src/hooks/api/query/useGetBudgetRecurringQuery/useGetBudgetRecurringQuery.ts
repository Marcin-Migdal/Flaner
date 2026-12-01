import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetRecurring, type BudgetRecurring, type BudgetRecurringData } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

const selectRecurring = ({ recurring }: BudgetRecurringData) => recurring;

const selectDismissedKeys = ({ dismissedKeys }: BudgetRecurringData) => Object.values(dismissedKeys).flat();

// Both hooks share one cached read of every `budget_recurring` document
const useBudgetRecurringData = <T>(select: (data: BudgetRecurringData) => T) => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetRecurringData, Error, T>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.recurring(budget.uid),
    queryFn: () => getBudgetRecurring(budget),
    select,
    staleTime: Infinity,
    gcTime: Infinity,
  });
};

/** Every recurring transaction with its matches (Recurring tab, recurring marker). Use behind the Budget gate. */
export const useGetBudgetRecurringQuery = () => useBudgetRecurringData<BudgetRecurring[]>(selectRecurring);

/** The grouping keys of every dismissed Recurring suggestion (detection input). Use behind the Budget gate. */
export const useGetBudgetRecurringDismissedKeysQuery = () => useBudgetRecurringData<string[]>(selectDismissedKeys);
