import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Badge, Button, Skeleton } from "@flaner/ui-components";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { ChevronDown, CircleHelp, Plus, Repeat, X } from "lucide-react";
import { useState } from "react";
import type { BudgetAccount, BudgetCategoryTree } from "../../api/budget";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { useRepeatRuleText } from "../../hooks/useRepeatRuleText";
import { OverflowTooltip } from "@flaner/ui-components";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../utils/budgetCategoryIcons";
import { resolveTransactionCategory, signedAmount } from "../../utils/monthLedger";
import { SUGGESTION_AMOUNT_TOLERANCE, type RecurringSuggestion } from "../../utils/recurringSuggestions";
import { budgetRecurringSuggestionsStyles as styles } from "./BudgetRecurringSuggestions.styles";

const SKELETON_ROWS = 2;

export type BudgetRecurringSuggestionsProps = {
  /** `null` while the history loads (skeleton rows). */
  suggestions: RecurringSuggestion[] | null;
  categories: BudgetCategoryTree;
  accounts: BudgetAccount[];
  /** Absent: the action is shown disabled. */
  onAdd?: (suggestion: RecurringSuggestion) => void;
  onDismiss?: (suggestion: RecurringSuggestion) => void;
  /** Disables the actions (e.g. offline). */
  actionsDisabled?: boolean;
};

