import { useIsMobile, useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { BarChart, ChartContainer, Select, type BarChartSeries, type ChartColor } from "@flaner/ui-components";
import { getDaysInMonth, parseISO } from "date-fns";
import { Equal, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import type { BudgetCategoryTree, BudgetCategoryType } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import {
  categorySeries,
  categoryStats,
  defaultAnalysisCategory,
  type AnalysisCategory,
  type RangeMonth,
} from "../../../../utils/budgetAnalysis";
import { monthOfDate } from "../../../../utils/monthLedger";
import { UNCATEGORIZED_FILTER } from "../../../../utils/transactionFilters";
import { summaryCategoryCardStyles as styles } from "./SummaryCategoryCard.styles";

const TYPES: BudgetCategoryType[] = ["expense", "income"];

type Direction = "more" | "less" | "same";

const ARROWS: Record<Direction, LucideIcon> = { more: TrendingUp, less: TrendingDown, same: Equal };

const directionOf = (change: number): Direction => (change > 0 ? "more" : change < 0 ? "less" : "same");

/** One pickable category: its Select value, label and bar colour. */
type CategoryChoice = { value: string; label: string; name: string; color: ChartColor; category: AnalysisCategory };

const valueOf = ({ type, id }: AnalysisCategory) => `${type}:${id}`;

export type SummaryCategoryCardProps = {
  /** The range's month ledgers, oldest first, ending on the current month. */
  range: RangeMonth[];
  categories: BudgetCategoryTree;
  /** The range as a label, e.g. "Jun – Nov 2026". */
  rangeLabel: string;
  /** Today, `YYYY-MM-DD` (the current month's "day N of M"). */
  today: string;
  mainCurrency: string;
};

/**
 * Category analysis: one category or subcategory (expenses or income) picked in a dropdown, its amount per month of
 * the range as bars, and the current month against the previous one and against the average of the earlier months.
 */
export const SummaryCategoryCard = ({ range, categories, rangeLabel, today, mainCurrency }: SummaryCategoryCardProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const isMobile = useIsMobile();

  const groups = useMemo(
    () =>
      TYPES.map((type) => {
        const choices: CategoryChoice[] = categories[type].flatMap((category) => [
          {
            value: valueOf({ type, id: category.id }),
            label: category.name,
            name: category.name,
            color: category.color,
            category: { type, id: category.id },
          },
          ...category.subcategories.map((subcategory) => ({
            value: valueOf({ type, id: subcategory.id }),
            label: t("budget.summary.analysis.category.subcategoryName", {
              category: category.name,
              subcategory: subcategory.name,
            }),
            name: subcategory.name,
            color: category.color,
            category: { type, id: subcategory.id },
          })),
        ]);
        const uncategorized = t("budget.summary.spending.uncategorized");
        choices.push({
          value: valueOf({ type, id: UNCATEGORIZED_FILTER }),
          label: uncategorized,
          name: uncategorized,
          color: "muted",
          category: { type, id: UNCATEGORIZED_FILTER },
        });
        return { label: t(`budget.summary.analysis.category.${type}`), choices };
      }),
    [categories, t],
  );
  const choices = groups.flatMap((group) => group.choices);
  // No expenses in the range: the first category with any amount (e.g. income), else the first one
  const [selectedValue, setSelectedValue] = useState(() => {
    const largest = defaultAnalysisCategory(range, categories);
    if (largest) return valueOf(largest);
    const withAmounts = choices.find((choice) =>
      categorySeries(range, categories, choice.category).some((point) => point.amount > 0),
    );
    return (withAmounts ?? choices[0]).value;
  });
  // A category deleted meanwhile falls back to the first choice
  const selected = choices.find((choice) => choice.value === selectedValue) ?? choices[0];
  const series = categorySeries(range, categories, selected.category);
  const stats = categoryStats(range, series);
  const isExpense = selected.category.type === "expense";

  const options = groups.map((group) => ({
    label: group.label,
    options: group.choices.map(({ value, label }) => ({ value, label })),
  }));
  const select = (
    <Select
      aria-label={t("budget.summary.analysis.category.label")}
      options={options}
      value={{ value: selected.value, label: selected.label }}
      onChange={(option) => option && setSelectedValue(option.value)}
      isSearchable={false}
      containerClassName={styles.select}
    />
  );

  const monthName = (month: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.language, options).format(parseISO(`${month}-01`));
  const currentMonth = series.at(-1)?.month ?? monthOfDate(today);
  const previousMonth = series.at(-2)?.month ?? currentMonth;
  const percent = new Intl.NumberFormat(i18n.language, {
    style: "percent",
    signDisplay: "exceptZero",
    maximumFractionDigits: 0,
  });
  const signed = (amount: number) => `${amount > 0 ? "+" : ""}${format(amount, mainCurrency)}`;

  const change = (key: "previous" | "average", amount: number, base: number, month: string) => {
    const direction = directionOf(amount);
    const Arrow = ARROWS[direction];
    // Spending more is bad, earning more is good; the words always say which way
    const tone =
      direction === "same" ? undefined : (direction === "more") === isExpense ? styles.bad : styles.good;
    const words = t(`budget.summary.analysis.category.${key}.${direction}`, { month });
    return (
      <div className={styles.stat}>
        <span className={styles.statLabel}>{t(`budget.summary.analysis.category.${key}.label`, { month })}</span>
        <span className={styles.statValue}>{signed(amount)}</span>
        <span className={cn(styles.statSub, tone)}>
          <Arrow aria-hidden="true" />
          {base > 0
            ? t("budget.summary.analysis.category.changeWithPercent", { percent: percent.format(amount / base), words })
            : words}
        </span>
      </div>
    );
  };

  const averageMonths = stats.averageMonths;
  const averageRange =
    averageMonths.length > 0
      ? new Intl.DateTimeFormat(i18n.language, { month: "short", year: "numeric" }).formatRange(
          parseISO(`${averageMonths[0]}-01`),
          parseISO(`${averageMonths[averageMonths.length - 1]}-01`),
        )
      : "";
  const barSeries: BarChartSeries[] = [{ id: "amount", label: selected.name, color: selected.color }];
  const hasAmounts = series.some((point) => point.amount > 0);

  return (
    <ChartContainer
      title={t("budget.summary.analysis.category.title")}
      description={t("budget.summary.analysis.category.description", { category: selected.label, range: rangeLabel })}
      actions={isMobile ? undefined : select}
      legend={hasAmounts ? barSeries : undefined}
    >
      <div className={styles.body}>
        {isMobile && select}
        {hasAmounts ? (
          <>
            <div className={styles.stats}>
              <div className={cn(styles.stat, styles.currentStat)}>
                <span className={styles.statLabel}>
                  {t("budget.summary.analysis.category.soFar", { month: monthName(currentMonth, { month: "long" }) })}
                </span>
                <span className={styles.statValue}>{format(stats.current, mainCurrency)}</span>
                <span className={styles.statSub}>
                  {t("budget.summary.analysis.category.dayOf", {
                    day: Number(today.slice(8, 10)),
                    days: getDaysInMonth(parseISO(`${currentMonth}-01`)),
                  })}
                </span>
              </div>
              {change("previous", stats.previousChange, stats.previous, monthName(previousMonth, { month: "long" }))}
              {stats.average !== null &&
                stats.averageChange !== null &&
                change("average", stats.averageChange, stats.average, "")}
            </div>
            <div className={styles.chart}>
              <BarChart
                label={t("budget.summary.analysis.category.chartLabel", { category: selected.label, range: rangeLabel })}
                groups={series.map(({ month, amount }) => ({
                  id: month,
                  label: monthName(month, { month: "short" }),
                  values: { amount },
                }))}
                series={barSeries}
                formatValue={(value) => format(value, mainCurrency)}
                highlightedId={currentMonth}
              />
            </div>
            <p className={styles.caption}>
              {stats.average === null
                ? t("budget.summary.analysis.category.noAverage")
                : t("budget.summary.analysis.category.averageCaption", {
                    amount: format(stats.average, mainCurrency),
                    months: averageRange,
                  })}
            </p>
          </>
        ) : (
          <p className={styles.empty}>
            {t("budget.summary.analysis.category.empty", { category: selected.label })}
          </p>
        )}
      </div>
    </ChartContainer>
  );
};
