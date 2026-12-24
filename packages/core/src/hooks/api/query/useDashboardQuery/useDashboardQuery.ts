import { reactQueryMeta } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { requireUser } from "@flaner/shared/hooks";
import { useQuery } from "@tanstack/react-query";
import { getDashboard, type DashboardDoc } from "../../../../api/dashboards";
import { dashboardKeys } from "../../queryKeys";

/** The user's saved dashboard. Without `arrangement` in it the user has never edited theirs. */
export const useDashboardQuery = () => {
  const { user } = useAuth();

  return useQuery<DashboardDoc, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: dashboardKeys.dashboard(user?.uid ?? ""),
    queryFn: () => getDashboard(requireUser(user).uid),
    enabled: !!user,
  });
};
