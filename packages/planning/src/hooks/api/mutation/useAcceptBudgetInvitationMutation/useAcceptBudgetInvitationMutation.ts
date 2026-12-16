import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { acceptBudgetInvitation } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

/** Accepts an invitation (the account id). Errors are left to the caller (No connection toast with Retry). */
export const useAcceptBudgetInvitationMutation = (options?: UseMutationOptions<void, Error, string>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, string>(
    {
      mutationKey: ["acceptBudgetInvitation"],
      mutationFn: (accountId) => acceptBudgetInvitation(budget, accountId),
      invalidates: budgetInvalidation.invitationAccepted,
      meta: { successMessageKey: "planning:toasts.budget.invitationAccepted", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
