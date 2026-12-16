import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { rejectBudgetInvitation } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

/** Rejects an invitation (the account id). Errors are left to the caller (No connection toast with Retry). */
export const useRejectBudgetInvitationMutation = (options?: UseMutationOptions<void, Error, string>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, string>(
    {
      mutationKey: ["rejectBudgetInvitation"],
      mutationFn: (accountId) => rejectBudgetInvitation(budget, accountId),
      invalidates: budgetInvalidation.invitationRejected,
      meta: { successMessageKey: "planning:toasts.budget.invitationRejected", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
