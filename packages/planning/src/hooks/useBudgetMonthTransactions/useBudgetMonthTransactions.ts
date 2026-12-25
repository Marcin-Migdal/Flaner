import { useQueryClient, type QueryMeta } from "@tanstack/react-query";
import { useEffect } from "react";
import type { BudgetMonth } from "../../api/budget";
import { useUnlockedBudget } from "../../context/BudgetContext";
import { useGetBudgetTransactionsQuery } from "../api/query/useGetBudgetTransactionsQuery";
import { budgetKeys } from "../api/queryKeys";

/** One month's transactions in a Budget widget. `isInDoubt`: an empty answer given offline, which may only mean "not saved on this device". */
export const useBudgetMonthTransactions = (month: BudgetMonth, meta: QueryMeta, isOffline: boolean) => {
  const queryClient = useQueryClient();
  const { uid } = useUnlockedBudget();
  const query = useGetBudgetTransactionsQuery(month, { meta });

  const isInDoubt = isOffline && query.data?.length === 0;
  // A month never goes stale by itself: without this, an empty answer given offline would be believed online as well
  useEffect(() => {
    if (isInDoubt) void queryClient.invalidateQueries({ queryKey: budgetKeys.transactions(uid, month), refetchType: "none" });
  }, [isInDoubt, queryClient, uid, month]);

  return { query, isInDoubt };
};
