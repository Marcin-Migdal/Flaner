import { ConfirmationPopup, EmptyState, LoadingFallback } from "@flaner/ui-components";
import { format } from "date-fns";
import { Repeat } from "lucide-react";
import { useMemo, useState } from "react";
import type { BudgetRecurring } from "../../../../api/budget";
import { BudgetRecurringList } from "../../../../components/BudgetRecurringList";
import { BudgetRecurringSuggestions } from "../../../../components/BudgetRecurringSuggestions";
import { RecurringRuleDialog } from "../../../../components/RecurringRuleDialog";
import {
  useDeleteBudgetRecurringMutation,
  useDismissBudgetRecurringSuggestionMutation,
  useStopBudgetRecurringMutation,
} from "../../../../hooks/api/mutation";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetProfileQuery,
  useGetBudgetRecurringDismissedKeysQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsMonthsQuery,
} from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { monthsEndingOn } from "../../../../utils/budgetSummary";
import { findRecurringSuggestions, type RecurringSuggestion } from "../../../../utils/recurringSuggestions";

/** How many months of history (ending with the current one) Recurring suggestions are found in. */
const SUGGESTION_MONTHS = 12;

type PendingAction = { kind: "stop" | "delete"; recurring: BudgetRecurring };

/**
 * Transactions → Recurring (`#recurring`): the Recurring suggestions over the last 12 months (loaded only while this
 * tab is mounted, through Summary's per-month cache) and the list with Edit rule, Stop and Delete.
 */
export const BudgetRecurringTab = () => {
  const { t } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  const categories = useGetBudgetCategoriesQuery();
  const recurring = useGetBudgetRecurringQuery();
  const dismissedKeys = useGetBudgetRecurringDismissedKeysQuery();
  const months = useMemo(() => monthsEndingOn(format(new Date(), "yyyy-MM"), SUGGESTION_MONTHS), []);
  const history = useGetBudgetTransactionsMonthsQuery(months);
  const [editing, setEditing] = useState<BudgetRecurring | null>(null);
  const [adding, setAdding] = useState<RecurringSuggestion | null>(null);
  const [isRuleDialogOpen, setIsRuleDialogOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const { mutateAsync: stopRecurring, isPending: isStopping } = useStopBudgetRecurringMutation();
  const { mutateAsync: deleteRecurring, isPending: isDeleting } = useDeleteBudgetRecurringMutation();
  const { mutateAsync: dismissSuggestion } = useDismissBudgetRecurringSuggestionMutation();

  const confirm = async (action: PendingAction) => {
    try {
      await (action.kind === "stop" ? stopRecurring(action.recurring) : deleteRecurring(action.recurring));
      setPending(null);
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void confirm(action),
          fallbackKey: action.kind === "stop" ? "toasts.budget.saveError" : "toasts.budget.deleteError",
        });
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

  const suggestions = useMemo(
    () =>
      history.data && accounts.data && recurring.data && dismissedKeys.data
        ? findRecurringSuggestions({
            transactions: history.data,
            accounts: accounts.data,
            recurring: recurring.data,
            dismissedKeys: dismissedKeys.data,
          })
        : null,
    [history.data, accounts.data, recurring.data, dismissedKeys.data],
  );

  if (recurring.isPending || profile.isPending || accounts.isPending || categories.isPending) return <LoadingFallback />;
  if (!recurring.data || !profile.data || !accounts.data || !categories.data) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }

  return (
    <>
      {/* A history that failed (or waits offline) only hides the suggestions: the recurring list works without it */}
      {!history.isError && !history.isPaused && (
        <BudgetRecurringSuggestions
          suggestions={suggestions}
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

      {recurring.data.length === 0 ? (
        <EmptyState
          icon={<Repeat aria-hidden="true" />}
          title={t("budget.recurring.empty.title")}
          description={t("budget.recurring.empty.description")}
        />
      ) : (
        <BudgetRecurringList
          recurring={recurring.data}
          categories={categories.data}
          accounts={accounts.data}
          mainCurrency={profile.data.mainCurrency}
          actionsDisabled={!isOnline}
          onEditRule={(item) => {
            setAdding(null);
            setEditing(item);
            setIsRuleDialogOpen(true);
          }}
          onStop={(item) => setPending({ kind: "stop", recurring: item })}
          onDelete={(item) => setPending({ kind: "delete", recurring: item })}
        />
      )}

      <RecurringRuleDialog
        open={isRuleDialogOpen}
        onOpenChange={setIsRuleDialogOpen}
        recurring={editing}
        suggestion={adding}
        saveDisabled={!isOnline}
      />

      <ConfirmationPopup
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={pending ? t(`budget.recurring.${pending.kind}Confirm.title`) : ""}
        description={pending ? t(`budget.recurring.${pending.kind}Confirm.description`, { payee: pending.recurring.payee }) : undefined}
        confirmLabel={pending ? t(`budget.recurring.${pending.kind}Confirm.confirm`) : ""}
        variant={pending?.kind === "delete" ? "destructive" : "primary"}
        isConfirming={isStopping || isDeleting}
        onConfirm={() => pending && void confirm(pending)}
      />
    </>
  );
};
