import { useAuth } from "@flaner/shared/context";
import { useMoneyFormatter } from "@flaner/shared/hooks";
import { Button, ConfirmationPopup, EmptyState, IconTextField, Skeleton } from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { Receipt, RotateCcw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { AmountsByCurrency, Expense, SplitGroup } from "../../../../api/splits";
import { useDeleteExpenseMutation } from "../../../../hooks/api/mutation";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { addToCurrencyTotals } from "../../../../utils/splitBalances";
import { SplitsPanel } from "../SplitsPanel";
import {
  countActiveFilters,
  DEFAULT_EXPENSE_FILTERS,
  ExpenseFilterPopover,
  type ExpenseFilters,
} from "./components/ExpenseFilterPopover";
import { ExpenseRow } from "./components/ExpenseRow";
import { expensesTabStyles as styles } from "./ExpensesTab.styles";

const SKELETON_COUNT = 3;

type ExpenseMonth = {
  /** YYYY-MM */
  key: string;
  expenses: Expense[];
  total: AmountsByCurrency;
};

/** Newest first; each month with the sum of its expenses. */
const groupByMonth = (expenses: Expense[]): ExpenseMonth[] =>
  [...expenses]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .reduce<ExpenseMonth[]>((months, expense) => {
      const key = expense.date.slice(0, 7);
      let month = months.at(-1);
      if (month?.key !== key) {
        month = { key, expenses: [], total: {} };
        months.push(month);
      }
      month.expenses.push(expense);
      month.total = addToCurrencyTotals(month.total, expense.currency, expense.amount);
      return months;
    }, []);

const matchesFilters = (expense: Expense, query: string, filters: ExpenseFilters, currentUserId: string): boolean => {
  if (query && !expense.title.toLowerCase().includes(query)) return false;
  if (filters.category && expense.category !== filters.category) return false;
  if (filters.payerId && expense.paidBy !== filters.payerId) return false;
  if (filters.dateFrom && expense.date < filters.dateFrom) return false;
  if (filters.dateTo && expense.date > filters.dateTo) return false;

  const isPayer = expense.paidBy === currentUserId;
  if (filters.scope === "paid_by_me") return isPayer;
  if (filters.scope === "my_share") {
    return isPayer || expense.splits.some((split) => split.userId === currentUserId && split.amount > 0);
  }
  return true;
};

export type ExpensesTabProps = {
  group: SplitGroup;
  members: SplitGroupMember[];
  expenses: Expense[];
  isLoading: boolean;
  getMemberName: (userId: string) => string;
  onEditExpense: (expense: Expense) => void;
};

/** The group's expenses in one list, grouped by month, with a search and a filter in its header. */
export const ExpensesTab = ({ group, members, expenses, isLoading, getMemberName, onEditExpense }: ExpensesTabProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { user } = useAuth();
  const { formatList } = useMoneyFormatter();
  const currentUserId = user?.uid ?? "";
  const dateLocale = i18n.language?.startsWith("pl") ? pl : enUS;

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<ExpenseFilters>(DEFAULT_EXPENSE_FILTERS);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);
  const { mutateAsync: deleteExpense, isPending: isDeleting } = useDeleteExpenseMutation();

  const visibleExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();
    return expenses.filter((expense) => matchesFilters(expense, query, filters, currentUserId));
  }, [expenses, search, filters, currentUserId]);
  const months = useMemo(() => groupByMonth(visibleExpenses), [visibleExpenses]);

  const handleReset = () => {
    setSearch("");
    setFilters(DEFAULT_EXPENSE_FILTERS);
  };

  const handleConfirmDelete = async () => {
    if (!expenseToDelete) return;
    try {
      await deleteExpense(
        { groupId: group.id, expenseId: expenseToDelete.id },
        { onSuccess: () => setExpenseToDelete(null) },
      );
    } catch {
      // Handled by mutation's global onError toast
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className={styles.skeletons}>
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <Skeleton key={index} className={styles.skeleton} />
          ))}
        </div>
      );
    }

    if (expenses.length === 0) {
      return (
        <EmptyState
          icon={<Receipt aria-hidden="true" />}
          title={t("splits.expenses.emptyTitle")}
          description={t("splits.expenses.emptyDesc")}
        />
      );
    }

    if (visibleExpenses.length === 0) {
      return (
        <EmptyState
          icon={<Receipt aria-hidden="true" />}
          title={t("splits.filters.noFilteredResults")}
          action={
            <Button type="button" variant="outline" onClick={handleReset}>
              <RotateCcw aria-hidden="true" />
              {t("splits.filters.reset")}
            </Button>
          }
        />
      );
    }

    return months.map((month) => (
      <section key={month.key}>
        <h3 className={styles.monthHeader}>
          <span className={styles.monthLabel}>
            {format(parseISO(`${month.key}-01`), "LLLL yyyy", { locale: dateLocale })}
          </span>
          <span className={styles.monthTotal}>{formatList(month.total, group.defaultCurrency)}</span>
        </h3>
        <ul className={styles.rows}>
          {month.expenses.map((expense) => (
            <ExpenseRow
              key={expense.id}
              expense={expense}
              currentUserId={currentUserId}
              getMemberName={getMemberName}
              onEdit={() => onEditExpense(expense)}
              onDelete={() => setExpenseToDelete(expense)}
            />
          ))}
        </ul>
      </section>
    ));
  };

  return (
    <>
      <SplitsPanel
        title={t("splits.expenses.title", { count: visibleExpenses.length })}
        tools={
          expenses.length > 0 && (
            <div className={styles.tools}>
              <IconTextField
                isClearable
                size="lg"
                icon={<Search aria-hidden="true" className="size-4" />}
                placeholder={t("splits.expenses.search")}
                aria-label={t("splits.expenses.search")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onClear={() => setSearch("")}
                onClose={() => setSearch("")}
              />
              {countActiveFilters(filters) > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setFilters(DEFAULT_EXPENSE_FILTERS)}
                  title={t("splits.filters.clear")}
                  aria-label={t("splits.filters.clear")}
                >
                  <RotateCcw aria-hidden="true" />
                </Button>
              )}
              <ExpenseFilterPopover filters={filters} onApply={setFilters} members={members} />
            </div>
          )
        }
      >
        {renderContent()}
      </SplitsPanel>

      <ConfirmationPopup
        open={expenseToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setExpenseToDelete(null);
        }}
        title={t("splits.expenses.deleteTitle")}
        description={t("splits.expenses.deleteDesc", { title: expenseToDelete?.title })}
        confirmLabel={t("splits.actions.delete")}
        cancelLabel={t("splits.actions.cancel")}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        variant="destructive"
      />
    </>
  );
};
