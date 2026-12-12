import { ConfirmationPopup, EmptyState, LoadingFallback } from "@flaner/ui-components";
import { Repeat, SearchX } from "lucide-react";
import { useState } from "react";
import type { BudgetRecurring } from "../../../../api/budget";
import { BudgetRecurringList } from "../../../../components/BudgetRecurringList";
import { BudgetRecurringSuggestions } from "../../../../components/BudgetRecurringSuggestions";
import { RecurringRuleDialog } from "../../../../components/RecurringRuleDialog";
import {
  useDeleteBudgetRecurringMutation,
  useDismissBudgetRecurringSuggestionMutation,
  useSetBudgetRecurringCategoryMutation,
  useSetBudgetRecurringExcludedMutation,
  useStopBudgetRecurringMutation,
} from "../../../../hooks/api/mutation";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetProfileQuery,
  useGetBudgetRecurringQuery,
} from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { useRecurringSyncPending } from "../../../../hooks/useRecurringSyncPending";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { useRecurringSuggestions } from "../../../../hooks/useRecurringSuggestions";
import type { RecurringSuggestion } from "../../../../utils/recurringSuggestions";
import { sortBudgetAccounts } from "../../../../utils/sortBudgetAccounts";
import {
  DEFAULT_TRANSACTION_FILTERS,
  hasActiveTransactionFilters,
  type TransactionFilters,
} from "../../../../utils/transactionFilters";
import { BudgetTransactionFilters } from "../BudgetTransactionFilters";

type PendingAction = { kind: "stop" | "delete" | "exclude"; recurring: BudgetRecurring };

/**
 * Transactions → Recurring (`#recurring`): the Recurring suggestions over the last 12 months (loaded only while this
 * tab is mounted, through Summary's per-month cache) and the list with Edit rule, Stop, Exclude / Include and Delete.
 */
