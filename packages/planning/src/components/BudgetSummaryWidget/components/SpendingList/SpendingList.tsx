import { cn } from "@flaner/shared/utils";
import { OverflowTooltip } from "@flaner/ui-components";
import { CircleHelp } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router";
import type { BudgetMonth } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS } from "../../../../utils/budgetCategoryIcons";
import type { SpendingCategory } from "../../../../utils/budgetSummary";
import { BudgetAmount, BudgetAmountGroup } from "../../../BudgetAmounts";
import { spendingLink } from "../../spendingLink";
import { shareVariants, spendingListStyles as styles, spendingListVariants } from "./SpendingList.styles";

export type SpendingListProps = {
  /** The ones that fit, the largest first */
  categories: SpendingCategory[];
  /** All expenses of the month */
  total: number;
  month: BudgetMonth;
  currency: string;
  /** Beside the totals, otherwise under them */
  isBeside: boolean;
  /** No room for icons and percentages */
  isNarrow: boolean;
};

/** The largest expense categories of the month; each opens its transactions. */
export const SpendingList = ({ categories, total, month, currency, isBeside, isNarrow }: SpendingListProps) => {
  const { t, i18n } = usePlanningTranslations();
  const titleId = useId();
  const percent = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 0 });
  const formatShare = (share: number) => (share < 0.005 ? `<${percent.format(0.01)}` : percent.format(share));

  return (
    <section aria-labelledby={titleId} className={spendingListVariants({ isBeside })}>
      <h3 id={titleId} className={styles.title}>
        {t("budgetSummaryWidget.categories")}
      </h3>
      <BudgetAmountGroup amounts={categories.map(({ amount }) => amount)}>
        <ul>
          {categories.map(({ id, category, amount }) => {
            const name = category?.name ?? t("budget.summary.spending.uncategorized");
            const Icon = category ? BUDGET_CATEGORY_ICON_COMPONENTS[category.icon] : CircleHelp;
            const color = category && BUDGET_CATEGORY_COLOR_CLASSES[category.color];
            const share = amount / total;
            return (
              <li key={id}>
                <Link to={spendingLink(month, [id])} className={styles.row}>
                  {!isNarrow && (
                    <span aria-hidden="true" className={cn(styles.tile, color ?? styles.uncategorizedTile)}>
                      <Icon />
                    </span>
                  )}
                  <span className={styles.body}>
                    <span className={styles.line}>
                      <OverflowTooltip content={name}>
                        <span className={styles.name}>{name}</span>
                      </OverflowTooltip>
                      <BudgetAmount value={amount} currency={currency} />
                      <span className={shareVariants({ isNarrow })}>{formatShare(share)}</span>
                    </span>
                    <span aria-hidden="true" className={cn(styles.track, color ?? styles.uncategorizedBar)}>
                      <span className={styles.bar} style={{ width: `${share * 100}%` }} />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </BudgetAmountGroup>
    </section>
  );
};
