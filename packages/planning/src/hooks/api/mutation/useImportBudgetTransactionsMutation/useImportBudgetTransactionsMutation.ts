import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import {
  importBudgetTransactions,
  type BudgetImportRecurringInput,
  type BudgetTransaction,
  type BudgetTransactionInput,
} from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

export type ImportBudgetTransactionsVariables = {
  inputs: BudgetTransactionInput[];
  /** Recurring? toggles of imported rows: created in the same write. */
  recurring: BudgetImportRecurringInput[];
};

/** Adds a statement import's transactions all at once. Errors are left to the caller (No connection toast with Retry). */
export const useImportBudgetTransactionsMutation = (
  options?: UseMutationOptions<BudgetTransaction[], Error, ImportBudgetTransactionsVariables>,
) => {
  const budget = useUnlockedBudget();

  return useUserMutation<BudgetTransaction[], ImportBudgetTransactionsVariables>(
    {
      mutationKey: ["importBudgetTransactions"],
      mutationFn: ({ inputs, recurring }) => importBudgetTransactions(budget, inputs, recurring),
      invalidates: budgetInvalidation.transactionsImported,
      meta: { skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