export const BudgetRecurringTab = () => {
  const { t, i18n } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  const categories = useGetBudgetCategoriesQuery();
  const recurring = useGetBudgetRecurringQuery();
  const syncPendingAccountIds = useRecurringSyncPending();
  const { suggestions, isUnavailable: suggestionsUnavailable } = useRecurringSuggestions({ accounts: accounts.data });
  const [editing, setEditing] = useState<BudgetRecurring | null>(null);
  const [adding, setAdding] = useState<RecurringSuggestion | null>(null);
  const [isRuleDialogOpen, setIsRuleDialogOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  // Search and accounts only (the bar hides Categories and Type here); kept while the tab is open, not in the URL
  const [filters, setFilters] = useState<TransactionFilters>(DEFAULT_TRANSACTION_FILTERS);
  const search = filters.search.trim().toLowerCase();
  const matches = (accountId: string, payee: string) =>
    (filters.accountIds.length === 0 || filters.accountIds.includes(accountId)) &&
    (!search || payee.toLowerCase().includes(search));
  const { mutateAsync: stopRecurring, isPending: isStopping } = useStopBudgetRecurringMutation();
  const { mutateAsync: deleteRecurring, isPending: isDeleting } = useDeleteBudgetRecurringMutation();
  const { mutateAsync: setExcluded, isPending: isExcluding } = useSetBudgetRecurringExcludedMutation();
  const { mutateAsync: setCategory } = useSetBudgetRecurringCategoryMutation();
  const { mutateAsync: dismissSuggestion } = useDismissBudgetRecurringSuggestionMutation();

  const confirm = async (action: PendingAction) => {
    try {
      await (action.kind === "stop"
        ? stopRecurring(action.recurring)
        : action.kind === "exclude"
          ? setExcluded({ recurring: action.recurring, excluded: true })
          : deleteRecurring(action.recurring));
      setPending(null);
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void confirm(action),
          fallbackKey: action.kind === "delete" ? "toasts.budget.deleteError" : "toasts.budget.saveError",
        });
      }
    }
  };

  // Include changes no transaction, so it asks nothing
  const include = async (item: BudgetRecurring) => {
    try {
      await setExcluded({ recurring: item, excluded: false });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void include(item), fallbackKey: "toasts.budget.saveError" });
      }
    }
  };

  const changeCategory = async (item: BudgetRecurring, categoryId: string | null) => {
    try {
      await setCategory({ recurring: item, categoryId });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void changeCategory(item, categoryId), fallbackKey: "toasts.budget.saveError" });
      }
    }
  };

  const dismiss = async (suggestion: RecurringSuggestion) => {
    try {
      await dismissSuggestion({ accountId: suggestion.accountId, key: suggestion.key });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void dismiss(suggestion),
          fallbackKey: "toasts.budget.saveError",
        });
      }
    }
  };

  // Exclude names how many matched transactions go with it (all of them end up excluded)
  const describePending = ({ kind, recurring: item }: PendingAction) => {
    const count = kind === "exclude" ? Object.keys(item.occurrences).length : 0;
    return count > 0
      ? t("budget.recurring.excludeConfirm.descriptionMatched", { payee: item.payee, count })
      : t(`budget.recurring.${kind}Confirm.description`, { payee: item.payee });
  };

  if (recurring.isPending || profile.isPending || accounts.isPending || categories.isPending) return <LoadingFallback />;
  if (!recurring.data || !profile.data || !accounts.data || !categories.data) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }

  const shownRecurring = recurring.data.filter((item) => matches(item.accountId, item.payee));

  return (
    <>
      <BudgetTransactionFilters
        filters={filters}
        onChange={setFilters}
        accounts={sortBudgetAccounts(accounts.data, profile.data.mainAccountId, i18n.language)}
        categories={categories.data}
        withCategoryAndType={false}
      />

      {/* A history that failed (or waits offline) only hides the suggestions: the recurring list works without it */}
      {!suggestionsUnavailable && (
        <BudgetRecurringSuggestions
          suggestions={suggestions && suggestions.filter((suggestion) => matches(suggestion.accountId, suggestion.counterparty))}
          categories={categories.data}
          accounts={accounts.data}
          actionsDisabled={!isOnline}
          onAdd={(suggestion) => {
            setEditing(null);
            setAdding(suggestion);
            setIsRuleDialogOpen(true);
          }}
          onDismiss={(suggestion) => void dismiss(suggestion)}
        />
      )}

      {recurring.data.length > 0 && shownRecurring.length === 0 && hasActiveTransactionFilters(filters) ? (
        <EmptyState icon={<SearchX aria-hidden="true" />} title={t("budget.transactionFilters.noMatches")} />
      ) : recurring.data.length === 0 ? (
        <EmptyState
          icon={<Repeat aria-hidden="true" />}
          title={t("budget.recurring.empty.title")}
          description={t("budget.recurring.empty.description")}
        />
      ) : (
        <BudgetRecurringList
          recurring={shownRecurring}
          categories={categories.data}
          accounts={accounts.data}
          mainCurrency={profile.data.mainCurrency}
          actionsDisabled={!isOnline}
          syncPendingAccountIds={syncPendingAccountIds}
          onEditRule={(item) => {
            setAdding(null);
            setEditing(item);
            setIsRuleDialogOpen(true);
          }}
          onStop={(item) => setPending({ kind: "stop", recurring: item })}
          onDelete={(item) => setPending({ kind: "delete", recurring: item })}
          onCategoryChange={(item, categoryId) => void changeCategory(item, categoryId)}
          onSetExcluded={(item, excluded) =>
            excluded ? setPending({ kind: "exclude", recurring: item }) : void include(item)
          }
        />
      )}

      <RecurringRuleDialog
        open={isRuleDialogOpen}
        onOpenChange={setIsRuleDialogOpen}
        recurring={editing}
        suggestion={adding}
        account={accounts.data?.find(({ id }) => id === (editing ?? adding)?.accountId)}
        saveDisabled={!isOnline}
      />

      <ConfirmationPopup
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={pending ? t(`budget.recurring.${pending.kind}Confirm.title`) : ""}
        description={pending ? describePending(pending) : undefined}
        confirmLabel={pending ? t(`budget.recurring.${pending.kind}Confirm.confirm`) : ""}
        variant={pending?.kind === "delete" ? "destructive" : "primary"}
        isConfirming={isStopping || isDeleting || isExcluding}
        onConfirm={() => pending && void confirm(pending)}
      />
    </>
  );
};
