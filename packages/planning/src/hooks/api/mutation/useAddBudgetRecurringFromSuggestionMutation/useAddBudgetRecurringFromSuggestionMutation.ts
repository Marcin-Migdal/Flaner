import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import {
  addBudgetRecurringFromSuggestion,
  type BudgetRecurring,
  type BudgetTransaction,
  type RepeatRuleInput,
} from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

export type AddBudgetRecurringFromSuggestionVariables = { transactions: BudgetTransaction[]; rule: RepeatRuleInput };

/** Add as recurring: the suggestion's transactions become a recurring transaction's occurrences. Errors are left to the caller. */
export const useAddBudgetRecurringFromSuggestionMutation = (
  options?: UseMutationOptions<BudgetRecurring, Error, AddBudgetRecurringFromSuggestionVariables>,
) => {
  const budget = useUnlockedBudget();
  return useUserMutation<BudgetRecurring, AddBudgetRecurringFromSuggestionVariables>(
    {
      mutationKey: ["addBudgetRecurringFromSuggestion"],
      mutationFn: ({ transactions, rule }) => addBudgetRecurringFromSuggestion(budget, transactions, rule),
      invalidates: budgetInvalidation.recurringChanged,
      meta: { successMessageKey: "planning:toasts.budget.recurringMade", skipErrorToast: true },
    },
    { networkMode: "always", ...options },
  );
};
