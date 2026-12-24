import { useIsMobile } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import {
  Button,
  ConfirmationPopup,
  EmptyState,
  LoadingFallback,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { FileUp, Plus, Receipt, SearchX, Upload, WifiOff } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import type {
  BudgetMonth,
  BudgetTransaction,
  BudgetTransactionPatch,
  BudgetTransactionUpdate,
} from "../../api/budget";
import { BudgetMonthSwitcher } from "../../components/BudgetMonthSwitcher";
import { BudgetInvitationsBanner } from "../../components/BudgetInvitationsBanner";
import { LostMainAccountDialog } from "../../components/LostMainAccountDialog";
import { SharedAccountMarker } from "../../components/SharedAccountMarker";
import { BudgetOfflineBanner } from "../../components/BudgetOfflineBanner";
import { BudgetTransactionDialog } from "../../components/BudgetTransactionDialog";
import { BudgetTransactionList } from "../../components/BudgetTransactionList";
import { RecurringRuleDialog } from "../../components/RecurringRuleDialog";
import { StatementImportSheet } from "../../components/StatementImportSheet";
import {
  useDeleteBudgetTransactionMutation,
  useDeleteBudgetTransactionsMutation,
  useUpdateBudgetTransactionsMutation,
} from "../../hooks/api/mutation";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetAccountsWithTransactionsQuery,
  useGetBudgetCategoriesQuery,
  useGetBudgetProfileQuery,
  useGetBudgetRulesQuery,
  useGetBudgetRecurringQuery,
  useGetBudgetTransactionsQuery,
} from "../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../hooks/useBudgetWriteErrorToast";
import { useHashTab } from "../../hooks/useHashTab";
import { useIsOnline } from "../../hooks/useIsOnline";
import { useTransactionSplitActions } from "../../hooks/useTransactionSplitActions";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { sortBudgetAccounts } from "../../utils/sortBudgetAccounts";
import { cachedGuessCategory } from "../../utils/categorizationRules";
import { buildMonthLedger, groupTransactionsByDay, resolveTransactionCategory } from "../../utils/monthLedger";
import { recurringTransactionIds } from "../../utils/recurringTransactions";
import { categoryPatch } from "../../utils/transactionEdits";
import {
  DEFAULT_TRANSACTION_FILTERS,
  filterTransactions,
  hasActiveTransactionFilters,
  readTransactionFilters,
  writeTransactionFilters,
  type TransactionFilters,
} from "../../utils/transactionFilters";
import { BudgetBulkActions, BudgetMonthTotals, BudgetRecurringTab, BudgetTransactionFilters } from "./components";
import { budgetTransactionsViewStyles as styles } from "./BudgetTransactionsView.styles";

const TABS = ["transactions", "recurring"] as const;
/** Kept in links of an older `core` ("Add a transaction" on Start): never renamed */
const ADD_PARAM = "add";
const MONTH_PARAM = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * `/planning/budget/transactions?month=YYYY-MM`: tabs Transactions | Recurring (`#recurring`). The list filters live
 * in the URL too (`q`, `accounts`, `categories`, `direction`, `status`, `relevance`), so a link can open it filtered.
 * `add=1` opens the add form once: the view takes it out of the address, so a reload or going back does not reopen it.
 */
