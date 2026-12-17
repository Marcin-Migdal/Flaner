import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Badge, Button } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { ChevronDown, CircleHelp, CircleStop, Eye, EyeOff, Pencil, Repeat, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  BUDGET_CATEGORY_TYPES,
  type BudgetAccount,
  type BudgetCategoryTree,
  type BudgetRecurring,
} from "../../api/budget";
import { SharedAccountMarker } from "../SharedAccountMarker";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { useRepeatRuleText } from "../../hooks/useRepeatRuleText";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../utils/budgetCategoryIcons";
import { monthOfDate, resolveTransactionCategory, signedAmount } from "../../utils/monthLedger";
import {
  expectedAmount,
  MATCH_WINDOW_DAYS,
  monthAmountMain,
  monthStatus,
  nextDueDate,
  overdueSince,
  recurringOccurrences,
  type OccurrenceStatus,
} from "../../utils/recurringTransactions";
import { CategoryPicker } from "../CategoryPicker";
import { OverflowTooltip } from "@flaner/ui-components";
import { RecurringStatusBadge } from "../RecurringStatusBadge";
import { shiftDay, todayDay } from "../../utils/repeatRules";
import { budgetRecurringListStyles as styles } from "./BudgetRecurringList.styles";

/** How far back an expanded row lists occurrences. */
const HISTORY_DAYS = 365;

export type BudgetRecurringListProps = {
  recurring: BudgetRecurring[];
  categories: BudgetCategoryTree;
  accounts: BudgetAccount[];
  mainCurrency: string;
  onEditRule?: (recurring: BudgetRecurring) => void;
  onStop?: (recurring: BudgetRecurring) => void;
  onDelete?: (recurring: BudgetRecurring) => void;
  /** Changes the recurring transaction's category (for the viewer); without it the category is read-only. */
  onCategoryChange?: (recurring: BudgetRecurring, categoryId: string | null) => void;
  /** Exclude (`true`) or Include (`false`) the recurring transaction (#264). */
  onSetExcluded?: (recurring: BudgetRecurring, excluded: boolean) => void;
  /** Disables the actions (e.g. offline). */
  actionsDisabled?: boolean;
  /** `YYYY-MM-DD`; today by default (statuses and the monthly sum are for its month). */
  today?: string;
  /** Accounts whose statuses the running recurring sync may change (#326): a spinner instead. */
  syncPendingAccountIds?: ReadonlySet<string>;
};

/**
 * The Recurring tab: recurring transactions grouped Expenses / Income with this month's sum and status. An excluded
 * one is greyed out, marked and left out of the sum.
 */
