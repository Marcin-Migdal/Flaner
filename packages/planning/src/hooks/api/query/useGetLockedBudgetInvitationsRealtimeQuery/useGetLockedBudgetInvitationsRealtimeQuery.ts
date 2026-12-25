import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getLockedBudgetInvitations, subscribeToLockedBudgetInvitations, type BudgetLockedInvitation } from "../../../../api/budget";
import { budgetKeys } from "../../queryKeys";

/** The account invitations the user received, readable while the Budget is locked. */
export const useGetLockedBudgetInvitationsRealtimeQuery = (options?: RealtimeQueryOptions<BudgetLockedInvitation[]>) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useRealtimeQuery(
    {
      queryKey: budgetKeys.lockedInvitations(uid),
      queryFn: () => getLockedBudgetInvitations(requireUser(user).uid),
      subscribe: (onUpdate, onError) => subscribeToLockedBudgetInvitations(uid, onUpdate, onError),
      enabled: !!user,
    },
    options,
  );
};