export const BudgetTransactionsView = () => {
  const { t, i18n } = usePlanningTranslations();
  const [tab, setTab] = useHashTab(TABS);
  const [searchParams, setSearchParams] = useSearchParams();
  const monthParam = searchParams.get("month") ?? "";
  const month: BudgetMonth = MONTH_PARAM.test(monthParam) ? monthParam : format(new Date(), "yyyy-MM");
  const isOnline = useIsOnline();
  const isMobile = useIsMobile();
  const showWriteError = useBudgetWriteErrorToast();

  const filters = readTransactionFilters(searchParams);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  // `null`: the dialog adds a transaction
  const [editing, setEditing] = useState<BudgetTransaction | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<BudgetTransaction | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  // Make recurring: the transaction the rule dialog starts from
  const [makingRecurring, setMakingRecurring] = useState<BudgetTransaction | null>(null);
  const [isRecurringOpen, setIsRecurringOpen] = useState(false);
  const { mutateAsync: deleteTransaction, isPending: isDeleting } = useDeleteBudgetTransactionMutation();
  const { mutateAsync: deleteTransactions, isPending: isBulkDeleting } = useDeleteBudgetTransactionsMutation();
  const { mutateAsync: updateTransactions, isPending: isUpdating } = useUpdateBudgetTransactionsMutation();

  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  // Onboarding copy only for a budget with no transactions in any month; while unknown, the month-only copy
  const isNewBudget = useGetBudgetAccountsWithTransactionsQuery(accounts.data).data?.length === 0;
  const categories = useGetBudgetCategoriesQuery();
  // Only marks suggestions in the pickers: the list renders without it
  const rules = useGetBudgetRulesQuery();
  const transactions = useGetBudgetTransactionsQuery(month);
  const { splitActions, dialogs: splitDialogs } = useTransactionSplitActions({
    accounts: accounts.data,
    categories: categories.data,
    saveDisabled: !isOnline,
  });
  // Asked for every row on every render: worked out once per row
  const suggestCategory = useMemo(
    () => (categories.data ? cachedGuessCategory(rules.data ?? [], categories.data) : undefined),
    [rules.data, categories.data],
  );
  const recurring = useGetBudgetRecurringQuery();
  const recurringIds = useMemo(() => recurringTransactionIds(recurring.data ?? []), [recurring.data]);

  const ledger = useMemo(
    () => buildMonthLedger({ month, transactions: transactions.data ?? [], accounts: accounts.data ?? [] }),
    [month, transactions.data, accounts.data],
  );
  // One month of rows: cheap enough to filter on every render
  const visible = categories.data
    ? filterTransactions(transactions.data ?? [], filters, { accounts: accounts.data ?? [], categories: categories.data })
    : [];
  const visibleDays = groupTransactionsByDay(visible, accounts.data ?? []);
  // Only rows still shown take part in a bulk action (a filter change can hide selected ones)
  const selected = visible.filter((transaction) => selectedIds.has(transaction.id));

  /** `clearFilters`: opens the month unfiltered (e.g. closing the import's Result step). */
  const setMonth = (next: BudgetMonth, { clearFilters = false } = {}) => {
    setSelectedIds(new Set());
    setSearchParams(
      (params) => {
        const updated = clearFilters ? writeTransactionFilters(params, DEFAULT_TRANSACTION_FILTERS) : params;
        updated.set("month", next);
        return updated;
      },
      { preventScrollReset: true },
    );
  };

  const setFilters = (next: TransactionFilters) =>
    setSearchParams((params) => writeTransactionFilters(params, next), { replace: true, preventScrollReset: true });

  const openDialog = (transaction: BudgetTransaction | null) => {
    setEditing(transaction);
    setIsDialogOpen(true);
  };

  const isAddRequested = searchParams.has(ADD_PARAM);
  const [wasAddRequested, setWasAddRequested] = useState(false);
  if (isAddRequested !== wasAddRequested) {
    setWasAddRequested(isAddRequested);
    if (isAddRequested) openDialog(null);
  }
  useEffect(() => {
    if (!isAddRequested) return;
    setSearchParams(
      (params) => {
        params.delete(ADD_PARAM);
        return params;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [isAddRequested, setSearchParams]);

  const update = async (updates: BudgetTransactionUpdate[], onDone?: () => void) => {
    try {
      await updateTransactions(updates);
      onDone?.();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void update(updates, onDone), fallbackKey: "toasts.budget.saveError" });
      }
      throw error;
    }
  };

  const updateOne = (transaction: BudgetTransaction, patch: BudgetTransactionPatch) =>
    // The toast already reported a failure; the inline field shows the stored value again after a refetch
    update([{ ref: transaction, patch }]).catch(() => undefined);

  const clearSelection = () => setSelectedIds(new Set());

  const bulkSetCategory = (categoryId: string | null) =>
    update(
      selected.map((transaction) => ({ ref: transaction, patch: categoryPatch(categoryId) })),
      clearSelection,
    );

  const bulkConfirm = () => {
    const tree = categories.data;
    if (!tree) return;
    // Only a set category can be confirmed; Uncategorized rows wait for one
    const toConfirm = selected.filter(
      (transaction) => !transaction.confirmed && resolveTransactionCategory(tree, transaction),
    );
    if (toConfirm.length === 0) {
      clearSelection();
      return;
    }
    void update(
      toConfirm.map((transaction) => ({ ref: transaction, patch: { confirmed: true } })),
      clearSelection,
    ).catch(() => undefined);
  };

  const bulkSetExcluded = (excluded: boolean) => {
    // A linked refund stays excluded until it is unlinked
    const toChange = selected.filter(
      (transaction) => transaction.excluded !== excluded && (excluded || !transaction.refundOf),
    );
    if (toChange.length === 0) return;
    void update(
      toChange.map((transaction) => ({ ref: transaction, patch: { excluded } })),
      clearSelection,
    ).catch(() => undefined);
  };

  const confirmBulkDelete = async () => {
    try {
      await deleteTransactions(selected);
      setIsBulkDeleteOpen(false);
      clearSelection();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void confirmBulkDelete(), fallbackKey: "toasts.budget.deleteError" });
      }
    }
  };

  const confirmDelete = async (transaction: BudgetTransaction) => {
    try {
      await deleteTransaction(transaction);
      setToDelete(null);
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void confirmDelete(transaction), fallbackKey: "toasts.budget.deleteError" });
      }
    }
  };

  const isLoading = profile.isPending || accounts.isPending || categories.isPending || transactions.isPending;
  const isError = profile.isError || accounts.isError || categories.isError || transactions.isError;

  // As the month switcher shows it ("listopad 2026"), for the empty month's title
  const monthLabel = new Intl.DateTimeFormat(i18n.language, { month: "long", year: "numeric" }).format(
    parseISO(`${month}-01`),
  );

  const renderTransactions = () => {
    // A month never opened before cannot load offline: its query waits paused for the connection
    if (transactions.isPending && transactions.fetchStatus === "paused") {
      return <EmptyState icon={<WifiOff aria-hidden="true" />} title={t("budget.offline.monthUnavailable")} />;
    }
    if (isLoading) return <LoadingFallback />;
    if (isError || !profile.data || !categories.data || !accounts.data) {
      return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
    }

    return (
      <>
        {/* Above the empty month too: a month with only excluded rows is empty, and Relevance → Excluded lists them */}
        <BudgetTransactionFilters
          filters={filters}
          onChange={setFilters}
          accounts={sortBudgetAccounts(accounts.data, profile.data.mainAccountId, i18n.language)}
          categories={categories.data}
          resultCount={visible.length}
          // Phone: the month shares the filters' row
          end={isMobile && <BudgetMonthSwitcher month={month} onChange={setMonth} layout="compact" />}
        />
        {ledger.days.length === 0 && visibleDays.length === 0 && !hasActiveTransactionFilters(filters) ? (
          <EmptyState
            variant="card"
            icon={<Receipt aria-hidden="true" />}
            title={t("budget.transactionsEmpty.title", { month: monthLabel })}
            description={t(
              isNewBudget ? "budget.transactionsEmpty.description" : "budget.transactionsEmpty.monthDescription",
            )}
            action={
              <div className={styles.emptyActions}>
                <Button variant="outline" disabled={!isOnline || !canAdd} onClick={() => setIsImportOpen(true)}>
                  <FileUp aria-hidden="true" />
                  {t("budget.transactionsEmpty.import")}
                </Button>
              </div>
            }
          />
        ) : (
          <>
            {selected.length > 0 && (
              <BudgetBulkActions
                selected={selected}
                categories={categories.data}
                onSetCategory={bulkSetCategory}
                onConfirm={bulkConfirm}
                onExclude={() => bulkSetExcluded(true)}
                onRestore={() => bulkSetExcluded(false)}
                onDelete={() => setIsBulkDeleteOpen(true)}
                onClear={clearSelection}
                disabled={!isOnline || isUpdating || isBulkDeleting}
              />
            )}
            {visibleDays.length === 0 ? (
              <EmptyState
                icon={<SearchX aria-hidden="true" />}
                title={t("budget.transactionFilters.noMatches")}
                action={
                  <Button variant="outline" onClick={() => setFilters(DEFAULT_TRANSACTION_FILTERS)}>
                    {t("budget.transactionFilters.clear")}
                  </Button>
                }
              />
            ) : (
              <BudgetTransactionList
                days={visibleDays}
                categories={categories.data}
                accounts={accounts.data}
                mainCurrency={profile.data.mainCurrency}
                onDelete={setToDelete}
                splitActions={splitActions}
                onEdit={openDialog}
                onUpdate={(transaction, patch) => void updateOne(transaction, patch)}
                recurringIds={recurringIds}
                onMakeRecurring={
                  recurring.data
                    ? (transaction) => {
                        setMakingRecurring(transaction);
                        setIsRecurringOpen(true);
                      }
                    : undefined
                }
                actionsDisabled={!isOnline}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                suggestCategory={suggestCategory}
                expandable
              />
            )}

          </>
        )}
      </>
    );
  };

  const canAdd = !!profile.data && !!accounts.data?.length && !!categories.data;
  // Without one, LostMainAccountDialog asks for a new main account first
  const hasMainAccount = !!accounts.data?.some(({ id }) => id === profile.data?.mainAccountId);

  return (
    <div className={styles.root}>
      <PageHeader
        className={styles.header}
        title={t("nav.budgetTransactions")}
        icon={<Receipt />}
        description={
          tab === "transactions" &&
          !isLoading &&
          profile.data && <BudgetMonthTotals totals={ledger.totals} mainCurrency={profile.data.mainCurrency} />
        }
        actions={
          <div className={styles.headerActions}>
            <Button variant="outline" className={styles.headerAction} disabled={!isOnline || !canAdd} onClick={() => setIsImportOpen(true)}>
              <Upload aria-hidden="true" />
              <span className={styles.headerActionLabel}>{t("budget.transactions.import")}</span>
            </Button>
            <Button variant="brand" className={styles.headerAction} disabled={!isOnline || !canAdd} onClick={() => openDialog(null)}>
              <Plus aria-hidden="true" />
              <span className={styles.headerActionLabel}>{t("budget.transactions.add")}</span>
            </Button>
          </div>
        }
      />

      {!isOnline && <BudgetOfflineBanner />}
      <BudgetInvitationsBanner />
      <LostMainAccountDialog />

      <Tabs value={tab} onValueChange={setTab}>
        {/* Tabs and the month share one row; the month only on the Transactions tab */}
        <div className={styles.tabsRow}>
          <TabsList className={styles.tabsList}>
            {TABS.map((value) => (
              <TabsTrigger key={value} value={value}>
                {t(`budget.transactions.tabs.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {tab === "transactions" && !isMobile && <BudgetMonthSwitcher month={month} onChange={setMonth} />}
        </div>
        <TabsContent value="transactions" className={cn(styles.tab, selected.length > 0 && styles.selecting)}>
          {renderTransactions()}
        </TabsContent>
        <TabsContent value="recurring" className={styles.tab}>
          <BudgetRecurringTab />
        </TabsContent>
      </Tabs>

      {profile.data && accounts.data && categories.data && (
        <BudgetTransactionDialog
          open={isDialogOpen && hasMainAccount}
          onOpenChange={setIsDialogOpen}
          transaction={editing}
          profile={profile.data}
          accounts={accounts.data}
          categories={categories.data}
          saveDisabled={!isOnline}
        />
      )}

      <RecurringRuleDialog
        open={isRecurringOpen}
        onOpenChange={setIsRecurringOpen}
        transaction={makingRecurring}
        account={accounts.data?.find(({ id }) => id === makingRecurring?.accountId)}
        saveDisabled={!isOnline}
      />

      {profile.data && accounts.data && categories.data && (
        <StatementImportSheet
          open={isImportOpen}
          onOpenChange={setIsImportOpen}
          profile={profile.data}
          accounts={accounts.data}
          categories={categories.data}
          onOpenMonth={(next) => {
            setIsImportOpen(false);
            setMonth(next, { clearFilters: true });
          }}
        />
      )}

      {splitDialogs}

      <ConfirmationPopup
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("budget.deleteTransaction.title")}
        description={
          toDelete && (
            // ConfirmationPopup's title takes text only: on a shared account the marker leads the description
            <span className={styles.deleteDescription}>
              <SharedAccountMarker account={accounts.data?.find(({ id }) => id === toDelete.accountId)}
                tip="delete"
                className={styles.deleteMarker}
              />
              {t("budget.deleteTransaction.description")}
            </span>
          )
        }
        confirmLabel={t("budget.deleteTransaction.confirm")}
        variant="destructive"
        isConfirming={isDeleting}
        onConfirm={() => toDelete && void confirmDelete(toDelete)}
      />

      <ConfirmationPopup
        open={isBulkDeleteOpen}
        onOpenChange={setIsBulkDeleteOpen}
        title={t("budget.bulkActions.deleteTitle", { count: selected.length })}
        description={t("budget.bulkActions.deleteDescription")}
        confirmLabel={t("budget.bulkActions.deleteConfirm")}
        variant="destructive"
        isConfirming={isBulkDeleting}
        onConfirm={() => void confirmBulkDelete()}
      />
    </div>
  );
};

export default BudgetTransactionsView;
