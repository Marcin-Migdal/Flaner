import { useIsMobile, useMoneyFormatter } from "@flaner/shared/hooks";
import { cn, fromMinorUnits, toMinorUnits } from "@flaner/shared/utils";
import { Badge, Button, ShadcnCheckbox } from "@flaner/ui-components";
import { ChevronDown, CircleHelp, Repeat, Split } from "lucide-react";
import { memo, useRef, type ComponentType, type KeyboardEvent, type MouseEvent } from "react";
import type { BudgetAccount, BudgetCategoryTree, BudgetTransaction, BudgetTransactionPatch } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../../../utils/budgetCategoryIcons";
import { resolveTransactionCategory, signedAmount } from "../../../../utils/monthLedger";
import { splitRest } from "../../../../utils/splitOffs";
import { amountPatch, categoryPatch } from "../../../../utils/transactionEdits";
import { CategoryPicker } from "../../../CategoryPicker";
import { InlineEdit } from "../../../InlineEdit";
import { OverflowTooltip } from "../../../OverflowTooltip";
import { SharedAccountMarker } from "../../../SharedAccountMarker";
import type { TransactionSplitActions } from "../../types";
import { SplitOffRow } from "../SplitOffRow";
import { TransactionDetails } from "../TransactionDetails";
import { transactionRowStyles as styles } from "./TransactionRow.styles";

const LONG_PRESS_MS = 500;

export type SelectMode = "toggle" | "range";

/**
 * The list's actions for its rows: one stable object, so a list render re-renders only the rows whose own props
 * changed. Each reads the list's latest props when called.
 */
export type TransactionRowHandlers = {
  toggleExpanded: (transactionId: string) => void;
  select: (transactionId: string, mode: SelectMode) => void;
  /** Whether some row is selected, read at click time (Shift + click extends a selection only then). */
  isSelectionMode: () => boolean;
  update: (transaction: BudgetTransaction, patch: BudgetTransactionPatch) => void;
  edit: (transaction: BudgetTransaction) => void;
  delete: (transaction: BudgetTransaction) => void;
  makeRecurring: (transaction: BudgetTransaction) => void;
};

/** A row slot (e.g. the import preview's checkbox): a component, so a row that did not change skips it too. */
export type TransactionRowSlot = ComponentType<{ transaction: BudgetTransaction }>;

export type TransactionRowProps = {
  transaction: BudgetTransaction;
  categories: BudgetCategoryTree;
  /** The categorization rule's suggestion, marked in the category picker. */
  suggestedCategoryId?: string | null;
  /** The transaction's account: its name, and the Users marker when it is shared. */
  account: BudgetAccount | undefined;
  showAccount: boolean;
  mainCurrency: string;
  expanded: boolean;
  /** Without it the row does not expand. */
  expandable: boolean;
  /** Rows can be selected (Ctrl / Shift click, long-press on the phone). */
  selectable: boolean;
  selected: boolean;
  /**
   * Phone only: some row is selected, so rows show a checkbox and a tap selects instead of expanding. Desktop rows
   * read it at click time (`handlers.isSelectionMode`), so starting a selection does not re-render every row.
   */
  selectionMode: boolean;
  handlers: TransactionRowHandlers;
  /** Inline edits (payee, title, amount, category, confirm) are saved through `handlers.update`. */
  editable: boolean;
  /** The expanded row offers Edit / Delete / Make recurring. */
  canEdit: boolean;
  canDelete: boolean;
  canMakeRecurring: boolean;
  /** Split-off, exclusion and refund actions (row split icon, expanded row and its parts). */
  splitActions?: TransactionSplitActions;
  actionsDisabled?: boolean;
  /** Greyed out (e.g. a pending card hold in the import preview). */
  muted?: boolean;
  /** Narrower columns (the import preview, inside its sheet). */
  compact?: boolean;
  /** No amount yet (an import row the file gives none): an empty, outlined field to type it in. */
  amountMissing?: boolean;
  /** A line under the amount (e.g. where an import row's amount came from). */
  AmountNote?: TransactionRowSlot;
  /** Belongs to a recurring transaction: shows the recurring marker. */
  recurring?: boolean;
  /** Extra content before the row's title, before its account and amount (desktop; after the amount on phones), and on a full-width line below it. */
  Start?: TransactionRowSlot;
  End?: TransactionRowSlot;
  Footer?: TransactionRowSlot;
};

