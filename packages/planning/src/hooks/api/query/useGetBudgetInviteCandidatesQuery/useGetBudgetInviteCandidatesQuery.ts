import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetInviteCandidates, type BudgetInviteCandidate } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/** The friends the invite dialog offers, with why each cannot be invited; fetched fresh while `accountId` is set. */
export const useGetBudgetInviteCandidatesQuery = (accountId: string | null) => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetInviteCandidate[], Error>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.inviteCandidates(budget.uid, accountId ?? ""),
    queryFn: () => getBudgetInviteCandidates(budget, accountId ?? ""),
    enabled: accountId !== null,
    staleTime: 0,
    gcTime: 0,
  });
};
