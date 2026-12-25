import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery, type RealtimeQueryOptions } from "@flaner/shared/hooks";
import { getPendingSettlementsByReceiver, subscribeToPendingSettlementsByReceiver, type Settlement } from "../../../../api/splits";
import { splitKeys } from "../../queryKeys";

/** The settlements the user has to confirm as their receiver, from all split groups. */
export const useGetSettlementsToConfirmRealtimeQuery = (options?: RealtimeQueryOptions<Settlement[]>) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useRealtimeQuery(
    {
      queryKey: splitKeys.pendingByReceiver(uid),
      queryFn: () => getPendingSettlementsByReceiver(requireUser(user).uid),
      subscribe: (onUpdate, onError) => subscribeToPendingSettlementsByReceiver(uid, onUpdate, onError),
      enabled: !!user,
    },
    options,
  );
};
