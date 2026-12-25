import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getUserJoinRequests, subscribeToUserJoinRequests, type UserJoinRequest } from "../../../../api/groups";
import { groupKeys } from "../../queryKeys";

/** Join requests of every group where the signed-in user may accept them */
export const useGetUserJoinRequestsRealtimeQuery = (options?: RealtimeQueryOptions<UserJoinRequest[]>) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useRealtimeQuery(
    {
      queryKey: groupKeys.userJoinRequests(uid),
      queryFn: () => getUserJoinRequests(requireUser(user).uid),
      subscribe: (onUpdate, onError) => subscribeToUserJoinRequests(uid, onUpdate, onError),
      enabled: !!user,
    },
    options,
  );
};
