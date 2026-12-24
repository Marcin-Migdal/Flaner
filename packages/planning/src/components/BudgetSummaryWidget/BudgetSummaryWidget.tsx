import type { WidgetProps } from "@flaner/shared/types";
import { OverflowTooltip } from "@flaner/ui-components";
import { useBudgetWidgetMonth } from "../../hooks/useBudgetWidgetMonth";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { signedAmount } from "../../utils/monthLedger";
import { BudgetAmount, BudgetAmountGroup, type BudgetAmountProps } from "../BudgetAmounts";
import { BudgetWidget, budgetWidgetMeta, NoTransactions } from "../BudgetWidget";
import { labelVariants, totalsVariants, totalVariants } from "./BudgetSummaryWidget.styles";

const META = budgetWidgetMeta("budget-summary");

type Total = Pick<BudgetAmountProps, "value" | "tone"> & { label: string };

type SummaryProps = Pick<WidgetProps, "size" | "skeleton" | "isOffline">;

/** This month's balance, income and expenses. */
const Summary = ({ size, skeleton, isOffline }: SummaryProps) => {
  const { t } = usePlanningTranslations();
  const { monthName, data } = useBudgetWidgetMonth(META);

  // Offline, an empty month may only mean that it is not saved on this device
  if (!data || (isOffline && data.transactions.length === 0)) return skeleton;
  if (data.transactions.length === 0) return <NoTransactions monthName={monthName} />;

  const { balance, income, expenses } = data.ledger.totals;
  const isSmall = size === "small";
  const totals: Total[] = [
    { label: t("budgetSummaryWidget.balance", { month: monthName }), value: balance },
    { label: t("budgetSummaryWidget.income"), value: income, tone: "income" },
    { label: t("budgetSummaryWidget.expenses"), value: signedAmount("expense", expenses) },
  ];

  return (
    <BudgetAmountGroup amounts={[balance, income, expenses]}>
      <dl className={totalsVariants({ isSmall })}>
        {totals.map(({ label, value, tone }, index) => {
          const kind = !isSmall ? "column" : index === 0 ? "lead" : "part";
          return (
            <div key={label} className={totalVariants({ kind })}>
              <OverflowTooltip content={label}>
                <dt data-fit={kind === "part" ? "label" : undefined} className={labelVariants({ kind })}>
                  {label}
                </dt>
              </OverflowTooltip>
              <dd className="min-w-0">
                <BudgetAmount value={value} currency={data.mainCurrency} tone={tone} size={kind === "part" ? "row" : kind} />
              </dd>
            </div>
          );
        })}
      </dl>
    </BudgetAmountGroup>
  );
};

/** The Budget Summary on Start (loaded by core through the `./BudgetSummaryWidget` expose). */
export const BudgetSummaryWidget = ({ size = "medium", skeleton = null, isOffline = false, onHeaderChange }: WidgetProps) => (
  <BudgetWidget meta={META} skeleton={skeleton} onHeaderChange={onHeaderChange}>
    <Summary size={size} skeleton={skeleton} isOffline={isOffline} />
  </BudgetWidget>
);

export default BudgetSummaryWidget;
