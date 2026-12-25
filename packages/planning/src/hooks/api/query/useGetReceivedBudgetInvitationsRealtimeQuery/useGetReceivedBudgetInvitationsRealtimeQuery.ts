import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getReceivedBudgetInvitations, subscribeToReceivedBudgetInvitations, type BudgetPendingInvitation } from "../../../../api/budget";
import { budgetKeys } from "../../queryKeys";

/** The account invitations the user received, readable while the Budget is locked. */
export const useGetReceivedBudgetInvitationsRealtimeQuery = (options?: RealtimeQueryOptions<BudgetPendingInvitation[]>) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useRealtimeQuery(
    {
      queryKey: budgetKeys.receivedInvitations(uid),
      queryFn: () => getReceivedBudgetInvitations(requireUser(user).uid),
      subscribe: (onUpdate, onError) => subscribeToReceivedBudgetInvitations(uid, onUpdate, onError),
      enabled: !!user,
    },
    options,
  );
};
