import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { removeBudgetAccountMember } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

export type BudgetMemberVariables = { accountId: string; memberId: string };

/** The Account owner removes a Co-owner. Errors are left to the caller (No connection toast with Retry). */
export const useRemoveBudgetAccountMemberMutation = (
  options?: UseMutationOptions<void, Error, BudgetMemberVariables>,
) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, BudgetMemberVariables>(
    {
      mutationKey: ["removeBudgetAccountMember"],
      mutationFn: ({ accountId, memberId }) => removeBudgetAccountMember(budget, accountId, memberId),
      invalidates: budgetInvalidation.memberRemoved,
      meta: { successMessageKey: "planning:toasts.budget.memberRemoved", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
