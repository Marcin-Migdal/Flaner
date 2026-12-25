import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { requireUser } from "@flaner/shared/hooks";
import { fetchActiveSpools, type FilamentSpool } from "../../../../api/spools";
import { spoolerKeys } from "../../queryKeys";

export const useGetActiveSpoolsQuery = (options?: Omit<UseQueryOptions<FilamentSpool[], Error>, "queryKey" | "queryFn">) => {
  const { user } = useAuth();

  return useQuery<FilamentSpool[], Error>({
    meta: reactQueryMeta.fetch,
    queryKey: spoolerKeys.activeSpools(user?.uid ?? ""),
    queryFn: () => fetchActiveSpools(requireUser(user).uid),
    enabled: !!user,
    ...options,
  });
};