export const BudgetRecurringList = ({
  recurring,
  categories,
  accounts,
  mainCurrency,
  onEditRule,
  onStop,
  onDelete,
  onCategoryChange,
  onSetExcluded,
  actionsDisabled,
  today = todayDay(),
  syncPendingAccountIds,
}: BudgetRecurringListProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format: formatMoney } = useMoneyFormatter();
  const describeRule = useRepeatRuleText();
  // Several can be open at once, to compare them
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());

  const month = monthOfDate(today);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short", year: "numeric" });
  const formatDay = (day: string) => dateFormat.format(parseISO(day));
  const accountsById = new Map(accounts.map((account) => [account.id, account]));

  const renderRow = (item: BudgetRecurring) => {
    const pending = syncPendingAccountIds?.has(item.accountId);
    const statusBadge = (status: OccurrenceStatus | null) =>
      status && <RecurringStatusBadge status={status} pending={pending} />;
    const resolved = resolveTransactionCategory(categories, item);
    const Icon = resolved ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)] : CircleHelp;
    const categoryName = resolved
      ? (resolved.subcategory?.name ?? resolved.category.name)
      : t("budget.transactionList.uncategorized");
    const nextDue = nextDueDate(item, today);
    // Nothing is overdue on an excluded one: it is not expected to count
    const overdue = item.excluded ? null : overdueSince(item, today);
    // An ended (stopped) rule says so; otherwise the first unpaid overdue day wins over the next one
    const nextText = !nextDue
      ? t("budget.recurring.ended")
      : overdue
        ? t("budget.recurring.overdueSince", { date: formatDay(overdue) })
        : t("budget.recurring.next", { date: formatDay(nextDue) });
    const expected = expectedAmount(item);
    const expanded = expandedIds.has(item.id);
    const toggle = () =>
      setExpandedIds((ids) => {
        const next = new Set(ids);
        if (expanded) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
    const detailsId = `recurring-${item.id}`;

    const account = accountsById.get(item.accountId);
    const firstDue = item.rule.start;
    const meta = [
      account?.name,
      t("budget.recurring.detailsSince", { date: formatDay(firstDue) }),
      t("budget.recurring.detailsExpected"),
      t("budget.recurring.detailsMatch", { days: MATCH_WINDOW_DAYS }),
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <li
        key={item.id}
        className={cn(styles.item, expanded && styles.itemOpen, item.excluded && styles.excluded)}
        data-open={expanded || undefined}
      >
        {/* Mouse: a click anywhere on the row but the category picker toggles it; keyboard: the payee button */}
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div
          className={styles.summary}
          data-row-toggle
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("button, [data-row-control]")) return;
            toggle();
          }}
        >
          <button
            type="button"
            className={styles.titleCell}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={toggle}
          >
            <OverflowTooltip content={item.payee}>
              <span className={cn(styles.payee, expanded && styles.wholeText)}>{item.payee}</span>
            </OverflowTooltip>
            {item.excluded && (
              <Badge variant="neutral" size="sm">
                {t("budget.recurring.excluded")}
              </Badge>
            )}
            {/* Static: inside the toggle */}
            <SharedAccountMarker account={account} interactive={false} />
          </button>
          <span className={styles.categoryCell} data-row-control={onCategoryChange ? true : undefined}>
            {onCategoryChange ? (
              // As on a transaction row: the category's icon and a chip opening the list
              <CategoryPicker
                variant="inline"
                selectClassName={styles.categoryChip}
                tree={categories}
                subcategoriesOnly
                type={item.type}
                value={item.categoryId}
                disabled={actionsDisabled}
                aria-label={t("budget.recurring.categoryFor", { payee: item.payee })}
                onChange={(categoryId) => categoryId !== item.categoryId && onCategoryChange(item, categoryId)}
              />
            ) : (
              <>
                <span
                  className={cn(styles.icon, resolved ? BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color] : styles.uncategorizedIcon)}
                >
                  <Icon aria-hidden="true" />
                </span>
                <OverflowTooltip content={categoryName}>
                  <span className={styles.cellText}>{categoryName}</span>
                </OverflowTooltip>
              </>
            )}
          </span>
          <span className={styles.repeatsCell}>
            <Repeat aria-hidden="true" className={styles.repeatIcon} />
            <OverflowTooltip content={describeRule(item.rule)}>
              <span className={cn(styles.cellText, expanded && styles.wholeText)}>{describeRule(item.rule)}</span>
            </OverflowTooltip>
          </span>
          <span className={styles.nextCell}>{nextText}</span>
          <span className={cn(styles.amountCell, item.type === "income" && styles.income)}>
            {formatMoney(signedAmount(item.type, expected.amount), item.currency)}
          </span>
          <span className={styles.statusCell}>
            {item.excluded ? (
              <span className={styles.notCounted}>{t("budget.recurring.notCounted")}</span>
            ) : (
              statusBadge(monthStatus(item, month, today))
            )}
          </span>
          <ChevronDown aria-hidden="true" className={cn(styles.chevron, expanded && styles.chevronOpen)} />
        </div>

        {expanded && (
          <div id={detailsId} className={styles.details}>
            <p className={styles.meta}>{meta}</p>
            {item.excluded && <p className={styles.meta}>{t("budget.recurring.excludedDetails")}</p>}
            <ul className={styles.occurrences}>
              {recurringOccurrences(item, { from: shiftDay(today, -HISTORY_DAYS), to: nextDue ?? today }, today)
                .map(({ dueDate, status, match }) => (
                  <li key={dueDate} className={styles.occurrence}>
                    <span className={styles.occurrenceDate}>
                      {formatDay(dueDate)}
                      {/* Only when it says more than the due date and the badge do */}
                      {match && match.date !== dueDate && (
                        <span className={styles.occurrenceMatch}>
                          {t("budget.recurring.matchedOn", { date: formatDay(match.date) })}
                        </span>
                      )}
                    </span>
                    <span className={cn(styles.occurrenceAmount, item.type === "income" && styles.income)}>
                      {formatMoney(signedAmount(item.type, match ? match.amount : expected.amount), item.currency)}
                    </span>
                    <span className={styles.occurrenceStatus}>{statusBadge(status)}</span>
                  </li>
                ))}
            </ul>
            <div className={styles.actions}>
              {onEditRule && (
                <Button type="button" variant="outline" size="sm" disabled={actionsDisabled} onClick={() => onEditRule(item)}>
                  <Pencil aria-hidden="true" />
                  {t("budget.recurring.editRule")}
                </Button>
              )}
              {onStop && nextDue && (
                <Button type="button" variant="outline" size="sm" disabled={actionsDisabled} onClick={() => onStop(item)}>
                  <CircleStop aria-hidden="true" />
                  {t("budget.recurring.stop")}
                </Button>
              )}
              {onSetExcluded && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={actionsDisabled}
                  onClick={() => onSetExcluded(item, !item.excluded)}
                >
                  {item.excluded ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                  {t(item.excluded ? "budget.recurring.include" : "budget.recurring.exclude")}
                </Button>
              )}
              {onDelete && (
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  className={styles.delete}
                  disabled={actionsDisabled}
                  onClick={() => onDelete(item)}
                >
                  <Trash2 aria-hidden="true" />
                  {t("budget.recurring.delete")}
                </Button>
              )}
            </div>
          </div>
        )}
      </li>
    );
  };
  return (
    <div className={styles.root}>
      {BUDGET_CATEGORY_TYPES.map((type) => {
        const group = recurring.filter((item) => item.type === type);
        if (group.length === 0) return null;
        const sum = group.reduce((total, item) => total + (item.excluded ? 0 : monthAmountMain(item, month, today)), 0);
        return (
          <section key={type} className={styles.group} aria-label={t(`budget.recurring.groups.${type}`)}>
            <header className={styles.groupHeader}>
              <h3 className={styles.groupTitle}>{t(`budget.recurring.groups.${type}`)}</h3>
              <span className={styles.groupSum}>
                {t("budget.recurring.monthlySum", { amount: formatMoney(signedAmount(type, sum), mainCurrency) })}
              </span>
            </header>
            <div className={styles.rows}>
              {/* Column names (desktop), aligned with the row cells */}
              <div className={styles.columns} aria-hidden="true">
                <span className={styles.titleCell}>{t("budget.recurring.columns.payee")}</span>
                <span className={styles.categoryCell}>{t("budget.recurring.columns.category")}</span>
                <span className={styles.repeatsCell}>{t("budget.recurring.columns.repeats")}</span>
                <span className={styles.nextCell}>{t("budget.recurring.columns.next")}</span>
                <span className={styles.amountCell}>{t("budget.recurring.columns.expected")}</span>
                <span className={styles.statusCell}>{t("budget.recurring.columns.thisMonth")}</span>
                <span className={styles.chevronSpace} />
              </div>
              <ul className={styles.list}>{group.map(renderRow)}</ul>
            </div>
          </section>
        );
      })}
    </div>
  );
};
