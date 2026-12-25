import { USER_NOT_AUTHENTICATED, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getUserGroupInvitations, subscribeToUserGroupInvitations, type GroupInvitation } from "../../../../api/groups";
import { groupKeys } from "../../queryKeys";

export const useGetUserGroupInvitationsQuery = (userId: string | undefined, options?: RealtimeQueryOptions<GroupInvitation[]>) =>
  useRealtimeQuery<GroupInvitation[]>({
    queryKey: groupKeys.userInvitations(userId ?? ""),
    queryFn: () => {
      if (!userId) throw new Error(USER_NOT_AUTHENTICATED);
      return getUserGroupInvitations(userId);
    },
    subscribe: (onUpdate, onError) => subscribeToUserGroupInvitations(userId ?? "", onUpdate, onError),
    enabled: !!userId,
  }, options);

export default useGetUserGroupInvitationsQuery;
