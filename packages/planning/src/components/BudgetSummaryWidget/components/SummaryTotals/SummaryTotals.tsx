import { OverflowTooltip } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { ArrowDownRight, ArrowUpRight, Equal } from "lucide-react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { MonthComparison } from "../../../../utils/budgetSummary";
import { signedAmount, type MonthTotals } from "../../../../utils/monthLedger";
import { BudgetAmount, BudgetAmountGroup, type BudgetAmountProps } from "../../../BudgetAmounts";
import type { TotalsForm } from "../../getSummaryLayout";
import {
  changeVariants,
  changeWordVariants,
  comparedToVariants,
  summaryTotalsStyles as styles,
  totalsVariants,
  totalVariants,
} from "./SummaryTotals.styles";

type Kind = "lead" | "column" | "row";

/** How the balance, then the other two, are drawn in each form */
const KINDS: Record<TotalsForm, { balance: Kind; other: Kind; size: BudgetAmountProps["size"] }> = {
  columns: { balance: "column", other: "column", size: "column" },
  stacked: { balance: "lead", other: "column", size: "row" },
  stackedNarrow: { balance: "lead", other: "row", size: "row" },
  beside: { balance: "row", other: "row", size: "column" },
};

type ChangeProps = { change: number; currency: string; kind: Kind };

const Change = ({ change, currency, kind }: ChangeProps) => {
  const { t } = usePlanningTranslations();
  if (change === 0) {
    return (
      <dd className={changeVariants({ kind })}>
        <Equal aria-hidden="true" className={styles.arrow} />
        <span className="truncate">{t("budgetSummaryWidget.changeNone")}</span>
      </dd>
    );
  }
  const Arrow = change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <dd className={changeVariants({ kind })}>
      <Arrow aria-hidden="true" className={styles.arrow} />
      <span className={changeWordVariants({ kind })}>
        {t(change > 0 ? "budgetSummaryWidget.changeUp" : "budgetSummaryWidget.changeDown")}{" "}
      </span>
      <BudgetAmount value={Math.abs(change)} currency={currency} size="change" tone="muted" />
    </dd>
  );
};

export type SummaryTotalsProps = {
  form: TotalsForm;
  totals: MonthTotals;
  comparison: MonthComparison | null;
  monthName: string;
  currency: string;
};

/** The balance, income and expenses of the month, each with its change against the previous one. */
export const SummaryTotals = ({ form, totals, comparison, monthName, currency }: SummaryTotalsProps) => {
  const { t, i18n } = usePlanningTranslations();
  const change = comparison?.change;
  const { balance, other, size } = KINDS[form];
  const items: (Pick<BudgetAmountProps, "value" | "tone" | "size"> & { label: string; change?: number; kind: Kind })[] = [
    {
      label: t("budgetSummaryWidget.balance", { month: monthName }),
      value: totals.balance,
      change: change?.balance,
      kind: balance,
      size: balance === "lead" ? "lead" : size,
    },
    { label: t("budgetSummaryWidget.income"), value: totals.income, change: change?.income, tone: "income", kind: other, size },
    {
      label: t("budgetSummaryWidget.expenses"),
      value: signedAmount("expense", totals.expenses),
      change: change?.expenses,
      kind: other,
      size,
    },
  ];

  const isNarrow = form === "stackedNarrow";
  const comparedTo =
    comparison &&
    t(isNarrow ? "budgetSummaryWidget.comparedToShort" : "budgetSummaryWidget.comparedTo", {
      date: new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: isNarrow ? "short" : "long" }).format(
        parseISO(comparison.upTo),
      ),
    });

  return (
    <BudgetAmountGroup amounts={items.flatMap((item) => [item.value, item.change ?? 0])}>
      <dl className={totalsVariants({ form })}>
        {items.map((item) => (
          <div key={item.label} className={totalVariants({ kind: item.kind })}>
            <OverflowTooltip content={item.label}>
              <dt data-fit={item.kind === "row" ? "label" : undefined} className={styles.label}>
                {item.label}
              </dt>
            </OverflowTooltip>
            <dd className={styles.value}>
              <BudgetAmount value={item.value} currency={currency} tone={item.tone} size={item.size} />
            </dd>
            {item.change !== undefined && <Change change={item.change} currency={currency} kind={item.kind} />}
          </div>
        ))}
      </dl>
      {comparedTo && (
        <OverflowTooltip content={comparedTo}>
          <p className={comparedToVariants({ isBeside: form === "beside" })}>{comparedTo}</p>
        </OverflowTooltip>
      )}
    </BudgetAmountGroup>
  );
};
