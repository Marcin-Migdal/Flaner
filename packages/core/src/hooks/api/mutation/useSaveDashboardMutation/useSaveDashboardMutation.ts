import { useAuth } from "@flaner/shared/context";
import { useUserMutation } from "@flaner/shared/hooks";
import { toast } from "@flaner/shared/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { saveDashboardArrangement, type DashboardArrangement, type DashboardDoc } from "../../../../api/dashboards";
import { dashboardInvalidation, dashboardKeys } from "../../queryKeys";

const FAILED_TOAST = "dashboard-save-failed";
/** With the message the rejected edit is gone, and it may come long after "Done" */
const FAILED_TOAST_MS = 10_000;

type SaveVariables = {
  arrangement: DashboardArrangement;
  /** From the message about a rejected save: the user may be editing again by now, so `onShown` is not called */
  isRetry?: boolean;
};

/**
 * Saves the whole arrangement. Start shows it at once, without waiting for the server (`onShown`); an offline save is
 * sent by Firestore once the connection is back. After a rejected one Start shows what is really saved, and a message
 * offers to try again.
 */
export const useSaveDashboardMutation = ({ onShown }: { onShown: () => void }) => {
  const { user } = useAuth();
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const uid = user?.uid ?? "";
  const queryKey = dashboardKeys.dashboard(uid);

  const save = useUserMutation<void, SaveVariables>(
    {
      mutationKey: ["saveDashboardArrangement"],
      mutationFn: ({ arrangement }, signedIn) => saveDashboardArrangement(signedIn.uid, arrangement),
      meta: { skipErrorToast: true },
    },
    {
      // Paused by TanStack Query, an offline save would be lost with the tab; Firestore keeps it on the device
      networkMode: "always",
      onMutate: async ({ arrangement, isRetry }) => {
        toast.dismiss(FAILED_TOAST);
        // An answer that is still on its way would bring the previous arrangement back
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<DashboardDoc>(queryKey, (saved) => saved && { ...saved, arrangement });
        if (!isRetry) onShown();
      },
      onError: (_error, { arrangement }) => {
        dashboardInvalidation.saveRejected(uid).forEach((key) => {
          // Start is closed: the next opening must not draw the rejected arrangement first
          queryClient.removeQueries({ queryKey: key, type: "inactive" });
          queryClient.invalidateQueries({ queryKey: key });
        });
        toast.failure(t("start.saveFailed"), {
          id: FAILED_TOAST,
          duration: FAILED_TOAST_MS,
          action: { label: t("start.retry"), onClick: () => save.mutate({ arrangement, isRetry: true }) },
        });
      },
    },
  );
  return save;
};
