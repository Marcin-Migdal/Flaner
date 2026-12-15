import { useMoneyFormatter } from "@flaner/shared/hooks";
import { MonthTotalsRow } from "../../../../components/MonthTotalsRow";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { PlannerMonth } from "../../../../utils/plannerMonth";

export type PlannerMonthHeaderProps = { planner: PlannerMonth; mainCurrency: string };

/** The month's plan under the page title: planned, spent in planned categories, spent overall and what is left. */
export const PlannerMonthHeader = ({ planner, mainCurrency }: PlannerMonthHeaderProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const { planned, spent, outsideSpent } = planner;
  const spentInPlanned = spent - outsideSpent;
  const left = planned - spentInPlanned;

  return (
    <MonthTotalsRow
      totals={[
        { label: t("budget.planner.monthHeader.planned"), value: format(planned, mainCurrency) },
        { label: t("budget.planner.monthHeader.spentInPlanned"), value: format(spentInPlanned, mainCurrency) },
        { label: t("budget.planner.monthHeader.spentOverall"), value: format(spent, mainCurrency) },
        {
          label: t("budget.planner.stats.left"),
          value: format(left, mainCurrency),
          tone: left < 0 ? "danger" : undefined,
        },
      ]}
    />
  );
};