const hasSpaceGrouping = (language: string) =>
  new Intl.NumberFormat(language).formatToParts(1234567).some((part) => part.type === "group" && !part.value.trim());

const parseAmount = (text: string) => Number(text.replace(/\s/g, "").replace(",", "."));

/**
 * One transaction. Desktop: a single line (payee and title · category · account · amount · split · chevron), all
 * editable in place; open, it shows its details line, its split-off parts and its actions inside a brand ring.
 * Phone: icon, payee, amount; under them category · title and the account; a tap expands, a long-press selects.
 */
export const TransactionRow = memo(function TransactionRow({
  transaction,
  categories,
  suggestedCategoryId,
  account,
  showAccount,
  mainCurrency,
  expanded,
  expandable,
  selectable,
  selected,
  selectionMode,
  handlers,
  editable,
  canEdit,
  canDelete,
  canMakeRecurring,
  splitActions,
  actionsDisabled,
  muted,
  compact = false,
  amountMissing = false,
  AmountNote,
  recurring,
  Start,
  End,
  Footer,
}: TransactionRowProps) {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const isMobile = useIsMobile();
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);
  const onToggleExpanded = expandable ? () => handlers.toggleExpanded(transaction.id) : undefined;
  const onSelect = (mode: SelectMode) => handlers.select(transaction.id, mode);
  const onUpdate = editable ? (patch: BudgetTransactionPatch) => handlers.update(transaction, patch) : undefined;

  const { payee, type, currency } = transaction;
  const accountName = account?.name ?? "";
  // Inside the phone's row button a control cannot nest: there the marker is static
  const sharedMarker = <SharedAccountMarker account={account} interactive={!isMobile} />;
  const resolved = resolveTransactionCategory(categories, transaction);
  const categoryName = resolved
    ? (resolved.subcategory?.name ?? resolved.category.name)
    : t("budget.transactionList.uncategorized");
  const isIncome = type === "income";
  // Inline fields only while writes are possible (not offline)
  const update = actionsDisabled ? undefined : onUpdate;
  const amountText = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    // Only a space groups safely: a comma ("1,234") would read back as a decimal separator
    useGrouping: hasSpaceGrouping(i18n.language),
  }).format(fromMinorUnits(transaction.amount));
  // Sign and currency around the editable number, laid out as formatMoney lays out the static amount
  // ("-19,97 zł" in PL, "-PLN 19.97" in EN)
  const amountParts = new Intl.NumberFormat(i18n.language, { style: "currency", currency }).formatToParts(
    fromMinorUnits(signedAmount(type, transaction.amount)),
  );
  const numberStart = amountParts.findIndex((part) => part.type === "integer");
  const numberEnd = amountParts.map((part) => part.type).lastIndexOf("fraction");
  const amountPrefix = amountParts.slice(0, numberStart).map((part) => part.value).join("");
  const amountSuffix = amountParts.slice(numberEnd + 1).map((part) => part.value).join("");

  // A small mark on the category icon's corner, as the unconfirmed "?" on the other one
  const recurringMark = recurring && (
    <span className={styles.recurringMark}>
      <Repeat aria-hidden="true" />
      <span className="sr-only">{t("budget.transactionList.recurring")}</span>
    </span>
  );
  const Icon = resolved ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)] : CircleHelp;
  const staticIcon = (
    <span className={cn(styles.icon, resolved ? BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color] : styles.uncategorizedIcon)}>
      <Icon aria-hidden="true" />
      {resolved && !transaction.confirmed && (
        <span className={styles.unconfirmedMark}>
          <span aria-hidden="true">?</span>
          <span className="sr-only">{t("budget.transactionList.unconfirmed")}</span>
        </span>
      )}
      {recurringMark}
    </span>
  );
  const categoryPicker = onUpdate && (
    <CategoryPicker
      variant="inline"
      selectClassName={compact ? styles.categoryChipCompact : styles.categoryChip}
      tree={categories}
      subcategoriesOnly
      type={type}
      value={transaction.categoryId}
      confirmed={transaction.confirmed}
      suggestedId={suggestedCategoryId}
      disabled={actionsDisabled}
      aria-label={t("budget.transactionList.category", { payee })}
      onChange={(categoryId) => onUpdate(categoryPatch(categoryId))}
      onConfirm={() => onUpdate({ confirmed: true })}
      iconMark={recurringMark}
    />
  );

  const splitOffs = transaction.splitOffs ?? [];
  const isSplit = splitOffs.length > 0;
  const excludedBadge = transaction.excluded && (
    <Badge variant="neutral" size="sm">
      {t(transaction.refundOf ? "budget.refundLink.refundBadge" : "budget.transactionList.excluded")}
    </Badge>
  );
  const splitCount = t("budget.splitOff.count", { count: splitOffs.length });
  // The split button carries the count where the row has one; else (a refund, no split actions) this badge does
  const hasSplitButton = !!splitActions && !transaction.refundOf;
  const splitBadge = isSplit && !hasSplitButton && (
    // The icon and the count; the words for screen readers and on hover
    <Badge variant="neutral" size="sm" className={styles.splitBadge} title={splitCount}>
      <Split aria-hidden="true" />
      <span aria-hidden="true">{splitOffs.length}</span>
      <span className="sr-only">{splitCount}</span>
    </Badge>
  );
  // A split transaction shows what it counts itself (its bank amount is in the open row's details)
  const amountValue = (
    <span className={cn(styles.amount, isIncome && styles.income)}>
      {format(signedAmount(type, isSplit ? splitRest(transaction) : transaction.amount), currency)}
    </span>
  );
  const amountField = update && (
    <span className={cn(styles.amountEdit, isIncome && styles.income, amountMissing && styles.amountMissing)}>
      <InlineEdit
        value={amountMissing ? "" : amountText}
        placeholder={amountMissing ? amountText : undefined}
        prefix={amountMissing ? "" : amountPrefix}
        suffix={amountSuffix}
        inputMode="decimal"
        className={styles.amountInput}
        aria-label={t("budget.transactionList.amount", { payee })}
        onCommit={(next) => {
          const amount = toMinorUnits(parseAmount(next));
          if (!Number.isFinite(amount) || amount <= 0) return false;
          update(amountPatch(transaction, amount));
          return true;
        }}
      />
    </span>
  );
  const parts = isSplit && (
    <ul className={styles.parts} aria-label={t("budget.splitOff.list", { payee })}>
      {splitOffs.map((splitOff) => (
        <SplitOffRow
          key={splitOff.id}
          transaction={transaction}
          splitOff={splitOff}
          categories={categories}
          mainCurrency={mainCurrency}
          actions={splitActions}
          actionsDisabled={actionsDisabled}
        />
      ))}
    </ul>
  );
  const titleDot = (
    <span aria-hidden="true" className={styles.titleDot}>
      ·
    </span>
  );
  const amountMain = currency !== mainCurrency && (
    <span className={styles.amountMain}>{format(signedAmount(type, transaction.amountMain), mainCurrency)}</span>
  );
  const details = expanded && (
    <TransactionDetails
      transaction={transaction}
      accountName={accountName}
      mainCurrency={mainCurrency}
      parts={parts}
      onEdit={canEdit ? () => handlers.edit(transaction) : undefined}
      onDelete={canDelete ? () => handlers.delete(transaction) : undefined}
      splitActions={splitActions}
      onMakeRecurring={canMakeRecurring ? () => handlers.makeRecurring(transaction) : undefined}
      actionsDisabled={actionsDisabled}
    >
      {isMobile && categoryPicker}
    </TransactionDetails>
  );
  // Phone: once something is selected. Desktop: selection is Ctrl / Shift + click; the checkbox stays for keyboard
  // users only, visible while focused
  const checkbox = selectable && (selectionMode || !isMobile) && (
    <ShadcnCheckbox
      className={cn(styles.checkbox, !isMobile && styles.checkboxKeyboardOnly)}
      checked={selected}
      onCheckedChange={() => onSelect("toggle")}
      onClick={(event) => event.stopPropagation()}
      aria-label={t("budget.transactionList.select", { payee })}
    />
  );
  const rowClass = cn(
    styles.row,
    selected && styles.selected,
    expanded && styles.open,
    (transaction.excluded || muted) && styles.excluded,
  );
  const start = Start && <Start transaction={transaction} />;
  const end = End && <End transaction={transaction} />;
  const footerLine = Footer && (
    <div className={styles.footer}>
      <Footer transaction={transaction} />
    </div>
  );

  if (isMobile) {
    const clearPress = () => window.clearTimeout(pressTimer.current);
    const activate = () => {
      if (selectable && selectionMode) onSelect("toggle");
      else onToggleExpanded?.();
    };
    // No amount in the file: the field to type it in, beside the row button as the checkbox is
    const mobileAmountField = amountMissing && amountField;
    const summaryContent = (
      <>
        {staticIcon}
        <span className={styles.body}>
          <span className={styles.mobileRow}>
            <span className={cn(styles.mobilePayee, expanded && styles.wholeText)}>{payee}</span>
            {excludedBadge}
            {!mobileAmountField && <span className={styles.mobileAmount}>{amountValue}</span>}
          </span>
          <span className={styles.mobileRow}>
            <span className={cn(styles.meta, expanded && styles.wholeText)}>{[categoryName, transaction.description].filter(Boolean).join(" · ")}</span>
            <span className={styles.mobileSide}>
              {amountMain}
              {amountMain && showAccount && <span aria-hidden="true">·</span>}
              {showAccount && <span className={cn(styles.mobileAccount, expanded && styles.wholeText)}>{accountName}</span>}
              {sharedMarker}
              {AmountNote && <AmountNote transaction={transaction} />}
            </span>
          </span>
        </span>
      </>
    );

    return (
      <li className={rowClass}>
        {/* Beside, not inside, the row button: an interactive control cannot nest in another */}
        <div className={styles.mobileLine}>
          {start}
          {checkbox}
          {selectable || onToggleExpanded ? (
            <div
              role="button"
              tabIndex={0}
              aria-expanded={onToggleExpanded ? expanded : undefined}
              className={cn(styles.mobileSummary, styles.mobileSummaryInteractive)}
              onPointerDown={() => {
                if (!selectable) return;
                longPressed.current = false;
                pressTimer.current = window.setTimeout(() => {
                  longPressed.current = true;
                  onSelect("toggle");
                }, LONG_PRESS_MS);
              }}
              onPointerUp={clearPress}
              onPointerLeave={clearPress}
              onPointerCancel={clearPress}
              onContextMenu={(event) => selectable && event.preventDefault()}
              onClick={() => {
                // The click that ends a long-press already selected the row
                if (longPressed.current) {
                  longPressed.current = false;
                  return;
                }
                activate();
              }}
              onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                activate();
              }}
            >
              {summaryContent}
            </div>
          ) : (
            <div className={styles.mobileSummary}>{summaryContent}</div>
          )}
          {mobileAmountField && <span className={styles.mobileAmountField}>{mobileAmountField}</span>}
          {end}
        </div>
        {footerLine}
        {details}
      </li>
    );
  }

  const onSummaryClick = (event: MouseEvent<HTMLDivElement>) => {
    // Clicks in the category list (portaled outside the row) bubble here through React
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    // Ctrl / ⌘ + click starts or changes a selection; Shift + click extends one, so it does nothing to selection (a plain
    // click) until something is selected
    const extendsSelection = event.shiftKey && handlers.isSelectionMode();
    if (selectable && (event.ctrlKey || event.metaKey || extendsSelection)) {
      event.preventDefault();
      onSelect(extendsSelection ? "range" : "toggle");
      return;
    }
    if (event.target instanceof Element && event.target.closest("input, button, [data-row-control]")) return;
    onToggleExpanded?.();
  };

  return (
    <li className={rowClass}>
      {/* Mouse shortcuts only: the keyboard expands with the chevron button and selects with the checkbox */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div className={cn(styles.summary, !onToggleExpanded && !selectable && styles.staticCursor)} onClick={onSummaryClick}>
        {start}
        {checkbox}
        <span className={styles.title}>
          {update ? (
            <>
              <OverflowTooltip content={payee}>
                <span className={cn(styles.payeeField, compact && styles.textCompact)}>
                  <InlineEdit
                    value={payee}
                    className={styles.payeeInput}
                    aria-label={t("budget.transactionList.payee", { payee })}
                    onCommit={(next) => {
                      if (!next) return false;
                      update({ payee: next });
                      return true;
                    }}
                  />
                </span>
              </OverflowTooltip>
              {titleDot}
              <OverflowTooltip content={transaction.description}>
                <span className={cn(styles.descriptionField, compact && styles.textCompact)}>
                  <InlineEdit
                    value={transaction.description}
                    className={styles.descriptionInput}
                    placeholder={t("budget.transactionList.addDescription")}
                    aria-label={t("budget.transactionList.description", { payee })}
                    onCommit={(next) => {
                      update({ description: next });
                      return true;
                    }}
                  />
                </span>
              </OverflowTooltip>
              {titleDot}
            </>
          ) : (
            <>
              <OverflowTooltip content={payee}>
                <span className={cn(styles.payee, compact && styles.textCompact)}>{payee}</span>
              </OverflowTooltip>
              {titleDot}
              {/* Always there, empty or not, so the category column starts at the same place */}
              <OverflowTooltip content={transaction.description}>
                <span className={cn(styles.description, compact && styles.textCompact)}>{transaction.description}</span>
              </OverflowTooltip>
              {titleDot}
            </>
          )}
          {excludedBadge}
        </span>
        <span className={styles.categoryCell} data-row-control>
          {categoryPicker ?? (
            <>
              {staticIcon}
              <OverflowTooltip content={categoryName}>
                <span className={styles.categoryName}>{categoryName}</span>
              </OverflowTooltip>
            </>
          )}
          {splitBadge}
        </span>
        {/* The row's badges (import preview: Recurring?, status), then the account, then the amount */}
        {end}
        {showAccount && (
          <span className={cn(styles.accountCell, compact && styles.accountCellCompact)}>
            <OverflowTooltip content={accountName}>
              <span className={styles.accountName}>{accountName}</span>
            </OverflowTooltip>
            {sharedMarker}
          </span>
        )}
        <span className={styles.amountCell}>
          <span className={styles.amounts}>
            {/* A split transaction's total is edited in the dialog: in place it shows its rest */}
            {!isSplit && amountField ? amountField : amountValue}
            {amountMain}
            {AmountNote && <AmountNote transaction={transaction} />}
          </span>
        </span>
        {splitActions && (
          <span className={styles.iconCell}>
            {hasSplitButton && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={styles.iconButton}
                // An import row without an amount yet has nothing to split
                disabled={actionsDisabled || transaction.amount <= 0}
                aria-label={t("budget.splitOff.actionFor", { payee })}
                title={isSplit ? splitCount : undefined}
                onClick={() => splitActions.onSplitOff(transaction)}
              >
                <Split aria-hidden="true" />
                {isSplit && (
                  <span aria-hidden="true" className={styles.splitCount}>
                    {splitOffs.length}
                  </span>
                )}
              </Button>
            )}
            {hasSplitButton && isSplit && <span className="sr-only">{splitCount}</span>}
          </span>
        )}
        {onToggleExpanded && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={styles.iconButton}
            aria-expanded={expanded}
            aria-label={t("budget.transactionList.details", { payee })}
            onClick={onToggleExpanded}
          >
            <ChevronDown aria-hidden="true" className={cn(styles.chevron, expanded && styles.chevronOpen)} />
          </Button>
        )}
      </div>
      {footerLine}
      {details}
    </li>
  );
});
