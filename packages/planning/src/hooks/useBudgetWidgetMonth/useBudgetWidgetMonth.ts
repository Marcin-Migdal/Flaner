import { useToday } from "@flaner/shared/hooks";
import { useQueryClient, type QueryMeta } from "@tanstack/react-query";
import { parseISO } from "date-fns";
import { useEffect, useMemo } from "react";
import { useUnlockedBudget } from "../../context/BudgetContext";
import { buildMonthLedger, monthOfDate } from "../../utils/monthLedger";
import { useGetBudgetAccountsQuery } from "../api/query/useGetBudgetAccountsQuery";
import { useGetBudgetProfileQuery } from "../api/query/useGetBudgetProfileQuery";
import { useGetBudgetTransactionsQuery } from "../api/query/useGetBudgetTransactionsQuery";
import { budgetKeys } from "../api/queryKeys";
import { usePlanningTranslations } from "../usePlanningTranslations";

/**
 * What every Budget widget on Start shows: the current calendar month, through the same queries as the Budget's pages.
 * `data` is undefined until all of it is there, and offline while the month is empty, which may only mean that it is not
 * saved on this device (`isOffline` of `WidgetProps`): the widget shows its skeleton. A failure with nothing to show is thrown to the widget's frame.
 * Use inside `BudgetWidget`, which passes the queries' `meta`.
 */
export const useBudgetWidgetMonth = (meta: QueryMeta, isOffline: boolean) => {
  const queryClient = useQueryClient();
  const { uid } = useUnlockedBudget();
  const { i18n } = usePlanningTranslations();
  const month = monthOfDate(useToday());
  const profile = useGetBudgetProfileQuery({ meta });
  const accounts = useGetBudgetAccountsQuery({ meta });
  const transactions = useGetBudgetTransactionsQuery(month, { meta });

  const isInDoubt = isOffline && transactions.data?.length === 0;
  // A month never goes stale by itself: without this, an empty answer given offline would be believed online as well
  useEffect(() => {
    if (isInDoubt) void queryClient.invalidateQueries({ queryKey: budgetKeys.transactions(uid, month), refetchType: "none" });
  }, [isInDoubt, queryClient, uid, month]);

  const data = useMemo(
    () =>
      profile.data &&
      accounts.data &&
      transactions.data && {
        mainCurrency: profile.data.mainCurrency,
        accounts: accounts.data,
        transactions: transactions.data,
        ledger: buildMonthLedger({ month, transactions: transactions.data, accounts: accounts.data }),
      },
    [month, profile.data, accounts.data, transactions.data],
  );

  const error = profile.error ?? accounts.error ?? transactions.error;
  if (!data && error) throw error;
  if (profile.data === null) throw new Error("The budget has no profile");

  /** "December" / "grudzień" */
  const monthName = new Intl.DateTimeFormat(i18n.language, { month: "long" }).format(parseISO(`${month}-01`));
  return { month, monthName, data: isInDoubt ? undefined : data };
};
