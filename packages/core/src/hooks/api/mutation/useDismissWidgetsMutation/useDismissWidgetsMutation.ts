import { useAuth } from "@flaner/shared/context";
import { useUserMutation } from "@flaner/shared/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { dismissWidgets, type DashboardDoc } from "../../../../api/dashboards";
import { dashboardInvalidation, dashboardKeys } from "../../queryKeys";

/** Hides the announcements of new widgets for good, on all devices; here at once, without waiting for the server. */
export const useDismissWidgetsMutation = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const uid = user?.uid ?? "";

  return useUserMutation<void, string[]>(
    {
      mutationKey: ["dismissWidgets"],
      mutationFn: (ids, signedIn) => dismissWidgets(signedIn.uid, ids),
      meta: { errorMessageKey: "common:errors.dismissWidgets" },
    },
    {
      // Firestore keeps the write and sends it once the connection is back
      networkMode: "always",
      // No `cancelQueries`: an answer still on its way already includes writes this device has not sent yet
      onMutate: (ids) => {
        queryClient.setQueryData<DashboardDoc>(
          dashboardKeys.dashboard(uid),
          (saved) => saved && { ...saved, dismissedWidgets: [...(saved.dismissedWidgets ?? []), ...ids] },
        );
      },
      onError: () => dashboardInvalidation.saveRejected(uid).forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
    },
  );
};
