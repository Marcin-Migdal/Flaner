import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { inviteToBudgetAccount } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation } from "../../queryKeys";

export type BudgetInvitationVariables = {
  accountId: string;
  inviteeId: string;
  /** The user confirmed the Key change warning: the friend's new key replaces the pin. */
  trustNewKey?: boolean;
};

/** Invites a friend to an account the user owns. Errors are left to the caller (No connection toast with Retry). */
export const useInviteToBudgetAccountMutation = (options?: UseMutationOptions<void, Error, BudgetInvitationVariables>) => {
  const budget = useUnlockedBudget();

  return useUserMutation<void, BudgetInvitationVariables>(
    {
      mutationKey: ["inviteToBudgetAccount"],
      mutationFn: ({ accountId, inviteeId, trustNewKey }) =>
        inviteToBudgetAccount(budget, accountId, inviteeId, { trustNewKey }),
      invalidates: budgetInvalidation.invitationsChanged,
      meta: { successMessageKey: "planning:toasts.budget.invitationSent", skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    { networkMode: "always", ...options },
  );
};
