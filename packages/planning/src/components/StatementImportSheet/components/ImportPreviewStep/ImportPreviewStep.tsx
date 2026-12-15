import { Badge, Button, ShadcnCheckbox, Tabs, TabsList, TabsTrigger } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { CheckCheck, ChevronLeft, PenLine, Repeat, Tags } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type {
  BudgetAccount,
  BudgetCategoryTree,
  BudgetTransaction,
  BudgetTransactionPatch,
  RepeatPattern,
} from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { useRepeatRuleText } from "../../../../hooks/useRepeatRuleText";
import { buildMonthLedger, monthOfDate } from "../../../../utils/monthLedger";
import type { ImportPreviewRow, ImportPreviewStatus, StatementErrorRow } from "../../../../utils/statementImport";
import { BudgetTransactionList, type TransactionSplitActions } from "../../../BudgetTransactionList";
import { ImportRecurringToggle } from "../ImportRecurringToggle";
import { importPreviewStepStyles as styles } from "./ImportPreviewStep.styles";

const FILTERS = ["all", "new", "noAmount", "duplicate", "error", "pending", "unselected"] as const;
type PreviewFilter = (typeof FILTERS)[number];

const isFilter = (value: string): value is PreviewFilter => FILTERS.some((filter) => filter === value);

const STATUS_BADGE = { new: "success", duplicate: "warning", pending: "neutral" } as const;

const CATEGORY_INPUT = 'input[role="combobox"]';

/** Focuses the control `step` places from `from`; `false` past either end. */
const focusBy = (controls: NodeListOf<HTMLElement>, from: HTMLElement, step: 1 | -1) => {
  const next = controls[[...controls].indexOf(from) + step];
  next?.focus();
  return !!next;
};

/**
 * Keyboard shortcuts of the rows: Tab goes from a category straight to the next row's (Shift + Tab: the previous), so
 * categories are set one after another; ← → reach the row's other fields and buttons (in a text field, from its ends).
 */
const onRowsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
  const { target, currentTarget, key } = event;
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || !(target instanceof HTMLElement)) return;
  const isCategory = target.matches(CATEGORY_INPUT);
  // An open category list has its own keys
  if (isCategory && target.getAttribute("aria-expanded") === "true") return;

  if (key === "Tab" && isCategory) {
    const categories = currentTarget.querySelectorAll<HTMLElement>(CATEGORY_INPUT);
    if (focusBy(categories, target, event.shiftKey ? -1 : 1)) event.preventDefault();
    return;
  }
  if ((key !== "ArrowLeft" && key !== "ArrowRight") || event.shiftKey) return;
  const step = key === "ArrowLeft" ? -1 : 1;
  if (target instanceof HTMLInputElement) {
    const { selectionStart, selectionEnd, value } = target;
    if (selectionStart !== selectionEnd || selectionStart !== (step === -1 ? 0 : value.length)) return;
  }
  const line = target.closest("li > div");
  if (line && focusBy(line.querySelectorAll(":is(input, button):not(:disabled)"), target, step)) event.preventDefault();
};

export type ImportPreviewStepProps = {
  /** Newest first. */
  rows: ImportPreviewRow[];
  errors: StatementErrorRow[];
  /** Ids of the rows checked for import. */
  selected: Set<string>;
  categories: BudgetCategoryTree;
  accounts: BudgetAccount[];
  mainCurrency: string;
  onToggle: (transactionId: string, checked: boolean) => void;
  /** Rows carrying the Recurring? toggle (the newest file row of a Recurring suggestion) and their guessed rule. */
  recurringPatterns: ReadonlyMap<string, RepeatPattern>;
  /** Ids of the rows toggled Recurring?. */
  recurringOn: Set<string>;
  onToggleRecurring: (transactionId: string, on: boolean) => void;
  /** Saves an in-place edit of a row (category, payee, title, amount). */
  onUpdate: (transactionId: string, patch: BudgetTransactionPatch) => void;
  /** Split off, edit and remove a row's parts (kept on the row until Import). */
  splitActions: TransactionSplitActions;
  /** The categorization rule's suggestion for a row, marked in its category picker. */
  suggestCategory: (transaction: BudgetTransaction) => string | null;
  onSetCategory: () => void;
  /** Confirms the guessed (unconfirmed) category of every checked row. */
  onConfirmCategories: () => void;
  onBack: () => void;
  onImport: () => void;
  isImporting: boolean;
  importDisabled: boolean;
};

/**
 * Import wizard, Preview step: the whole file in the shared transaction list, grouped by month, with a checkbox and
 * status per row, status filters with counts, in-place row edits and Set category as the only bulk action.
 */
