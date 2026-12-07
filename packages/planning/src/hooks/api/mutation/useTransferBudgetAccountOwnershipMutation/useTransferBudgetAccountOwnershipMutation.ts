import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { transferBudgetAccountOwnership } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";
import type { BudgetMemberVariables } from "../useRemoveBudgetAccountMemberMutation";

/** The Account owner hands ownership to a Co-owner. Errors are left to the caller (No connection toast with Retry). */
export const useTransferBudgetAccountOwnershipMutation = (
  options?: UseMutationOptions<void, Error, BudgetMemberVariables>,
) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, BudgetMemberVariables>(
    {
      mutationKey: ["transferBudgetAccountOwnership"],
      mutationFn: ({ accountId, memberId }) => transferBudgetAccountOwnership(budget, accountId, memberId),
      invalidates: budgetInvalidation.ownershipTransferred,
      meta: { successMessageKey: "planning:toasts.budget.ownershipTransferred", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
