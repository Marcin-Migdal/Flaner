import { useAuth } from "@flaner/shared/context";
import { useUserMutation } from "@flaner/shared/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { saveDashboardArrangement, type DashboardArrangement, type DashboardDoc } from "../../../../api/dashboards";
import { dashboardInvalidation, dashboardKeys } from "../../queryKeys";

type SaveVariables = {
  arrangement: DashboardArrangement;
  /** The user may be editing again by now, so `onShown` is not called */
  isRetry?: boolean;
};

type SaveDashboardOptions = {
  onShown: () => void;
  /** Not called when a newer save is on its way: that one replaces the rejected arrangement anyway */
  onRejected: (retry: () => void) => void;
};

/**
 * Saves the whole arrangement. Start shows it at once, without waiting for the server (`onShown`); an offline save is
 * sent by Firestore once the connection is back. After a rejected one the listener of an open Start brings back what is
 * really saved.
 */
export const useSaveDashboardMutation = ({ onShown, onRejected }: SaveDashboardOptions) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const uid = user?.uid ?? "";
  const queryKey = dashboardKeys.dashboard(uid);
  const mutationKey: [string] = ["saveDashboardArrangement"];

  const save = useUserMutation<void, SaveVariables>(
    {
      mutationKey,
      mutationFn: ({ arrangement }, signedIn) => saveDashboardArrangement(signedIn.uid, arrangement),
      meta: { skipErrorToast: true },
    },
    {
      // Paused by TanStack Query, an offline save would be lost with the tab; Firestore keeps it on the device
      networkMode: "always",
      onMutate: async ({ arrangement, isRetry }) => {
        // A dashboard that is still loading (a retry after leaving Start) comes with this save already in it
        if (queryClient.getQueryData(queryKey)) {
          // An answer that is still on its way would bring the previous arrangement back
          await queryClient.cancelQueries({ queryKey });
          queryClient.setQueryData<DashboardDoc>(queryKey, (saved) => saved && { ...saved, arrangement });
        }
        if (!isRetry) onShown();
      },
      onError: (_error, rejected) => {
        // Start is closed: the next opening must not draw the rejected arrangement first
        dashboardInvalidation.saveRejected(uid).forEach((key) => queryClient.removeQueries({ queryKey: key, type: "inactive" }));
        // Firestore sends saves in order, so a newer one is still pending here
        const latest = queryClient.getMutationCache().findAll({ mutationKey }).at(-1);
        if (latest?.state.variables !== rejected) return;
        onRejected(() => save.mutate({ arrangement: rejected.arrangement, isRetry: true }));
      },
    },
  );
  return save;
};
