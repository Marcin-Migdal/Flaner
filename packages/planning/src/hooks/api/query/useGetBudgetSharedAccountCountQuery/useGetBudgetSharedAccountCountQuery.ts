import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@flaner/shared/context";
import { reactQueryMeta } from "@flaner/shared/constants";
import { requireUser } from "@flaner/shared/hooks";
import { countSharedBudgetAccounts } from "../../../../api/budget";
import { budgetKeys } from "../../queryKeys";

/** How many shared accounts a reset would leave; readable while the budget is locked (Reset budget from unlock). */
export const useGetBudgetSharedAccountCountQuery = () => {
  const { user } = useAuth();

  return useQuery<number, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.sharedAccountCount(user?.uid ?? ""),
    queryFn: () => countSharedBudgetAccounts(requireUser(user).uid),
    enabled: !!user,
  });
};
