import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetAccountMembers, type BudgetAccountMembers } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/** The account's members and pending invitations (Members panel); fetched while `accountId` is set. */
export const useGetBudgetAccountMembersQuery = (accountId: string | null) => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetAccountMembers, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.accountMembers(budget.uid, accountId ?? ""),
    queryFn: () => getBudgetAccountMembers(budget, accountId ?? ""),
    enabled: accountId !== null,
  });
};
