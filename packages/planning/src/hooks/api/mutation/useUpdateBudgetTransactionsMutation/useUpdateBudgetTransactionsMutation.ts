import { replaceEqualDeep, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { useRef } from "react";
import { updateBudgetTransactions, type BudgetTransaction, type BudgetTransactionUpdate } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { budgetInvalidation, budgetKeys } from "../../queryKeys";

/** By `accountId/id`: what a transaction showed before an edit, and what the edit showed instead (for the rollback). */
type OptimisticEntries = Map<string, { previous: BudgetTransaction; optimistic: BudgetTransaction }>;

const keyOf = ({ accountId, id }: Pick<BudgetTransaction, "accountId" | "id">) => `${accountId}/${id}`;

/**
 * A category pick or confirmation (one row's chip, a bulk "Set category" or "Confirm"): shown before the write ends.
 * Other edits keep showing what is stored until the refetch (a typed payee or amount stays in its field meanwhile).
 */
const isCategoryPatch = ({ patch }: BudgetTransactionUpdate) =>
  Object.keys(patch).length > 0 && Object.keys(patch).every((key) => key === "categoryId" || key === "confirmed");

/**
 * Applies the category updates to one cached list. Untouched transactions (and a list with none of them) keep their
 * identity, so memoised rows skip the render.
 */
const showUpdates = (list: BudgetTransaction[], updates: BudgetTransactionUpdate[], shown: OptimisticEntries) => {
  let changed = false;
  const next = list.map((transaction) => {
    const update = updates.find(({ ref }) => keyOf(ref) === keyOf(transaction));
    if (!update) return transaction;
    changed = true;
    // The same merge the endpoint stores
    const optimistic: BudgetTransaction = { ...transaction, ...update.patch };
    shown.set(keyOf(transaction), { previous: transaction, optimistic });
    return optimistic;
  });
  return changed ? next : list;
};

/** Puts back the transactions that still show the failed edit; one edited again since keeps its newer values. */
const undoUpdates = (list: BudgetTransaction[], shown: OptimisticEntries) => {
  let changed = false;
  const next = list.map((transaction) => {
    const entry = shown.get(keyOf(transaction));
    // Compared by value: the cache copies what it is given (structural sharing)
    if (!entry || replaceEqualDeep(entry.optimistic, transaction) !== entry.optimistic) return transaction;
    changed = true;
    return entry.previous;
  });
  return changed ? next : list;
};

/**
 * Edits one or many transactions (inline edit, edit dialog, bulk set category / confirm); a new date or account
 * moves the transaction atomically; a set or changed category teaches a rule. A category change is shown at once and
 * rolled back when the write fails; other edits show after the refetch. No success toast: the list shows the change.
 * Errors are left to the caller.
 */
export const useUpdateBudgetTransactionsMutation = (
  options?: UseMutationOptions<BudgetTransaction[], Error, BudgetTransactionUpdate[]>,
) => {
  const budget = useUnlockedBudget();
  const queryClient = useQueryClient();
  const queryKey = budgetKeys.allTransactions(budget.uid);
  // Per call (keyed by its updates): concurrent edits roll back only their own transactions
  const optimisticByCall = useRef(new WeakMap<BudgetTransactionUpdate[], OptimisticEntries>());

  return useUserMutation<BudgetTransaction[], BudgetTransactionUpdate[]>(
    {
      mutationKey: ["updateBudgetTransactions"],
      mutationFn: (updates) => updateBudgetTransactions(budget, updates),
      invalidates: (user, updates) =>
        budgetInvalidation.transactionsEdited(
          user,
          updates.flatMap(({ ref, patch }) => [ref.date, patch.date ?? ref.date]),
        ),
      meta: { skipErrorToast: true },
    },
    {
      // Fails at once offline instead of waiting paused for the connection
      networkMode: "always",
      onMutate: async (updates) => {
        const categoryUpdates = updates.filter(isCategoryPatch);
        if (categoryUpdates.length === 0) return;
        // A refetch already on its way would bring back the old values
        await queryClient.cancelQueries({ queryKey });
        const shown: OptimisticEntries = new Map();
        queryClient.setQueriesData<BudgetTransaction[]>({ queryKey }, (list) => list && showUpdates(list, categoryUpdates, shown));
        optimisticByCall.current.set(updates, shown);
      },
      onError: (_error, updates) => {
        const shown = optimisticByCall.current.get(updates);
        if (!shown) return;
        queryClient.setQueriesData<BudgetTransaction[]>({ queryKey }, (list) => list && undoUpdates(list, shown));
        // A refetch that onMutate cancelled runs again (on success the invalidation does it); offline it keeps the data
        void queryClient.invalidateQueries({ queryKey });
      },
      ...options,
    },
  );
};
