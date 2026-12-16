import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Card, CardDescription, CardHeader, CardTitle } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { ChevronRight, CircleHelp } from "lucide-react";
import { Link } from "react-router";
import { OverflowTooltip } from "../../../../components/OverflowTooltip";
import type { BudgetCategoryTree } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { OneOffExpense } from "../../../../utils/budgetAnalysis";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../../../utils/budgetCategoryIcons";
import { monthOfDate, resolveTransactionCategory } from "../../../../utils/monthLedger";
import { transactionsHref } from "../../../../utils/transactionFilters";
import { summaryLargestCardStyles as styles } from "./SummaryLargestCard.styles";

export type SummaryLargestCardProps = {
  expenses: OneOffExpense[];
  categories: BudgetCategoryTree;
  rangeLabel: string;
  mainCurrency: string;
};

/** Largest one-off expenses of the range (recurring payments left out); each row opens Transactions on its month. */
export const SummaryLargestCard = ({ expenses, categories, rangeLabel, mainCurrency }: SummaryLargestCardProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("budget.summary.analysis.largest.title")}</CardTitle>
        <CardDescription>{t("budget.summary.analysis.largest.description", { range: rangeLabel })}</CardDescription>
      </CardHeader>
      {expenses.length === 0 ? (
        <p className={styles.empty}>{t("budget.summary.analysis.largest.empty")}</p>
      ) : (
        <ol className={styles.list}>
          {expenses.map(({ transaction, amount }, index) => {
            const resolved = resolveTransactionCategory(categories, transaction);
            const Icon = resolved ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)] : CircleHelp;
            const categoryName =
              (resolved?.subcategory ?? resolved?.category)?.name ?? t("budget.summary.spending.uncategorized");
            return (
              <li key={transaction.id}>
                <Link to={transactionsHref(monthOfDate(transaction.date))} className={styles.row}>
                  <span className={styles.rank}>{index + 1}</span>
                  <span
                    className={cn(
                      styles.tile,
                      resolved ? BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color] : styles.uncategorizedTile,
                    )}
                  >
                    <Icon aria-hidden="true" />
                  </span>
                  <span className={styles.text}>
                    <OverflowTooltip content={transaction.payee}>
                      <span className={styles.payee}>{transaction.payee}</span>
                    </OverflowTooltip>
                    <span className={styles.meta}>
                      {t("budget.summary.analysis.largest.meta", {
                        category: categoryName,
                        date: dateFormat.format(parseISO(transaction.date)),
                      })}
                    </span>
                  </span>
                  <span className={styles.amount}>{format(amount, mainCurrency)}</span>
                  <ChevronRight aria-hidden="true" className={styles.chevron} />
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
};
