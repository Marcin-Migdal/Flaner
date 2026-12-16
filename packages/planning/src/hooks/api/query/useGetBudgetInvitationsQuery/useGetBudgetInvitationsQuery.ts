import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { getBudgetInvitations, type BudgetReceivedInvitation } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";

/** The invitations the user received (Budget banner). Use behind the Budget gate. */
export const useGetBudgetInvitationsQuery = () => {
  const budget = useUnlockedBudget();

  return useQuery<BudgetReceivedInvitation[], Error>({
    meta: reactQueryMeta.fetch,
    queryKey: budgetKeys.invitations(budget.uid),
    queryFn: () => getBudgetInvitations(budget),
  });
};
