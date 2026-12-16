import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { cancelBudgetInvitation } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";
import type { BudgetInvitationVariables } from "../useInviteToBudgetAccountMutation";

/** Cancels a pending invitation (account owner). Errors are left to the caller (No connection toast with Retry). */
export const useCancelBudgetInvitationMutation = (options?: UseMutationOptions<void, Error, BudgetInvitationVariables>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, BudgetInvitationVariables>(
    {
      mutationKey: ["cancelBudgetInvitation"],
      mutationFn: ({ accountId, inviteeId }) => cancelBudgetInvitation(budget, accountId, inviteeId),
      invalidates: budgetInvalidation.invitationsChanged,
      meta: { successMessageKey: "planning:toasts.budget.invitationCancelled", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
