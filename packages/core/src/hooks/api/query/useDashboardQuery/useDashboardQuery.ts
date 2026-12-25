import { useAuth } from "@flaner/shared/context";
import { requireUser, useRealtimeQuery } from "@flaner/shared/hooks";
import { hashKey, useQueryClient } from "@tanstack/react-query";
import { FirebaseError } from "firebase/app";
import { getDashboard, getDashboardFromDevice, subscribeToDashboard, type DashboardArrangement, type DashboardDoc } from "../../../../api/dashboards";
import { dashboardKeys } from "../../queryKeys";

const NO_ANSWER_AFTER = 8000;

/** Arrangements read from this device that the server has not answered about yet */
const deviceCopies = new WeakSet<DashboardArrangement>();

const isSame = (a?: DashboardArrangement, b?: DashboardArrangement) => hashKey([a]) === hashKey([b]);

/** The server's answer; `undefined` without a connection or after 8 s. */
const askServer = async (uid: string): Promise<DashboardDoc | undefined> => {
  if (!navigator.onLine) return undefined;
  const settled = new AbortController();
  const noAnswer = new Promise<undefined>((resolve) => {
    const giveUp = () => resolve(undefined);
    const timer = window.setTimeout(giveUp, NO_ANSWER_AFTER);
    settled.signal.addEventListener("abort", () => window.clearTimeout(timer));
    window.addEventListener("offline", giveUp, { signal: settled.signal });
  });
  try {
    return await Promise.race([getDashboard(uid), noAnswer]);
  } catch (error) {
    // The browser thinks it is online, but the server is out of reach
    if (error instanceof FirebaseError && error.code === "unavailable") return undefined;
    throw error;
  } finally {
    settled.abort();
  }
};

const loadDashboard = async (uid: string): Promise<DashboardDoc> => {
  const answer = await askServer(uid);
  if (answer) return answer;
  const copy = await getDashboardFromDevice(uid);
  if (copy.arrangement) deviceCopies.add(copy.arrangement);
  return copy;
};

/**
 * The user's saved dashboard. Without `arrangement` in it the user has never edited theirs.
 *
 * It stays in memory for the whole session, and changes from other devices arrive while Start is open. The one answer
 * that has to wait is the first after this device's copy was shown: it applies when Start is opened again.
 */
export const useDashboardQuery = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const uid = user?.uid ?? "";
  const queryKey = dashboardKeys.dashboard(uid);
  const inMemory = () => queryClient.getQueryData<DashboardDoc>(queryKey)?.arrangement;

  return useRealtimeQuery<DashboardDoc>(
    {
      queryKey,
      queryFn: () => loadDashboard(requireUser(user).uid),
      subscribe: (onUpdate, onError) => {
        let late: { copy: DashboardArrangement; answer: DashboardDoc } | undefined;
        const unsubscribe = subscribeToDashboard(
          uid,
          (dashboard) => {
            const shown = inMemory();
            // The same arrangement once more: the connection came back again with nothing new
            const isRepeated = late && shown === late.copy && isSame(late.answer.arrangement, dashboard.arrangement);
            if (shown && (deviceCopies.delete(shown) || isRepeated)) late = { copy: shown, answer: dashboard };
            else onUpdate(dashboard);
          },
          onError,
        );
        return () => {
          unsubscribe();
          // Unless something newer took the copy's place, e.g. a save
          if (late && inMemory() === late.copy) queryClient.setQueryData(queryKey, late.answer);
        };
      },
      enabled: !!user,
    },
    {
      // Start shows the failure itself
      meta: { skipErrorToast: true },
      // Without a connection it answers from the device
      networkMode: "always",
      gcTime: Infinity,
    },
  );
};