/** Transactions → Recurring: the Recurring suggestions above the recurring lists; hidden when there are none. */
export const BudgetRecurringSuggestions = ({
  suggestions,
  categories,
  accounts,
  onAdd,
  onDismiss,
  actionsDisabled,
}: BudgetRecurringSuggestionsProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format: formatMoney } = useMoneyFormatter();
  const describeRule = useRepeatRuleText();
  // Several suggestions can be open at once, to compare them
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(new Set());

  if (suggestions?.length === 0) return null;

  const dateFormat = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short", year: "numeric" });
  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: "short", year: "numeric" });
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const showAccount = accounts.length > 1;

  const renderActions = (suggestion: RecurringSuggestion) => (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={actionsDisabled || !onAdd}
        aria-label={t("budget.recurring.suggestions.addFor", { payee: suggestion.counterparty })}
        onClick={() => onAdd?.(suggestion)}
      >
        <Plus aria-hidden="true" />
        {t("budget.recurring.suggestions.add")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={actionsDisabled || !onDismiss}
        aria-label={t("budget.recurring.suggestions.dismissFor", { payee: suggestion.counterparty })}
        onClick={() => onDismiss?.(suggestion)}
      >
        <X aria-hidden="true" />
        {t("budget.recurring.suggestions.dismiss")}
      </Button>
    </>
  );

  const renderRow = (suggestion: RecurringSuggestion) => {
    const newest = suggestion.transactions[suggestion.transactions.length - 1].transaction;
    const oldest = suggestion.transactions[0].transaction;
    const resolved = resolveTransactionCategory(categories, newest);
    const Icon = resolved ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)] : CircleHelp;
    const rule = describeRule({ pattern: suggestion.pattern, start: oldest.date, end: { type: "never" } });
    const evidence = [
      t("budget.recurring.suggestions.evidence", {
        count: suggestion.transactions.length,
        date: monthFormat.format(parseISO(oldest.date)),
      }),
      showAccount ? accountNames.get(suggestion.accountId) : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const money = formatMoney(signedAmount(suggestion.type, suggestion.amount), suggestion.currency);
    const expanded = expandedKeys.has(suggestion.key);
    const detailsId = `suggestion-${suggestion.key}`;
    const chevron = (className: string) => (
      <ChevronDown aria-hidden="true" className={cn(styles.chevron, className, expanded && styles.chevronOpen)} />
    );

    return (
      <li key={suggestion.key} className={cn(expanded && styles.itemOpen)} data-open={expanded || undefined}>
        <div className={styles.row}>
          <button
            type="button"
            className={styles.summary}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() =>
              setExpandedKeys((keys) => {
                const next = new Set(keys);
                if (expanded) next.delete(suggestion.key);
                else next.add(suggestion.key);
                return next;
              })
            }
          >
            <span className={cn(styles.icon, resolved ? BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color] : styles.uncategorizedIcon)}>
              <Icon
                aria-hidden="true"
              />
            </span>
            <span className={styles.body}>
              {/* Payee and description: fixed 160 px columns, as on Transactions; the full text on hover when cut off */}
              <OverflowTooltip content={suggestion.counterparty}>
                <span className={cn(styles.payee, expanded && styles.wholeText)}>{suggestion.counterparty}</span>
              </OverflowTooltip>
              <OverflowTooltip content={newest.description}>
                <span className={cn(styles.memo, expanded && styles.wholeText)}>{newest.description}</span>
              </OverflowTooltip>
              <OverflowTooltip content={evidence}>
                <span className={cn(styles.meta, expanded && styles.wholeText)}>{evidence}</span>
              </OverflowTooltip>
              <OverflowTooltip content={rule}>
                <span className={styles.meta}>
                  <Repeat aria-hidden="true" className={styles.ruleIcon} />
                  {rule}
                </span>
              </OverflowTooltip>
            </span>
            <span className={styles.amounts}>
              <span className={cn(styles.amount, suggestion.type === "income" && styles.income)}>
                {suggestion.amountsVary ? t("budget.recurring.suggestions.approxAmount", { amount: money }) : money}
              </span>
            </span>
            {chevron(styles.chevronPhone)}
          </button>
          <div className={styles.actions}>{renderActions(suggestion)}</div>
          {/* Desktop: the chevron ends the row; a click on it reaches the summary's stretched hit area */}
          {chevron(styles.chevronDesktop)}
        </div>

        {expanded && (
          <div id={detailsId} className={styles.details}>
            <p className={styles.reason}>
              {t("budget.recurring.suggestions.reason", {
                count: suggestion.transactions.length,
                account: accountNames.get(suggestion.accountId),
                apart: t(`budget.recurring.suggestions.apart.${suggestion.pattern.frequency}`, {
                  count: suggestion.pattern.interval,
                }),
                tolerance: SUGGESTION_AMOUNT_TOLERANCE * 100,
              })}
            </p>
            <ul className={styles.transactions}>
              {suggestion.transactions.map(({ transaction, dueDate }) => {
                const shift = differenceInCalendarDays(parseISO(transaction.date), parseISO(dueDate));
                return (
                  <li key={transaction.id} className={styles.transaction}>
                    <span className={styles.transactionDate}>{dateFormat.format(parseISO(transaction.date))}</span>
                    <span className={styles.transactionTitle}>{transaction.description || transaction.payee}</span>
                    {shift !== 0 && (
                      <span className={styles.transactionShift}>
                        {t(`budget.recurring.suggestions.${shift > 0 ? "late" : "early"}`, { count: Math.abs(shift) })}
                      </span>
                    )}
                    <span className={styles.transactionAmount}>
                      {formatMoney(signedAmount(transaction.type, transaction.amount), transaction.currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </li>
    );
  };

  return (
    <section className={styles.root} aria-label={t("budget.recurring.suggestions.title")} aria-busy={!suggestions}>
      <header className={styles.header}>
        <h3 className={styles.title}>{t("budget.recurring.suggestions.title")}</h3>
        {suggestions && (
          <Badge variant="solid-danger" shape="count" size="md">
            {suggestions.length}
          </Badge>
        )}
        <p className={styles.hint}>
          {t(suggestions ? "budget.recurring.suggestions.hint" : "budget.recurring.suggestions.loading")}
        </p>
      </header>
      <ul className={styles.rows}>
        {suggestions
          ? suggestions.map(renderRow)
          : Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <li key={index} className={styles.skeletonRow}>
                <Skeleton className={styles.skeletonIcon} />
                <span className={styles.skeletonBody}>
                  <Skeleton className={styles.skeletonLine} />
                  <Skeleton className={styles.skeletonMeta} />
                </span>
                <Skeleton className={styles.skeletonAmount} />
              </li>
            ))}
      </ul>
    </section>
  );
};
