import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { inviteToBudgetAccount } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

export type BudgetInvitationVariables = { accountId: string; inviteeId: string };

/** Invites a friend to an account the user owns. Errors are left to the caller (No connection toast with Retry). */
export const useInviteToBudgetAccountMutation = (options?: UseMutationOptions<void, Error, BudgetInvitationVariables>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, BudgetInvitationVariables>(
    {
      mutationKey: ["inviteToBudgetAccount"],
      mutationFn: ({ accountId, inviteeId }) => inviteToBudgetAccount(budget, accountId, inviteeId),
      invalidates: budgetInvalidation.invitationsChanged,
      meta: { successMessageKey: "planning:toasts.budget.invitationSent", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
