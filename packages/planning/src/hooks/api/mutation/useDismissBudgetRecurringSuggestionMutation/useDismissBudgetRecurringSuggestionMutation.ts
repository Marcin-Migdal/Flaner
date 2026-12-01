import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { dismissBudgetRecurringSuggestion } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

export type DismissBudgetRecurringSuggestionVariables = { accountId: string; key: string };

/** Not recurring: the suggestion never comes back. Errors are left to the caller. */
export const useDismissBudgetRecurringSuggestionMutation = (
  options?: UseMutationOptions<void, Error, DismissBudgetRecurringSuggestionVariables>,
) => {
  const budget = useUnlockedBudget();
  return useUserMutation<void, DismissBudgetRecurringSuggestionVariables>(
    {
      mutationKey: ["dismissBudgetRecurringSuggestion"],
      mutationFn: (input) => dismissBudgetRecurringSuggestion(budget, input),
      invalidates: budgetInvalidation.recurringChanged,
      meta: { successMessageKey: "planning:toasts.budget.suggestionDismissed", skipErrorToast: true },
    },
    { networkMode: "always", ...options },
  );
};
