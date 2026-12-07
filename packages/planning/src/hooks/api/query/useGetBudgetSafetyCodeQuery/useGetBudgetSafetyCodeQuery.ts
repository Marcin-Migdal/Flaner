import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetSafetyCode, type BudgetSafetyCode } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/**
 * The user's Safety code with another member or friend (`null`: a key cannot be read). Not kept once unused, so a
 * dialog never shows the code of a key the friend has since replaced.
 */
export const useGetBudgetSafetyCodeQuery = (otherId: string) => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetSafetyCode | null, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.safetyCode(budget.uid, otherId),
    queryFn: () => getBudgetSafetyCode(budget, otherId),
    gcTime: 0,
  });
};
