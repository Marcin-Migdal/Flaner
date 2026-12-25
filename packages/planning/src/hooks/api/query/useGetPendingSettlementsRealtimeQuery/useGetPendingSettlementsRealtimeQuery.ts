import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getPendingSettlementsByPayer, subscribeToPendingSettlementsByPayer, type Settlement } from "../../../../api/splits";
import { splitKeys } from "../../queryKeys";

/** The settlements the user pays that their receivers have not confirmed yet, from all split groups. */
export const useGetPendingSettlementsRealtimeQuery = (options?: RealtimeQueryOptions<Settlement[]>) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useRealtimeQuery(
    {
      queryKey: splitKeys.pendingByPayer(uid),
      queryFn: () => getPendingSettlementsByPayer(requireUser(user).uid),
      subscribe: (onUpdate, onError) => subscribeToPendingSettlementsByPayer(uid, onUpdate, onError),
      enabled: !!user,
    },
    options,
  );
};
