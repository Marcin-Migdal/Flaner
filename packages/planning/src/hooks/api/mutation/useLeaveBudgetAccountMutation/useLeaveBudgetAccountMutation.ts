import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { leaveBudgetAccount } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

/** A Co-owner leaves a shared account (the account id). Errors are left to the caller (No connection toast with Retry). */
export const useLeaveBudgetAccountMutation = (options?: UseMutationOptions<void, Error, string>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, string>(
    {
      mutationKey: ["leaveBudgetAccount"],
      mutationFn: (accountId) => leaveBudgetAccount(budget, accountId),
      invalidates: budgetInvalidation.accountLeft,
      meta: { successMessageKey: "planning:toasts.budget.accountLeft", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
