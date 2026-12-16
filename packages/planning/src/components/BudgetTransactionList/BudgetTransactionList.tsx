import { useIsMobile, useMoneyFormatter } from "@flaner/shared/hooks";
import { parseISO } from "date-fns";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import type { BudgetAccount, BudgetCategoryTree, BudgetTransaction, BudgetTransactionPatch } from "../../api/budget";
import { useLatest } from "../../hooks/useLatest";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import type { LedgerDay } from "../../utils/monthLedger";
import {
  TransactionRow,
  type SelectMode,
  type TransactionRowHandlers,
  type TransactionRowSlot,
} from "./components/TransactionRow";
import type { TransactionSplitActions } from "./types";
import { budgetTransactionListStyles as styles } from "./BudgetTransactionList.styles";

export type BudgetTransactionListProps = {
  /** Rows grouped by day, newest first (`groupTransactionsByDay` / `buildMonthLedger(...).days`). */
  days: LedgerDay[];
  categories: BudgetCategoryTree;
  accounts: BudgetAccount[];
  mainCurrency: string;
  /** Delete action in the expanded row. */
  onDelete?: (transaction: BudgetTransaction) => void;
  /** Split off, Link a refund, Exclude / Restore, Unlink in the expanded rows and the split-off rows. */
  splitActions?: TransactionSplitActions;
  /** Disables the row actions and inline edits (e.g. offline). */
  actionsDisabled?: boolean;
  /**
   * Saves an inline edit: on desktop payee, title and amount are fields in the row; on both the category picker
   * changes and confirms the category. Without it rows are read-only.
   */
  onUpdate?: (transaction: BudgetTransaction, patch: BudgetTransactionPatch) => void;
  /** Edit action in the expanded row (every field). */
  onEdit?: (transaction: BudgetTransaction) => void;
  /**
   * Selected transaction ids. With `onSelectionChange`, rows are selected by Ctrl / ⌘ + click (toggle),
   * Shift + click (range from the last toggled row) or a long-press on the phone; once any row is selected,
   * rows show a checkbox and a tap on the phone toggles the row.
   */
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  /** Each day's net beside its date (default); off in the import preview. */
  showDayNet?: boolean;
  /** Rows expand (chevron on desktop, tap on the phone) into their details and actions. */
  expandable?: boolean;
  /**
   * Content before a row's icon (e.g. the import preview's checkbox). This and the other row slots are components,
   * not render functions, so a row that did not change skips its render: pass one defined once (module level), which
   * reads anything beyond the transaction itself from context.
   */
  RowStart?: TransactionRowSlot;
  /** Content after a row's amounts (e.g. the import preview's status and edit action). */
  RowEnd?: TransactionRowSlot;
  /** A second line under a row, full width (e.g. the import preview's status on narrow screens). */
  RowFooter?: TransactionRowSlot;
  /** The categorization rule's suggestion for a row (`matchRule`), marked in its category picker. */
  suggestCategory?: (transaction: BudgetTransaction) => string | null;
  /** Greys a row out (e.g. a pending card hold in the import preview). */
  isRowMuted?: (transaction: BudgetTransaction) => boolean;
  /** Narrower row columns (the import preview). */
  compact?: boolean;
  /**
   * Days off screen skip their layout and paint (`content-visibility: auto`) until scrolled near. Import preview
   * only: on Transactions and Rules it made scrolling worse (#335).
   */
  skipOffscreenDays?: boolean;
  /** Rows still without an amount (import preview): an empty, outlined amount field. */
  isAmountMissing?: (transaction: BudgetTransaction) => boolean;
  /** A line under a row's amount. */
  AmountNote?: TransactionRowSlot;
  /** Ids of transactions matched to a recurring transaction: their rows show the recurring marker. */
  recurringIds?: ReadonlySet<string>;
  /** Make recurring action in the expanded row (not offered on a row that already belongs to one). */
  onMakeRecurring?: (transaction: BudgetTransaction) => void;
};

/** A skipped day's estimated height (`skipOffscreenDays`): the header and the compact rows of the import preview. */
const DAY_HEADER_PX = 26;
const COMPACT_ROW_PX = 59;
const dayHeight = (day: LedgerDay) => DAY_HEADER_PX + day.transactions.length * COMPACT_ROW_PX;

/** Rows in the first render: a tall screen shows 42. */
export const FIRST_ROWS = 45;

/** The first `FIRST_ROWS` rows of the days, the rest left out. */
const firstRowsOf = (days: LedgerDay[]) => {
  let left = FIRST_ROWS;
  return days.flatMap((day) => {
    if (left <= 0) return [];
    const transactions = day.transactions.slice(0, left);
    left -= transactions.length;
    return [{ ...day, transactions }];
  });
};

/**
 * The list's split actions as one stable object (rows are memoised): each calls the latest `splitActions` given. The
 * optional actions are there only when given, because their buttons show only then.
 */