export const ImportPreviewStep = ({
  rows,
  errors,
  selected,
  categories,
  accounts,
  mainCurrency,
  onToggle,
  recurringPatterns,
  recurringOn,
  onToggleRecurring,
  onUpdate,
  splitActions,
  suggestCategory,
  onSetCategory,
  onConfirmCategories,
  onBack,
  onImport,
  isImporting,
  importDisabled,
}: ImportPreviewStepProps) => {
  const { t, i18n } = usePlanningTranslations();
  const [filter, setFilter] = useState<PreviewFilter>("all");
  const describeRule = useRepeatRuleText();
  const monthsRef = useRef<HTMLDivElement>(null);

  // The keyboard starts at the first category
  useEffect(() => monthsRef.current?.querySelector<HTMLElement>(CATEGORY_INPUT)?.focus(), []);

  const rowsById = useMemo(() => new Map(rows.map((row) => [row.transaction.id, row])), [rows]);
  // A row without an amount can be checked once one is typed in
  const isSelectable = (row: ImportPreviewRow) => row.status !== "pending" && row.transaction.amount > 0;
  const needsAmount = (row: ImportPreviewRow | undefined) => !!row?.amountMissing && row.transaction.amount === 0;
  const isUnselected = (row: ImportPreviewRow) => isSelectable(row) && !selected.has(row.transaction.id);
  const countOf = (status: ImportPreviewStatus) => rows.filter((row) => row.status === status).length;

  const counts: Record<PreviewFilter, number> = {
    all: rows.length + errors.length,
    new: countOf("new"),
    duplicate: countOf("duplicate"),
    error: errors.length,
    pending: countOf("pending"),
    // Every row the file gave no amount, typed in or not, so a row stays in view while its amount is entered
    noAmount: rows.filter((row) => row.amountMissing).length,
    unselected: rows.filter(isUnselected).length,
  };

  const visibleRows = rows.filter((row) => {
    if (filter === "all") return true;
    if (filter === "unselected") return isUnselected(row);
    if (filter === "noAmount") return !!row.amountMissing;
    return row.status === filter;
  });
  const showErrors = (filter === "all" || filter === "error") && errors.length > 0;

  // Months newest first; within a month the list groups by day
  const months = [...new Set(visibleRows.map((row) => monthOfDate(row.transaction.date)))];
  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: "long", year: "numeric" });
  // Phones show the status and edit action on a second line (`rowFooter`), so the payee keeps its width
  const renderStatus = (transaction: BudgetTransaction, className: string) => {
    const row = rowsById.get(transaction.id);
    if (!row) return null;
    const pattern = recurringPatterns.get(transaction.id);
    return (
      <span className={className}>
        {pattern && (
          <ImportRecurringToggle
            rule={describeRule({ pattern, start: transaction.date, end: { type: "never" } })}
            pressed={recurringOn.has(transaction.id)}
            onPressedChange={(on) => onToggleRecurring(transaction.id, on)}
          />
        )}
        {needsAmount(row) ? (
          <Badge variant="warning">
            <PenLine aria-hidden="true" />
            {t("budget.import.preview.status.noAmount")}
          </Badge>
        ) : (
          <Badge variant={STATUS_BADGE[row.status]}>{t(`budget.import.preview.status.${row.status}`)}</Badge>
        )}
      </span>
    );
  };

  const selectedCount = rows.filter((row) => isSelectable(row) && selected.has(row.transaction.id)).length;
  // Checked rows whose category is a rule's guess, not confirmed yet
  const unconfirmedCount = rows.filter(
    (row) => isSelectable(row) && selected.has(row.transaction.id) && !!row.transaction.categoryId && !row.transaction.confirmed,
  ).length;

  return (
    <div className={styles.root}>
      <Tabs value={filter} onValueChange={(value) => isFilter(value) && setFilter(value)} className={styles.filters}>
        <TabsList aria-label={t("budget.import.preview.filtersLabel")}>
          {/* Without an amount: only when the file has such rows */}
          {FILTERS.filter((value) => value !== "noAmount" || counts.noAmount > 0).map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`budget.import.preview.filters.${value}`)}
              <span className={styles.filterCount}>{counts[value]}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className={styles.toolbar}>
        <span>
          {t("budget.import.preview.hint")}{" "}
          <span className={styles.keyboardHint}>{t("budget.import.preview.keyboardHint")}</span>
        </span>
        <span className={styles.toolbarActions}>
          <Button variant="outline" size="sm" onClick={onConfirmCategories} disabled={unconfirmedCount === 0}>
            <CheckCheck aria-hidden="true" />
            {t("budget.import.preview.confirmCategories", { count: unconfirmedCount })}
          </Button>
          <Button variant="outline" size="sm" onClick={onSetCategory} disabled={selectedCount === 0}>
            <Tags aria-hidden="true" />
            {t("budget.import.preview.setCategory")}
          </Button>
        </span>
      </div>

      {showErrors && (
        <section className={styles.errors} aria-label={t("budget.import.preview.errorsHeading")}>
          <h3 className={styles.errorsHeading}>{t("budget.import.preview.errorsHeading")}</h3>
          <ul className={styles.errorList}>
            {errors.map((error) => (
              <li key={error.rowNumber} className={styles.errorRow}>
                <span className={styles.errorText}>
                  {t("budget.import.preview.errorRow", {
                    row: error.rowNumber,
                    reason: t(`budget.import.rowErrors.${error.reason}`),
                  })}
                </span>
                <Badge variant="danger">{t("budget.import.preview.status.error")}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Shortcuts between the rows' own controls, which handle every other key themselves */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div ref={monthsRef} className={styles.months} onKeyDown={onRowsKeyDown}>
        {months.map((month) => {
          const monthLabel = monthFormat.format(parseISO(`${month}-01`));
          return (
            <section key={month} className={styles.month} aria-label={monthLabel}>
              <div className={styles.monthHeader}>
                <h3 className={styles.monthHeading}>{monthLabel}</h3>
                {/* What the month holds, by status: "New: 5 · Duplicates: 2 · Pending: 3" */}
                <span className={styles.monthMeta}>
                  {(["new", "duplicate", "pending"] as const)
                    .map((status) => [status, rows.filter((row) => row.status === status && monthOfDate(row.transaction.date) === month).length] as const)
                    .filter(([, count]) => count > 0)
                    .map(([status, count]) => `${t(`budget.import.preview.filters.${status}`)}: ${count}`)
                    .join(" · ")}
                </span>
              </div>
              <BudgetTransactionList
                days={
                  buildMonthLedger({
                    month,
                    // The ledger lists a day's rows last-added first; reversing keeps the file's order
                    transactions: visibleRows.map((row) => row.transaction).reverse(),
                    accounts: [],
                  }).days
                }
                categories={categories}
                accounts={accounts}
                mainCurrency={mainCurrency}
                showDayNet={false}
                onUpdate={(transaction, patch) => onUpdate(transaction.id, patch)}
                splitActions={splitActions}
                // A row opens to show its split-off parts
                expandable
                suggestCategory={suggestCategory}
                compact
                isAmountMissing={(transaction) => needsAmount(rowsById.get(transaction.id))}
                renderAmountNote={(transaction) =>
                  rowsById.get(transaction.id)?.amountFromRecurring && (
                    <span className={styles.amountNote} title={t("budget.import.preview.fromRecurringHint")}>
                      <Repeat aria-hidden="true" />
                      {t("budget.import.preview.fromRecurring")}
                    </span>
                  )
                }
                isRowMuted={(transaction) => rowsById.get(transaction.id)?.status === "pending"}
                renderRowStart={(transaction) => {
                  const row = rowsById.get(transaction.id);
                  return (
                    <ShadcnCheckbox
                      className={styles.checkbox}
                      checked={!!row && isSelectable(row) && selected.has(transaction.id)}
                      disabled={!row || !isSelectable(row)}
                      aria-label={t("budget.import.preview.select", { payee: transaction.payee })}
                      onCheckedChange={(checked) => onToggle(transaction.id, checked === true)}
                    />
                  );
                }}
                renderRowEnd={(transaction) => renderStatus(transaction, styles.rowEnd)}
                renderRowFooter={(transaction) => renderStatus(transaction, styles.rowFooter)}
              />
            </section>
          );
        })}

      </div>

      {!showErrors && months.length === 0 && <p className={styles.empty}>{t("budget.import.preview.empty")}</p>}

      <div className={styles.footer}>
        <Button type="button" variant="outline" onClick={onBack} disabled={isImporting}>
          <ChevronLeft aria-hidden="true" />
          {t("budget.import.back")}
        </Button>
        <span className={styles.footerSummary}>
          {t("budget.import.preview.willImport", { count: selectedCount, total: rows.length })}
        </span>
        <Button
          type="button"
          variant="brand"
          onClick={onImport}
          isBusy={isImporting}
          disabled={importDisabled || selectedCount === 0}
        >
          {t("budget.import.preview.import", { count: selectedCount })}
        </Button>
      </div>
    </div>
  );
};
