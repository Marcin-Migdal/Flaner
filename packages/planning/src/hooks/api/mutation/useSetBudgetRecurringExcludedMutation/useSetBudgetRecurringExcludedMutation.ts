import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { setBudgetRecurringExcluded, type BudgetRecurringRef } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

type ExcludeInput = { recurring: BudgetRecurringRef; excluded: boolean };

/** Exclude / Include a recurring transaction (#264); excluding also excludes its matched transactions. Errors are left to the caller. */
export const useSetBudgetRecurringExcludedMutation = (options?: UseMutationOptions<void, Error, ExcludeInput>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, ExcludeInput>(
    {
      mutationKey: ["setBudgetRecurringExcluded"],
      mutationFn: ({ recurring, excluded }) => setBudgetRecurringExcluded(budget, recurring, excluded),
      invalidates: budgetInvalidation.recurringMatchesChanged,
      meta: { skipErrorToast: true },
    },
    { networkMode: "always", ...options },
  );
};
