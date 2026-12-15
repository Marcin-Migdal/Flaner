import { cn } from "@flaner/shared/utils";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { monthTotalsRowStyles as styles } from "./MonthTotalsRow.styles";

export type MonthTotal = {
  label: string;
  /** The formatted amount. */
  value: string;
  tone?: "success" | "danger";
  /** The amount reads without its label, kept for screen readers. */
  labelHidden?: boolean;
};

export type MonthTotalsRowProps = { totals: MonthTotal[] };

/**
 * A month's amounts in one quiet line under the page title, in Transactions and the Planner. Spans only: it sits in the
 * page header's description paragraph.
 */
export const MonthTotalsRow = ({ totals }: MonthTotalsRowProps) => {
  const { t } = usePlanningTranslations();

  return (
    <span role="group" aria-label={t("budget.monthTotals.label")} className={styles.root}>
      {totals.map(({ label, value, tone, labelHidden }) => (
        <span key={label} className={styles.item}>
          <span className={labelHidden ? "sr-only" : styles.label}>{label} </span>
          <span className={cn(styles.value, tone && styles[tone])}>{value}</span>
        </span>
      ))}
    </span>
  );
};
