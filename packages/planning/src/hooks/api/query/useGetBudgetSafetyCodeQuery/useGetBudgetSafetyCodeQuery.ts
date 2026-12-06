import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetSafetyCode } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/** The user's Safety code with another member or friend (`null`: a key cannot be read); fetched while `otherId` is set. */
export const useGetBudgetSafetyCodeQuery = (otherId: string | null) => {
  const budget = useUnlockedBudget();

  return useQuery<string | null, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.safetyCode(budget.uid, otherId ?? ""),
    queryFn: () => getBudgetSafetyCode(budget, otherId ?? ""),
    enabled: otherId !== null,
  });
};
