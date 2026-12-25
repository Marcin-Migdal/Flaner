import { cn } from "@flaner/shared/utils";
import { OverflowTooltip, PlanProgressBar } from "@flaner/ui-components";
import { TriangleAlert } from "lucide-react";
import { Trans } from "react-i18next";
import { Link } from "react-router";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../../../utils/budgetCategoryIcons";
import { BudgetAmount, BudgetAmountGroup } from "../../../BudgetAmounts";
import { useIsWide } from "../../../CalendarWidget/useIsWide";
import { CategoryPath } from "../../../CategoryPath";
import type { LimitShare } from "../../sortByShare";
import { usePercentFormatter } from "../../usePercentFormatter";
import { limitListStyles as styles } from "./LimitList.styles";

/** In rem: from here a row has room for an icon and amounts, below only for the share */
const WIDE_FROM = 14;

type LimitRowProps = { limit: LimitShare; currency: string; isWide: boolean };

/** A limit, how much of it is used and a bar; leads to the Planner. */
const LimitRow = ({ limit: { category, subcategory, spent, limit, exceeded, share }, currency, isWide }: LimitRowProps) => {
  const { t } = usePlanningTranslations();
  const formatPercent = usePercentFormatter();
  const Icon = BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(category, subcategory)];

  const renderValue = () => {
    if (!isWide) {
      return (
        <>
          {exceeded && <span className="sr-only">{t("budgetPlannerWidget.exceeded")}</span>}
          {formatPercent(share)}
        </>
      );
    }
    return (
      <span className={styles.amounts}>
        {exceeded ? (
          <Trans
            t={t}
            i18nKey="budgetPlannerWidget.overBy"
            components={{ amount: <BudgetAmount value={spent - limit} currency={currency} size="note" tone="danger" /> }}
          />
        ) : (
          <Trans
            t={t}
            i18nKey="budgetPlannerWidget.spentOf"
            components={{
              spent: <BudgetAmount value={spent} currency={currency} size="note" tone="muted" />,
              limit: <BudgetAmount value={limit} currency={currency} size="note" tone="muted" />,
            }}
          />
        )}
      </span>
    );
  };

  return (
    <Link to="/planning/budget/planner" className={styles.row}>
      <span className={styles.line}>
        {isWide && (
          <span className={cn(styles.icon, BUDGET_CATEGORY_COLOR_CLASSES[category.color])}>
            <Icon aria-hidden="true" />
          </span>
        )}
        <CategoryPath category={category.name} subcategory={subcategory?.name} className={styles.name} />
        <span className={cn(styles.value, exceeded && styles.exceeded)}>
          {exceeded && <TriangleAlert aria-hidden="true" />}
          {renderValue()}
        </span>
      </span>
      {/* In percent, so that it holds no amounts while they are hidden */}
      <PlanProgressBar
        size="sm"
        value={share * 100}
        max={100}
        color={category.color}
        label={subcategory?.name ?? category.name}
        valueText={formatPercent(share)}
      />
    </Link>
  );
};

export type LimitListProps = {
  limits: LimitShare[];
  /** Spending without a limit, as the last row; left out: no such row */
  outsideSpent?: number;
  currency: string;
  hasHeading: boolean;
};

/** The limits closest to being exceeded, and in a small widget Outside the plan. */
export const LimitList = ({ limits, outsideSpent, currency, hasHeading }: LimitListProps) => {
  const { t } = usePlanningTranslations();
  const { ref, isWide } = useIsWide(WIDE_FROM);
  const title = t("budgetPlannerWidget.limits");
  const outsideLabel = t("budgetPlannerWidget.outside");
  const amounts = [...limits.flatMap(({ spent, limit }) => [spent, limit]), outsideSpent ?? 0];

  return (
    <div ref={ref} className={styles.root}>
      {hasHeading && <h3 className={styles.heading}>{title}</h3>}
      {/* The key: other contents of the rows are measured anew */}
      <BudgetAmountGroup key={String(isWide)} amounts={amounts}>
        {limits.length === 0 ? (
          <p className={styles.empty}>{t("budgetPlannerWidget.noLimits")}</p>
        ) : (
          <ul aria-label={title}>
            {limits.map((limit) => (
              <li key={limit.id}>
                <LimitRow limit={limit} currency={currency} isWide={isWide} />
              </li>
            ))}
          </ul>
        )}
        {outsideSpent !== undefined && (
          <div className={styles.outside}>
            <OverflowTooltip content={outsideLabel}>
              <span className={styles.outsideLabel}>{outsideLabel}</span>
            </OverflowTooltip>
            <BudgetAmount value={outsideSpent} currency={currency} />
          </div>
        )}
      </BudgetAmountGroup>
    </div>
  );
};
