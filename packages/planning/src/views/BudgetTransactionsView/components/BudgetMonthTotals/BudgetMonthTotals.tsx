import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { signedAmount, type MonthTotals } from "../../../../utils/monthLedger";
import { budgetMonthTotalsStyles as styles } from "./BudgetMonthTotals.styles";

export type BudgetMonthTotalsProps = { totals: MonthTotals; mainCurrency: string };

/**
 * The month's income, expenses and balance in one line under the page title ("+8 950,00 zł −3 860,38 zł balance …").
 * Spans only: it sits in the page header's description paragraph.
 */
export const BudgetMonthTotals = ({ totals, mainCurrency }: BudgetMonthTotalsProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const expenses = format(signedAmount("expense", totals.expenses), mainCurrency);

  return (
    <span role="group" aria-label={t("budget.monthTotals.label")} className={styles.root}>
      {/* Income always carries its sign, so in and out read without their labels (kept for screen readers) */}
      <span className={cn(styles.value, styles.income)}>
        <span className="sr-only">{t("budget.monthTotals.income")} </span>+{format(totals.income, mainCurrency)}
      </span>
      <span className={styles.value}>
        <span className="sr-only">{t("budget.monthTotals.expenses")} </span>
        {expenses}
      </span>
      <span className={styles.item}>
        <span className={styles.label}>{t("budget.monthTotals.balance")}</span>
        <span className={styles.value}>{format(totals.balance, mainCurrency)}</span>
      </span>
    </span>
  );
};
