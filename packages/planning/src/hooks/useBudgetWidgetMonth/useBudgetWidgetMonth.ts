import { useToday } from "@flaner/shared/hooks";
import type { QueryMeta } from "@tanstack/react-query";
import { parseISO } from "date-fns";
import { useMemo } from "react";
import { buildMonthLedger, monthOfDate } from "../../utils/monthLedger";
import { useGetBudgetAccountsQuery } from "../api/query/useGetBudgetAccountsQuery";
import { useGetBudgetProfileQuery } from "../api/query/useGetBudgetProfileQuery";
import { useBudgetMonthTransactions } from "../useBudgetMonthTransactions";
import { usePlanningTranslations } from "../usePlanningTranslations";

/**
 * What every Budget widget on Start shows: the current calendar month, through the same queries as the Budget's pages.
 * `data` is undefined until all of it is there, and offline while the month is empty, which may only mean that it is not
 * saved on this device (`isOffline` of `WidgetProps`): the widget shows its skeleton. A failure with nothing to show is thrown to the widget's frame.
 * Use inside `BudgetWidget`, which passes the queries' `meta`.
 */
export const useBudgetWidgetMonth = (meta: QueryMeta, isOffline: boolean) => {
  const { i18n } = usePlanningTranslations();
  const month = monthOfDate(useToday());
  const profile = useGetBudgetProfileQuery({ meta });
  const accounts = useGetBudgetAccountsQuery({ meta });
  const { query: transactions, isInDoubt } = useBudgetMonthTransactions(month, meta, isOffline);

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
