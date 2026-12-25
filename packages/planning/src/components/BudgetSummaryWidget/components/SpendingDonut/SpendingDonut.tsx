import { useMoneyFormatter } from "@flaner/shared/hooks";
import { fromMinorUnits } from "@flaner/shared/utils";
import { DonutChart, type DonutChartSegment } from "@flaner/ui-components";
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import type { BudgetMonth } from "../../../../api/budget";
import { useHiddenAmounts } from "../../../../hooks/useHiddenAmounts";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SpendingBreakdown } from "../../../../utils/budgetSummary";
import { spendingLink } from "../../spendingLink";

const OTHERS_ID = "others";
/** Characters that fit in the hole of the smallest donut in each place (donutVariants) */
const MAX_LENGTH = { beside: 9, under: 8 };

/** The most exact way to write amounts of up to `largest` that fits in the middle of the donut */
const useFittingFormatter = (largest: number, currency: string, maxLength: number) => {
  const { i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const formatters = [
    (value: number) => format(value, currency),
    ...[{ maximumFractionDigits: 0 }, { notation: "compact" } as const].map((options) => {
      const { format: formatShort } = new Intl.NumberFormat(i18n.language, { style: "currency", currency, ...options });
      return (value: number) => formatShort(fromMinorUnits(value));
    }),
  ];
  return formatters.find((candidate) => candidate(largest).length <= maxLength) ?? formatters[formatters.length - 1];
};

export type SpendingDonutProps = {
  breakdown: SpendingBreakdown;
  month: BudgetMonth;
  monthName: string;
  currency: string;
  /** In the column of the totals beside the categories, otherwise between them */
  isBeside: boolean;
  className?: string;
};

/** The Budget Summary's donut without its drill-down: a slice opens its transactions. Loaded lazily: it brings d3. */
const SpendingDonut = ({ breakdown, month, monthName, currency, isBeside, className }: SpendingDonutProps): ReactNode => {
  const { t } = usePlanningTranslations();
  const navigate = useNavigate();
  const isHidden = useHiddenAmounts();
  const formatAmount = useFittingFormatter(breakdown.total, currency, MAX_LENGTH[isBeside ? "beside" : "under"]);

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
    <DonutChart
      className={className}
      label={t("budget.summary.spending.chartLabel", { month: monthName })}
      segments={segments}
      formatValue={isHidden ? () => "•••" : formatAmount}
      totalLabel={t("budget.summary.spending.spent")}
      onDrillChange={() => {}}
      onSegmentSelect={({ id }) =>
        void navigate(spendingLink(month, id === OTHERS_ID ? breakdown.others.map((category) => category.id) : [id]))
      }
    />
  );
};

export default SpendingDonut;
