import { useIsMobile, useMoneyFormatter } from "@flaner/shared/hooks";
import { Button } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { Eye, EyeOff, Pencil, Repeat, Split, Trash2, Undo2, Unlink } from "lucide-react";
import type { ReactNode } from "react";
import type { BudgetTransaction } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { linkRefOf, splitRest } from "../../../../utils/splitOffs";
import type { TransactionSplitActions } from "../../types";
import { transactionDetailsStyles as styles } from "./TransactionDetails.styles";

export type TransactionDetailsProps = {
  transaction: BudgetTransaction;
  accountName: string;
  mainCurrency: string;
  /** Shown above the details (e.g. the category picker and title on the phone). */
  children?: ReactNode;
  /** The split-off parts, between the details line and the actions. */
  parts?: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Split off (phone only: on desktop it is the row's icon), Link a refund, Exclude / Restore, Unlink. */
  splitActions?: TransactionSplitActions;
  /** Make recurring (only on a transaction that does not belong to a recurring transaction yet). */
  onMakeRecurring?: () => void;
  actionsDisabled?: boolean;
};

/**
 * An expanded row: one details line (date · account · source · how the amount splits), the split-off parts, then the
 * row's actions with Delete apart at the end.
 */
export const TransactionDetails = ({
  transaction,
  accountName,
  mainCurrency,
  children,
  parts,
  onEdit,
  onDelete,
  splitActions,
  onMakeRecurring,
  actionsDisabled,
}: TransactionDetailsProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const isMobile = useIsMobile();
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "full" });
  const isForeign = transaction.currency !== mainCurrency;
  const isSplit = !!transaction.splitOffs?.length;
  const rest = splitRest(transaction);

  const amountNote = isSplit
    ? t("budget.splitOff.breakdown", {
        amount: format(transaction.amount, transaction.currency),
        splitOff: format(transaction.amount - rest, transaction.currency),
        rest: format(rest, transaction.currency),
      })
    : isForeign
      ? t(transaction.rateOverridden ? "budget.transactionDetails.amountTyped" : "budget.transactionDetails.amountAtRate", {
          amount: format(transaction.amount, transaction.currency),
          amountMain: format(transaction.amountMain, mainCurrency),
          rate: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }).format(transaction.rate),
          date: new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(parseISO(transaction.rateDate)),
        })
      : null;
  const meta = [
    dateFormat.format(parseISO(transaction.date)),
    accountName,
    transaction.sourceFile
      ? t("budget.transactionDetails.importedFrom", { file: transaction.sourceFile })
      : t("budget.transactionDetails.manualLower"),
    amountNote,
    transaction.refundOf ? t("budget.transactionDetails.refundLinked") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const { refundOf } = transaction;
  const onLinkRefund = transaction.type === "expense" && !transaction.excluded ? splitActions?.onLinkRefund : undefined;
  const onUnlinkRefund = refundOf ? splitActions?.onUnlinkRefund : undefined;
  const onToggleExcluded = refundOf ? undefined : splitActions?.onToggleExcluded;
  const hasActions = !!(onEdit || onDelete || onMakeRecurring || splitActions);

  return (
    <div className={styles.root}>
      {children}
      <p className={styles.meta}>{meta}</p>
      {parts}
      {hasActions && (
        <div className={styles.actions}>
          {splitActions && !refundOf && isMobile && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionsDisabled || transaction.amount <= 0}
              onClick={() => splitActions.onSplitOff(transaction)}
            >
              <Split aria-hidden="true" />
              {t("budget.splitOff.action")}
            </Button>
          )}
          {onMakeRecurring && (
            <Button type="button" variant="outline" size="sm" disabled={actionsDisabled} onClick={onMakeRecurring}>
              <Repeat aria-hidden="true" />
              {t("budget.transactionDetails.makeRecurring")}
            </Button>
          )}
          {onLinkRefund && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionsDisabled}
              onClick={() => onLinkRefund(transaction)}
            >
              <Undo2 aria-hidden="true" />
              {t("budget.refundLink.action")}
            </Button>
          )}
          {onUnlinkRefund && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionsDisabled}
              onClick={() => onUnlinkRefund(linkRefOf(transaction))}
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
              onClick={() => onToggleExcluded(transaction)}
            >
              {transaction.excluded ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
              {t(transaction.excluded ? "budget.exclusion.restore" : "budget.exclusion.exclude")}
            </Button>
          )}
          {/* Not in the design, kept: the only way to change the date or the account */}
          {onEdit && (
            <Button type="button" variant="outline" size="sm" disabled={actionsDisabled} onClick={onEdit}>
              <Pencil aria-hidden="true" />
              {t("budget.transactionDetails.edit")}
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="brand"
              size="sm"
              className={styles.delete}
              disabled={actionsDisabled}
              onClick={onDelete}
            >
              <Trash2 aria-hidden="true" />
              {t("budget.transactionDetails.delete")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
