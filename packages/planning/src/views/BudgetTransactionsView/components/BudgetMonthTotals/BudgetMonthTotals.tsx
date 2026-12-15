import { useMoneyFormatter } from "@flaner/shared/hooks";
import { MonthTotalsRow } from "../../../../components/MonthTotalsRow";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { signedAmount, type MonthTotals } from "../../../../utils/monthLedger";

export type BudgetMonthTotalsProps = { totals: MonthTotals; mainCurrency: string };

/** The month's income, expenses and balance under the page title ("+8 950,00 zł −3 860,38 zł balance …"). */
export const BudgetMonthTotals = ({ totals, mainCurrency }: BudgetMonthTotalsProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();

  return (
    <MonthTotalsRow
      totals={[
        // Income always carries its sign, so in and out read without their labels
        {
          label: t("budget.monthTotals.income"),
          value: `+${format(totals.income, mainCurrency)}`,
          tone: "success",
          labelHidden: true,
        },
        {
          label: t("budget.monthTotals.expenses"),
          value: format(signedAmount("expense", totals.expenses), mainCurrency),
          labelHidden: true,
        },
        { label: t("budget.monthTotals.balance"), value: format(totals.balance, mainCurrency) },
      ]}
    />
  );
};
