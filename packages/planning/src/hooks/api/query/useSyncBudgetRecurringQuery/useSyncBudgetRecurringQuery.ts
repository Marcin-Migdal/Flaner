import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getBudgetAccounts,
  getBudgetRecurring,
  getBudgetTransactions,
  syncSharedRecurring,
  type BudgetRecurringSyncResult,
} from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation, budgetKeys } from "../../queryKeys";

/**
 * The shared-account recurring sync (#326, ADR 0003 §6): once per page load behind the Budget gate, in the background,
 * re-matches the viewer's own entries of the recurring transactions on shared accounts. Its inputs come through the
 * views' own query keys (accounts, recurring, per-month transactions), so a month is read at most once per page load.
 * After a write it refetches what changed. A failure shows nothing (no toast): the next page load runs it again.
 */
export const useSyncBudgetRecurringQuery = () => {
  const budget = useUnlockedBudget();
  const queryClient = useQueryClient();

  return useQuery<BudgetRecurringSyncResult, Error>({
    queryKey: budgetKeys.recurringSync(budget.uid),
    queryFn: async () => {
      try {
        const [accounts, data] = await Promise.all([
          queryClient.ensureQueryData({
            queryKey: budgetKeys.accounts(budget.uid),
            queryFn: () => getBudgetAccounts(budget),
          }),
          queryClient.ensureQueryData({
            queryKey: budgetKeys.recurring(budget.uid),
            queryFn: () => getBudgetRecurring(budget),
            gcTime: Infinity,
          }),
        ]);
        const result = await syncSharedRecurring(budget, {
          data,
          sharedAccountIds: accounts.filter(({ shared }) => shared).map(({ id }) => id),
          loadMonth: (month) =>
            queryClient.ensureQueryData({
              queryKey: budgetKeys.transactions(budget.uid, month),
              queryFn: () => getBudgetTransactions(budget, { from: month, to: month }),
              gcTime: Infinity,
            }),
        });
        if (result) {
          await Promise.all(
            budgetInvalidation
              .recurringSynced(budget, result.months)
              .map((queryKey) => queryClient.invalidateQueries({ queryKey })),
          );
        }
        return result;
      } catch (error) {
        // Never a toast: the next page load syncs again
        reportError(error);
        return null;
      }
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
};
