import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { requireUser } from "@flaner/shared/hooks";
import { fetchHasTemplate } from "../../../../api/templates";
import { spoolerKeys } from "../../queryKeys";

/** `null` when that is not known (offline). */
export const useGetHasTemplateQuery = (options?: Omit<UseQueryOptions<boolean | null, Error>, "queryKey" | "queryFn">) => {
  const { user } = useAuth();

  return useQuery<boolean | null, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: spoolerKeys.hasTemplate(user?.uid ?? ""),
    queryFn: () => fetchHasTemplate(requireUser(user).uid),
    enabled: !!user,
    ...options,
  });
};
