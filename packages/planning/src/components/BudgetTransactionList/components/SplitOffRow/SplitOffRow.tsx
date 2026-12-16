import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Badge, Button } from "@flaner/ui-components";
import { ChevronDown, CircleHelp, Eye, EyeOff, Pencil, Trash2, Undo2, Unlink } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { OverflowTooltip } from "../../../OverflowTooltip";
import type { BudgetCategoryTree, BudgetSplitOff, BudgetTransaction } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../../../utils/budgetCategoryIcons";
import { resolveTransactionCategory, signedAmount } from "../../../../utils/monthLedger";
import { splitOffAmountMain } from "../../../../utils/splitOffs";
import type { TransactionSplitActions } from "../../types";
import { splitOffRowStyles as styles } from "./SplitOffRow.styles";

export type SplitOffRowProps = {
  transaction: BudgetTransaction;
  splitOff: BudgetSplitOff;
  categories: BudgetCategoryTree;
  mainCurrency: string;
  /** Without them the row does not expand. */
  actions?: TransactionSplitActions;
  actionsDisabled?: boolean;
};

/**
 * A split-off part inside its open transaction: a row like a transaction's (note, category, amount; excluded greyed
 * out) that expands into a details line and Link a refund, Exclude / Restore (Unlink for a refund part), Edit and
 * Remove part.
 */
export const SplitOffRow = ({ transaction, splitOff, categories, mainCurrency, actions, actionsDisabled }: SplitOffRowProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const [expanded, setExpanded] = useState(false);

  const resolved = resolveTransactionCategory(categories, { type: transaction.type, categoryId: splitOff.categoryId });
  const categoryName = resolved
    ? (resolved.subcategory?.name ?? resolved.category.name)
    : t("budget.transactionList.uncategorized");
  const name = splitOff.note || categoryName;
  const Icon = resolved ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)] : CircleHelp;
  const isIncome = transaction.type === "income";
  const { refund } = splitOff;
  const onLinkRefund =
    transaction.type === "expense" && !transaction.excluded && !splitOff.excluded && !refund && splitOff.amount > 0
      ? actions?.onLinkRefund
      : undefined;
  const onUnlinkRefund = refund ? actions?.onUnlinkRefund : undefined;
  const onToggleExcluded = refund ? undefined : actions?.onToggleSplitOffExcluded;
  const toggle = () => setExpanded((open) => !open);
  const meta = t(splitOff.excluded ? "budget.splitOff.metaExcluded" : "budget.splitOff.meta", {
    payee: transaction.payee,
    category: categoryName,
    amount: format(splitOff.amount, transaction.currency),
  });

  const content = (
    <>
      <span className={styles.title}>
        <OverflowTooltip content={name}>
          <span className={cn(styles.name, expanded && styles.wholeText)}>{name}</span>
        </OverflowTooltip>
        {refund ? (
          <Badge variant="neutral" size="sm">
            {t("budget.refundLink.refundBadge")}
          </Badge>
        ) : (
          splitOff.excluded && (
            <Badge variant="neutral" size="sm">
              <EyeOff aria-hidden="true" />
              {t("budget.transactionList.excluded")}
            </Badge>
          )
        )}
      </span>
      <span className={styles.category}>
        <span className={cn(styles.icon, resolved ? BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color] : styles.uncategorizedIcon)}>
          <Icon aria-hidden="true" />
        </span>
        <OverflowTooltip content={categoryName}>
          <span className={cn(styles.categoryName, expanded && styles.wholeText)}>{categoryName}</span>
        </OverflowTooltip>
      </span>
      <span className={styles.amounts}>
        <span className={cn(styles.amount, isIncome && styles.income)}>
          {format(signedAmount(transaction.type, splitOff.amount), transaction.currency)}
        </span>
        {transaction.currency !== mainCurrency && (
          <span className={styles.amountMain}>
            {format(signedAmount(transaction.type, splitOffAmountMain(transaction, splitOff)), mainCurrency)}
          </span>
        )}
      </span>
    </>
  );

  return (
    <li
      className={cn(styles.row, expanded && styles.open, splitOff.excluded && styles.excluded)}
      data-open={expanded || undefined}
    >
      {actions ? (
        <div
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          aria-label={t("budget.splitOff.details", { name })}
          className={styles.summary}
          onClick={toggle}
          onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            toggle();
          }}
        >
          {content}
          <ChevronDown aria-hidden="true" className={cn(styles.chevron, expanded && styles.chevronOpen)} />
        </div>
      ) : (
        <div className={cn(styles.summary, styles.static)}>{content}</div>
      )}

      {actions && expanded && (
        <div className={styles.details}>
          <p className={styles.meta}>{meta}</p>
          <div className={styles.actions}>
            {onLinkRefund && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionsDisabled}
                onClick={() => onLinkRefund(transaction, splitOff)}
              >
                <Undo2 aria-hidden="true" />
                {t("budget.refundLink.action")}
              </Button>
            )}
            {refund && onUnlinkRefund && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionsDisabled}
                onClick={() => onUnlinkRefund(refund)}
              >
                <Unlink aria-hidden="true" />
                {t("budget.refundLink.unlink")}
              </Button>
            )}
            {onToggleExcluded && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionsDisabled}
                onClick={() => onToggleExcluded(transaction, splitOff)}
              >
                {splitOff.excluded ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                {t(splitOff.excluded ? "budget.exclusion.restore" : "budget.exclusion.exclude")}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionsDisabled}
              onClick={() => actions.onEditSplitOff(transaction, splitOff)}
            >
              <Pencil aria-hidden="true" />
              {t("budget.splitOff.edit")}
            </Button>
            {/* Its amount would go back to a rest that is a linked refund */}
            {!transaction.refundOf && (
              <Button
                type="button"
                variant="brand"
                size="sm"
                className={styles.remove}
                disabled={actionsDisabled}
                onClick={() => actions.onRemoveSplitOff(transaction, splitOff)}
              >
                <Trash2 aria-hidden="true" />
                {t("budget.splitOff.removePart")}
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
};
