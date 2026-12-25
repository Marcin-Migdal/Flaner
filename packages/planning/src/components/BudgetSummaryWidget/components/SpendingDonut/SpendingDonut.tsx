import { useMoneyFormatter } from "@flaner/shared/hooks";
import { fromMinorUnits } from "@flaner/shared/utils";
import { DonutChart, type DonutChartSegment } from "@flaner/ui-components";
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import type { BudgetMonth } from "../../../../api/budget";
import { useHiddenAmounts } from "../../../../hooks/useHiddenAmounts";
import { useIsWide } from "../../../CalendarWidget/useIsWide";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SpendingBreakdown } from "../../../../utils/budgetSummary";
import { formatShortened } from "../../../BudgetAmounts";
import { spendingLink } from "../../spendingLink";

const OTHERS_ID = "others";
/** From this width in rem the hole holds longer amounts */
const WIDE_FROM = 11.5;
/** Characters that fit in the hole */
const MAX_LENGTH = { wide: 10, narrow: 8 };

/** The most exact way to write amounts of up to `largest` that fits in the middle of the donut */
const useFittingFormatter = (largest: number, currency: string, maxLength: number) => {
  const { i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const formatters = [
    (value: number) => format(value, currency),
    (value: number) => formatShortened(value, currency, i18n.language, "rounded"),
    (value: number) => formatShortened(value, currency, i18n.language, "short"),
  ];
  // "2.9M": the totals next to the donut name the currency
  const withoutCurrency = new Intl.NumberFormat(i18n.language, { notation: "compact" });
  return formatters.find((candidate) => candidate(largest).length <= maxLength) ?? ((value: number) => withoutCurrency.format(fromMinorUnits(value)));
};

export type SpendingDonutProps = {
  breakdown: SpendingBreakdown;
  month: BudgetMonth;
  monthName: string;
  currency: string;
  className?: string;
};

/** The Budget Summary's donut without its drill-down: a slice opens its transactions. Loaded lazily: it brings d3. */
const SpendingDonut = ({ breakdown, month, monthName, currency, className }: SpendingDonutProps): ReactNode => {
  const { t } = usePlanningTranslations();
  const navigate = useNavigate();
  const { ref, isWide } = useIsWide(WIDE_FROM);
  const isHidden = useHiddenAmounts();
  const formatAmount = useFittingFormatter(breakdown.total, currency, MAX_LENGTH[isWide ? "wide" : "narrow"]);

  const segments: DonutChartSegment[] = breakdown.top.map(({ id, category, amount }) => ({
    id,
    label: category?.name ?? t("budget.summary.spending.uncategorized"),
    value: amount,
    color: category?.color ?? "muted",
  }));
  if (breakdown.others.length > 0) {
    segments.push({ id: OTHERS_ID, label: t("budget.summary.spending.others"), value: breakdown.othersAmount, color: "muted" });
  }

  return (
    <div ref={ref} className={className}>
      <DonutChart
        label={t("budget.summary.spending.chartLabel", { month: monthName })}
        segments={segments}
        formatValue={isHidden ? () => "•••" : formatAmount}
        totalLabel={t("budget.summary.spending.spent")}
        onDrillChange={() => {}}
        onSegmentSelect={({ id }) =>
          void navigate(spendingLink(month, id === OTHERS_ID ? breakdown.others.map((category) => category.id) : [id]))
        }
      />
    </div>
  );
};

export default SpendingDonut;
