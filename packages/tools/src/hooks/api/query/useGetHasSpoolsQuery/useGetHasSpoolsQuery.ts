import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { requireUser } from "@flaner/shared/hooks";
import { fetchHasSpools } from "../../../../api/spools";
import { spoolerKeys } from "../../queryKeys";

export const useGetHasSpoolsQuery = (options?: Omit<UseQueryOptions<boolean, Error>, "queryKey" | "queryFn">) => {
  const { user } = useAuth();

  return useQuery<boolean, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: spoolerKeys.hasSpools(user?.uid ?? ""),
    queryFn: () => fetchHasSpools(requireUser(user).uid),
    enabled: !!user,
    ...options,
  });
};
