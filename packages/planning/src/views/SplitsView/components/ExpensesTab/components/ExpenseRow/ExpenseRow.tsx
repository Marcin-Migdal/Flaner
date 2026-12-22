import { useMoneyFormatter } from "@flaner/shared/hooks";
import { DropdownMenuItem, OverflowTooltip } from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { Pencil, Trash2 } from "lucide-react";
import type { Expense } from "../../../../../../api/splits";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { EXPENSE_CATEGORY_ICONS } from "../../../../../../utils/expenseCategoryIcons";
import { formatSigned } from "../../../../../../utils/formatSigned";
import { RowMenu } from "../../../RowMenu";
import { expenseRowStyles as styles, expenseShareVariants } from "./ExpenseRow.styles";

export type ExpenseRowProps = {
  expense: Expense;
  currentUserId: string;
  getMemberName: (userId: string) => string;
  onEdit: () => void;
  onDelete: () => void;
};

/** An expense: who paid how much and what it changes for the user; its author gets the edit / delete menu. */
export const ExpenseRow = ({ expense, currentUserId, getMemberName, onEdit, onDelete }: ExpenseRowProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format: formatMoney } = useMoneyFormatter();
  const isPolish = i18n.language?.startsWith("pl");
  const dateLocale = isPolish ? pl : enUS;
  const CategoryIcon = EXPENSE_CATEGORY_ICONS[expense.category];
  const money = (amount: number) => formatMoney(amount, expense.currency);

  const isPayer = expense.paidBy === currentUserId;
  const isAuthor = (expense.createdBy || expense.paidBy) === currentUserId;
  const userShare = expense.splits.find((split) => split.userId === currentUserId)?.amount ?? 0;
  /** What the expense adds to the user's balance. */
  const change = isPayer ? expense.amount - userShare : -userShare;

  const meta = [
    format(parseISO(expense.date), isPolish ? "dd.MM" : "MMM d", { locale: dateLocale }),
    isPayer
      ? t("splits.expenses.youPay", { amount: money(expense.amount) })
      : t("splits.expenses.paidBy", { name: getMemberName(expense.paidBy), amount: money(expense.amount) }),
    expense.conversion &&
      t("splits.conversion.original", {
        amount: formatMoney(expense.conversion.originalAmount, expense.conversion.originalCurrency),
        rate: expense.conversion.rate.toLocaleString(i18n.language, { maximumFractionDigits: 4 }),
        date: format(parseISO(expense.conversion.rateDate), "P", { locale: dateLocale }),
      }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={styles.root}>
      <span className={styles.iconWrapper}>
        <CategoryIcon aria-hidden="true" className={styles.icon} />
      </span>
      <div className={styles.body}>
        <OverflowTooltip content={expense.title}>
          <span className={styles.title}>{expense.title}</span>
        </OverflowTooltip>
        <OverflowTooltip content={meta}>
          <span className={styles.meta}>{meta}</span>
        </OverflowTooltip>
      </div>
      <div className={styles.share}>
        {change === 0 ? (
          <span className={styles.shareLabel}>{t("splits.expenses.notInvolved")}</span>
        ) : (
          <>
            <span className={expenseShareVariants({ tone: change > 0 ? "positive" : "negative" })}>
              {formatSigned(change, money)}
            </span>
            <span className={styles.shareLabel}>
              {change > 0 ? t("splits.expenses.lent") : t("splits.expenses.borrowed")}
            </span>
          </>
        )}
      </div>
      <div className={styles.menuSlot}>
        {isAuthor && (
          <RowMenu label={t("splits.expenses.rowActions", { title: expense.title })} title={expense.title}>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden="true" />
              {t("splits.actions.edit")}
            </DropdownMenuItem>
            <DropdownMenuItem className={styles.destructiveItem} onSelect={onDelete}>
              <Trash2 aria-hidden="true" />
              {t("splits.actions.delete")}
            </DropdownMenuItem>
          </RowMenu>
        )}
      </div>
    </li>
  );
};
