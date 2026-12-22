import type { UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { leaveSchedulerEvent } from "../../../../api/events";

export const useLeaveEventMutation = (options?: UseMutationOptions<void, Error, string>) =>
  useUserMutation<void, string>(
    {
      mutationKey: ["leaveEvent"],
      mutationFn: (eventId, user) => leaveSchedulerEvent(eventId, user.uid),
      meta: {
        successMessageKey: "planning:toasts.events.leaveSuccess",
        errorMessageKey: "planning:toasts.events.leaveError",
      },
    },
    options,
  );

export default useLeaveEventMutation;
