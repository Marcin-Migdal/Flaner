import { useAuth } from "@flaner/shared/context";
import { useUserMutation } from "@flaner/shared/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { saveDashboardArrangement, type DashboardArrangement, type DashboardDoc } from "../../../../api/dashboards";
import { dashboardInvalidation, dashboardKeys } from "../../queryKeys";

/**
 * Saves the whole arrangement. Start shows it at once, without waiting for the server (`onShown`); after a rejected
 * save it reads what is really saved.
 */
export const useSaveDashboardMutation = ({ onShown }: { onShown: () => void }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const uid = user?.uid ?? "";
  const queryKey = dashboardKeys.dashboard(uid);

  return useUserMutation<void, DashboardArrangement>(
    {
      mutationKey: ["saveDashboardArrangement"],
      mutationFn: (arrangement, signedIn) => saveDashboardArrangement(signedIn.uid, arrangement),
      meta: { errorMessageKey: "start.saveFailed" },
    },
    {
      onMutate: async (arrangement) => {
        // An answer that is still on its way would bring the previous arrangement back
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<DashboardDoc>(queryKey, (saved) => ({ ...saved, arrangement }));
        onShown();
      },
      onError: () => dashboardInvalidation.saveRejected(uid).forEach((key) => queryClient.invalidateQueries({ queryKey: key })),
    },
  );
};
