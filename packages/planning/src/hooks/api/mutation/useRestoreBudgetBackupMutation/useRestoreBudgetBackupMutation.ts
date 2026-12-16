import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { restoreBudgetCategoriesAndRules, type BudgetCategoryTree, type BudgetRule } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation, budgetKeys } from "../../queryKeys";

type RestoreInput = { categories?: BudgetCategoryTree; rules?: BudgetRule[] };

/** Settings → Security → Categories and rules backup, Import: replaces what the file holds. Errors are left to the caller. */
export const useRestoreBudgetBackupMutation = (options?: UseMutationOptions<void, Error, RestoreInput>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, RestoreInput>(
    {
      mutationKey: ["restoreBudgetBackup"],
      mutationFn: (backup) => restoreBudgetCategoriesAndRules(budget, backup),
      invalidates: (user) => [budgetKeys.categories(user.uid), ...budgetInvalidation.rulesChanged(user)],
      meta: { skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
