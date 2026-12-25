import { useQuery, type QueryMeta } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetPlan, type BudgetMonth, type BudgetPlan } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/** The month's plan (`null` while it has none). Cached like the month's transactions. Use behind the Budget gate. */
export const useGetBudgetPlanQuery = (month: BudgetMonth, options?: { meta?: QueryMeta }) => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetPlan | null, Error>({
    queryKey: budgetKeys.plan(budget.uid, month),
    queryFn: () => getBudgetPlan(budget, month),
    staleTime: Infinity,
    meta: options?.meta ?? reactQueryMeta.fetch,
    gcTime: Infinity,
  });
};