const useStableSplitActions = (splitActions: TransactionSplitActions | undefined) => {
  const latest = useLatest(splitActions);
  const hasSplitActions = !!splitActions;
  const hasToggleExcluded = !!splitActions?.onToggleExcluded;
  const hasToggleSplitOffExcluded = !!splitActions?.onToggleSplitOffExcluded;
  const hasLinkRefund = !!splitActions?.onLinkRefund;
  const hasUnlinkRefund = !!splitActions?.onUnlinkRefund;

  return useMemo((): TransactionSplitActions | undefined => {
    if (!hasSplitActions) return undefined;
    // Rest arguments: an action gets exactly the arguments its caller gave
    return {
      onSplitOff: (...args) => latest.current?.onSplitOff(...args),
      onEditSplitOff: (...args) => latest.current?.onEditSplitOff(...args),
      onRemoveSplitOff: (...args) => latest.current?.onRemoveSplitOff(...args),
      onToggleExcluded: hasToggleExcluded ? (...args) => latest.current?.onToggleExcluded?.(...args) : undefined,
      onToggleSplitOffExcluded: hasToggleSplitOffExcluded
        ? (...args) => latest.current?.onToggleSplitOffExcluded?.(...args)
        : undefined,
      onLinkRefund: hasLinkRefund ? (...args) => latest.current?.onLinkRefund?.(...args) : undefined,
      onUnlinkRefund: hasUnlinkRefund ? (...args) => latest.current?.onUnlinkRefund?.(...args) : undefined,
    };
  }, [latest, hasSplitActions, hasToggleExcluded, hasToggleSplitOffExcluded, hasLinkRefund, hasUnlinkRefund]);
};

/**
 * The Budget's transaction rows grouped by day, each day with its net. Shared by Transactions and the import preview.
 * Rows are memoised: a change re-renders only the rows it touches. The first render shows the first `FIRST_ROWS`
 * rows; the rest follow in a deferred (interruptible) render right after, so every row ends up in the DOM.
 */
export const BudgetTransactionList = ({
  days: allDays,
  categories,
  accounts,
  mainCurrency,
  onDelete,
  splitActions,
  actionsDisabled,
  onUpdate,
  onEdit,
  selectedIds,
  onSelectionChange,
  showDayNet = true,
  expandable = false,
  RowStart,
  RowEnd,
  RowFooter,
  isRowMuted,
  compact,
  skipOffscreenDays = false,
  isAmountMissing,
  AmountNote,
  suggestCategory,
  recurringIds,
  onMakeRecurring,
}: BudgetTransactionListProps) => {
  const { i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const isMobile = useIsMobile();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const selectionAnchor = useRef<string | null>(null);
  // `false` only in the first render; the deferred render after it shows every row
  const showAll = useDeferredValue(true, false);
  const days = showAll ? allDays : firstRowsOf(allDays);

  const dayFormat = new Intl.DateTimeFormat(i18n.language, { weekday: "long", day: "numeric", month: "long" });
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const showAccount = accounts.length > 1;
  const selectable = !!selectedIds && !!onSelectionChange;
  const selectionMode = selectable && selectedIds.size > 0;

  const select = (id: string, mode: SelectMode) => {
    if (!selectedIds || !onSelectionChange) return;
    const next = new Set(selectedIds);
    const order = allDays.flatMap((day) => day.transactions.map((transaction) => transaction.id));
    const anchor = selectionAnchor.current ? order.indexOf(selectionAnchor.current) : -1;

    if (mode === "range" && anchor !== -1) {
      const target = order.indexOf(id);
      order.slice(Math.min(anchor, target), Math.max(anchor, target) + 1).forEach((rowId) => next.add(rowId));
    } else {
      if (next.has(id)) next.delete(id);
      else next.add(id);
      selectionAnchor.current = id;
    }
    onSelectionChange(next);
  };

  // Read by the stable handlers when a row calls them (always after a commit)
  const latest = useLatest({ select, selectionMode, onUpdate, onEdit, onDelete, onMakeRecurring });
  const handlers = useMemo<TransactionRowHandlers>(
    () => ({
      toggleExpanded: (id) => setExpandedId((current) => (current === id ? null : id)),
      select: (id, mode) => latest.current.select(id, mode),
      isSelectionMode: () => latest.current.selectionMode,
      update: (transaction, patch) => latest.current.onUpdate?.(transaction, patch),
      edit: (transaction) => latest.current.onEdit?.(transaction),
      delete: (transaction) => latest.current.onDelete?.(transaction),
      makeRecurring: (transaction) => latest.current.onMakeRecurring?.(transaction),
    }),
    [latest],
  );
  const stableSplitActions = useStableSplitActions(splitActions);

  return (
    <div className={styles.root}>
      {days.map((day) => (
        <section
          key={day.date}
          className={styles.day}
          aria-label={dayFormat.format(parseISO(day.date))}
          style={
            skipOffscreenDays
              ? // Until a day was rendered once (then its real height is kept): its header and compact rows
                { contentVisibility: "auto", containIntrinsicBlockSize: `auto ${dayHeight(day)}px` }
              : undefined
          }
        >
          <header className={styles.dayHeader}>
            <h3 className={styles.dayDate}>{dayFormat.format(parseISO(day.date))}</h3>
            {showDayNet && <span className={styles.dayNet}>{format(day.net, mainCurrency)}</span>}
          </header>

          <ul className={styles.rows}>
            {day.transactions.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                categories={categories}
                suggestedCategoryId={suggestCategory?.(transaction)}
                account={accountsById.get(transaction.accountId)}
                showAccount={showAccount}
                mainCurrency={mainCurrency}
                expanded={expandable && expandedId === transaction.id}
                expandable={expandable}
                selectable={selectable}
                selected={!!selectedIds?.has(transaction.id)}
                // Desktop rows read it at click time
                selectionMode={isMobile && selectionMode}
                handlers={handlers}
                editable={!!onUpdate}
                canEdit={!!onEdit}
                canDelete={!!onDelete}
                canMakeRecurring={!!onMakeRecurring && !recurringIds?.has(transaction.id)}
                splitActions={stableSplitActions}
                actionsDisabled={actionsDisabled}
                muted={!!isRowMuted?.(transaction)}
                compact={compact}
                amountMissing={!!isAmountMissing?.(transaction)}
                AmountNote={AmountNote}
                recurring={!!recurringIds?.has(transaction.id)}
                Start={RowStart}
                End={RowEnd}
                Footer={RowFooter}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
