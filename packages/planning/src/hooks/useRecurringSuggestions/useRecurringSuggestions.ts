import { format } from "date-fns";
import { useDeferredValue, useMemo } from "react";
import type { BudgetAccount } from "../../api/budget";
import { monthsEndingOn } from "../../utils/budgetSummary";
import {
  findRecurringSuggestions,
  type RecurringSuggestion,
  type RecurringSuggestionsInput,
} from "../../utils/recurringSuggestions";
import {
  useGetBudgetRecurringDismissedKeysQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsMonthsQuery,
} from "../api/query";

/** How many months of history (ending with the current one) Recurring suggestions are found in. */
const SUGGESTION_MONTHS = 12;

export type UseRecurringSuggestionsOptions = {
  accounts: BudgetAccount[] | undefined;
  /** Import preview: the file's rows that will be imported. */
  fileRows?: RecurringSuggestionsInput["fileRows"];
  /** `false` loads no history (and finds nothing) yet. */
  enabled?: boolean;
};

/**
 * The current Recurring suggestions over the last 12 months (through Summary's per-month cache), `null` while loading.
 * `isUnavailable`: the history failed or waits offline. Use behind the Budget gate.
 */
export const useRecurringSuggestions = ({ accounts, fileRows: currentFileRows, enabled = true }: UseRecurringSuggestionsOptions) => {
  // An import checkbox re-renders its row at once; the suggestions over 12 months follow in a deferred render
  const fileRows = useDeferredValue(currentFileRows);
  const recurring = useGetBudgetRecurringQuery();
  const dismissedKeys = useGetBudgetRecurringDismissedKeysQuery();
  const months = useMemo(
    () => (enabled ? monthsEndingOn(format(new Date(), "yyyy-MM"), SUGGESTION_MONTHS) : []),
    [enabled],
  );
  const history = useGetBudgetTransactionsMonthsQuery(months);

  const suggestions = useMemo<RecurringSuggestion[] | null>(
    () =>
      enabled && history.data && accounts && recurring.data && dismissedKeys.data
        ? findRecurringSuggestions({
            transactions: history.data,
            accounts,
            recurring: recurring.data,
            dismissedKeys: dismissedKeys.data,
            fileRows,
          })
        : null,
    [enabled, history.data, accounts, recurring.data, dismissedKeys.data, fileRows],
  );

  return { suggestions, isUnavailable: history.isError || history.isPaused };
};
