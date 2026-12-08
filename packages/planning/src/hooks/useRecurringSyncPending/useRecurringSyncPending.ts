import { useIsFetching } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useUnlockedBudget } from "../../context/BudgetContext";
import { useGetBudgetAccountsQuery } from "../api/query";
import { budgetKeys } from "../api/queryKeys";

/** A sync shorter than this shows no spinner, so it does not flicker. */
export const RECURRING_SYNC_SPINNER_DELAY_MS = 300;

const NONE: ReadonlySet<string> = new Set();

/**
 * The shared accounts whose recurring statuses show a pending spinner: every shared account while the recurring sync
 * (#326) runs, once it has run for 300 ms; empty otherwise. Use behind the Budget gate.
 */
export const useRecurringSyncPending = (): ReadonlySet<string> => {
  const budget = useUnlockedBudget();
  const running = useIsFetching({ queryKey: budgetKeys.recurringSync(budget.uid) }) > 0;
  const { data: accounts } = useGetBudgetAccountsQuery();
  const [delayed, setDelayed] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setDelayed(true), RECURRING_SYNC_SPINNER_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setDelayed(false);
    };
  }, [running]);

  return useMemo(
    () =>
      running && delayed && accounts ? new Set(accounts.filter(({ shared }) => shared).map(({ id }) => id)) : NONE,
    [running, delayed, accounts],
  );
};
