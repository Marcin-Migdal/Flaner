import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getHasSplitGroup, subscribeToHasSplitGroup } from "../../../../api/splits";
import { splitKeys } from "../../queryKeys";

/** Whether the user has any split group; `null` when that is not known (offline). Reads one document at most. */
export const useGetHasSplitGroupRealtimeQuery = (options?: RealtimeQueryOptions<boolean | null>) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useRealtimeQuery(
    {
      queryKey: splitKeys.hasGroup(uid),
      queryFn: () => getHasSplitGroup(requireUser(user).uid),
      subscribe: (onUpdate, onError) => subscribeToHasSplitGroup(uid, onUpdate, onError),
      enabled: !!user,
    },
    options,
  );
};
