import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { setBudgetRecurringCategory, type BudgetRecurringRef } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

type CategoryInput = { recurring: BudgetRecurringRef; categoryId: string | null };

/** Changes a recurring transaction's category for the viewer (#232). Errors are left to the caller. */
export const useSetBudgetRecurringCategoryMutation = (options?: UseMutationOptions<void, Error, CategoryInput>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, CategoryInput>(
    {
      mutationKey: ["setBudgetRecurringCategory"],
      mutationFn: ({ recurring, categoryId }) => setBudgetRecurringCategory(budget, recurring, categoryId),
      invalidates: budgetInvalidation.recurringMatchesChanged,
      meta: { skipErrorToast: true },
    },
    { networkMode: "always", ...options },
  );
};
