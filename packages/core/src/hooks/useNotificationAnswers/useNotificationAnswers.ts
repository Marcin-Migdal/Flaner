import type { NotificationAnswers } from "@flaner/shared/api";
import { useQuery } from "@tanstack/react-query";
import { loadNotificationAnswers } from "../../utils/loadNotificationTargets";
import { notificationKeys } from "../api/queryKeys";

/** Invitations answered in place (✕ / ✓), declared by the MFE that owns each type; empty until they load. */
export const useNotificationAnswers = (): NotificationAnswers => {
  const { data } = useQuery({
    queryKey: notificationKeys.answers(),
    queryFn: loadNotificationAnswers,
    staleTime: Infinity,
  });
  return data ?? {};
};
