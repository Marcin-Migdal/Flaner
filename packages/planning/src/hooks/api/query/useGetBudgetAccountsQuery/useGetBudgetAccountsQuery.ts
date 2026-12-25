import { useQuery, type QueryMeta } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetAccounts, type BudgetAccount } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/** The unlocked budget's accounts, oldest first. Use behind the Budget gate. */
export const useGetBudgetAccountsQuery = (options?: { meta?: QueryMeta }) => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetAccount[], Error>({
    queryKey: budgetKeys.accounts(budget.uid),
    queryFn: () => getBudgetAccounts(budget),
    staleTime: Infinity,
    meta: options?.meta ?? reactQueryMeta.fetch,
  });
};
