import { cn } from "@flaner/shared/utils";
import { OverflowTooltip, PlanProgressBar } from "@flaner/ui-components";
import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Trans } from "react-i18next";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { planProgress, type PlannerMonth } from "../../../../utils/plannerMonth";
import { BudgetAmount, BudgetAmountGroup } from "../../../BudgetAmounts";
import { useIsWide } from "../../../CalendarWidget/useIsWide";
import { usePercentFormatter } from "../../usePercentFormatter";
import { planTotalsStyles as styles, planTotalsListVariants } from "./PlanTotals.styles";

/** In rem: from here the labels name the month and the caption says it all */
const WIDE_FROM = 20;

type TotalProps = { label: string; isOver?: boolean; children: ReactNode };

const Total = ({ label, isOver, children }: TotalProps) => (
  <div className="min-w-0">
    <OverflowTooltip content={label}>
      <dt className={cn(styles.label, isOver && styles.overLabel)}>
        {isOver && <TriangleAlert aria-hidden="true" />}
        <span className={styles.labelText}>{label}</span>
      </dt>
    </OverflowTooltip>
    <dd className="min-w-0">{children}</dd>
  </div>
);

export type PlanTotalsProps = {
  planner: PlannerMonth;
  currency: string;
  monthName: string;
  /** Today included */
  daysLeft: number;
  isSmall: boolean;
};

/** What is left of the month's plan, counted as in the Planner's header, with a bar and the days left in the month. */
export const PlanTotals = ({ planner, currency, monthName, daysLeft, isSmall }: PlanTotalsProps) => {
  const { t } = usePlanningTranslations();
  const formatPercent = usePercentFormatter();
  const { ref, isWide } = useIsWide(WIDE_FROM);

  const { planned, outsideSpent } = planner;
  const { spentInPlanned, left } = planProgress(planner);
  const isOver = left < 0;
  const share = planned > 0 ? spentInPlanned / planned : 0;

  const leftLabel = isWide ? t("budgetPlannerWidget.leftOfMonth", { month: monthName }) : t("budgetPlannerWidget.left");
  const spent = <BudgetAmount value={spentInPlanned} currency={currency} size="note" tone="muted" />;
  const limit = <BudgetAmount value={planned} currency={currency} size="note" tone="muted" />;
  const isShortCaption = isSmall && !isWide;
  const captionEnd = isSmall
    ? t(isWide ? "budgetPlannerWidget.daysLeft" : "budgetPlannerWidget.days", { count: daysLeft })
    : formatPercent(share);

  return (
    <div ref={ref} className={styles.root}>
      <BudgetAmountGroup amounts={[left, outsideSpent]}>
        <dl className={planTotalsListVariants({ isSmall })}>
          <Total label={isOver ? t("budgetPlannerWidget.overPlan") : leftLabel} isOver={isOver}>
            <BudgetAmount
              value={Math.abs(left)}
              currency={currency}
              size={isSmall ? "lead" : "column"}
              tone={isOver ? "danger" : "default"}
            />
          </Total>
          {!isSmall && (
            <>
              <Total label={t("budgetPlannerWidget.outside")}>
                <BudgetAmount value={outsideSpent} currency={currency} size="column" />
              </Total>
              <Total label={t(isWide ? "budgetPlannerWidget.monthEnds" : "budgetPlannerWidget.monthEndsShort")}>
                <span className={styles.days}>{t("budgetPlannerWidget.days", { count: daysLeft })}</span>
              </Total>
            </>
          )}
        </dl>
      </BudgetAmountGroup>
      {/* In percent, so that it holds no amounts while they are hidden */}
      <PlanProgressBar
        className={styles.bar}
        value={share * 100}
        max={100}
        label={t("budgetPlannerWidget.used")}
        valueText={formatPercent(share)}
      />
      {/* The key: another caption is measured anew */}
      <BudgetAmountGroup key={String(isShortCaption)} amounts={[spentInPlanned, planned]} className={styles.caption}>
        <span className={styles.used}>
          {isShortCaption ? (
            <Trans t={t} i18nKey="budgetPlannerWidget.ofLimit" components={{ limit }} />
          ) : (
            <Trans t={t} i18nKey="budgetPlannerWidget.spentOf" components={{ spent, limit }} />
          )}
        </span>
        <OverflowTooltip content={captionEnd}>
          <span className={styles.captionEnd}>{captionEnd}</span>
        </OverflowTooltip>
      </BudgetAmountGroup>
    </div>
  );
};
