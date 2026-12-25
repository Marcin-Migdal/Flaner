import type { WidgetProps } from "@flaner/shared/types";
import { buttonVariants, EmptyState, OverflowTooltip } from "@flaner/ui-components";
import { PiggyBank } from "lucide-react";
import { Link } from "react-router";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BudgetWidget, budgetWidgetMeta } from "../BudgetWidget";
import { useIsWide } from "../CalendarWidget/useIsWide";
import { budgetPlannerWidgetStyles as styles, planListsVariants } from "./BudgetPlannerWidget.styles";
import { LimitList } from "./components/LimitList";
import { PlanTotals } from "./components/PlanTotals";
import { RecurringList } from "./components/RecurringList";
import { fitPlan } from "./fitPlan";
import { usePlannerWidgetMonth, type PlanMonth } from "./usePlannerWidgetMonth";

const META = budgetWidgetMeta("budget-planner");

/** In rem: from here a large widget has the recurring expenses beside the limits */
const COLUMNS_FROM = 26;

const NoPlan = ({ monthName }: { monthName: string }) => {
  const { t } = usePlanningTranslations();
  return (
    <EmptyState
      size="compact"
      icon={<PiggyBank aria-hidden="true" />}
      title={t("budgetPlannerWidget.noPlan", { month: monthName })}
      action={
        <Link to="/planning/budget/planner" className={buttonVariants({ variant: "outline" })}>
          {t("budgetPlannerWidget.planMonth")}
        </Link>
      }
    />
  );
};

type PlanProps = Required<Pick<WidgetProps, "size" | "contentHeight">> & {
  plan: PlanMonth;
  monthName: string;
};

const Plan = ({ size, contentHeight, plan, monthName }: PlanProps) => {
  const { t } = usePlanningTranslations();
  const { ref, isWide } = useIsWide(COLUMNS_FROM);
  const { planner, mainCurrency, hasTransactions, daysLeft, limits, upcoming } = plan;
  const isSmall = size === "small";
  const isColumns = size === "large" && isWide && upcoming.length > 0;
  const fit = fitPlan({
    contentHeight,
    hasNote: !hasTransactions,
    // A sentence takes the place of one
    limitCount: Math.max(1, limits.length),
    // The other sizes have it among the totals
    hasOutside: isSmall && planner.outsideSpent > 0,
    recurringCount: upcoming.length,
    isColumns,
  });
  const note = t("budgetWidget.noTransactions", { month: monthName });

  return (
    <div ref={ref}>
      <PlanTotals planner={planner} currency={mainCurrency} monthName={monthName} daysLeft={daysLeft} isSmall={isSmall} />
      {fit.showsNote && (
        <OverflowTooltip content={note}>
          <p className={styles.note}>{note}</p>
        </OverflowTooltip>
      )}
      <div className={planListsVariants({ isColumns })}>
        {fit.limits > 0 && (
          <LimitList
            limits={limits.slice(0, fit.limits)}
            outsideSpent={fit.showsOutside ? planner.outsideSpent : undefined}
            currency={mainCurrency}
            hasHeading={isColumns}
          />
        )}
        {fit.recurring > 0 && <RecurringList upcoming={upcoming.slice(0, fit.recurring)} currency={mainCurrency} isColumn={isColumns} />}
      </div>
    </div>
  );
};

type ContentProps = Required<Pick<WidgetProps, "size" | "contentHeight" | "skeleton" | "isOffline">>;

const Content = ({ size, contentHeight, skeleton, isOffline }: ContentProps) => {
  const { monthName, data } = usePlannerWidgetMonth(META, isOffline);

  if (!data) return skeleton;
  if (!data.plan) return <NoPlan monthName={monthName} />;
  return <Plan size={size} contentHeight={contentHeight} plan={data.plan} monthName={monthName} />;
};

/** The Budget Planner on Start: what is left of this month's plan (loaded by core through the `./BudgetPlannerWidget` expose). */
export const BudgetPlannerWidget = ({
  size = "medium",
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
}: WidgetProps) => (
  <BudgetWidget meta={META} skeleton={skeleton} onHeaderChange={onHeaderChange}>
    <Content size={size} contentHeight={contentHeight} skeleton={skeleton} isOffline={isOffline} />
  </BudgetWidget>
);

export default BudgetPlannerWidget;
