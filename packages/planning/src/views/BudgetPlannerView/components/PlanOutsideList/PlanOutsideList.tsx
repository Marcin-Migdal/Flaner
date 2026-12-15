import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Button, buttonVariants } from "@flaner/ui-components";
import { CircleHelp, Plus, Repeat } from "lucide-react";
import { Link } from "react-router";
import type { BudgetMonth } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS } from "../../../../utils/budgetCategoryIcons";
import type { OutsideRow } from "../../../../utils/plannerMonth";
import {
  DEFAULT_TRANSACTION_FILTERS,
  UNCATEGORIZED_FILTER,
  writeTransactionFilters,
} from "../../../../utils/transactionFilters";
import { planOutsideListStyles as styles } from "./PlanOutsideList.styles";

export type PlanOutsideListProps = {
  rows: OutsideRow[];
  mainCurrency: string;
  /** Uncategorized links to this month in Transactions, filtered to uncategorized expenses. */
  month: BudgetMonth;
  /** Add limit, preset to the row's category (the caller picks the amount). */
  onAdd: (row: OutsideRow & { id: string }) => void;
  onOpen: (categoryId: string) => void;
  disabled?: boolean;
};

/** The month in Transactions (a sibling route of the Planner), filtered to uncategorized expenses. */
const uncategorizedHref = (month: BudgetMonth) => {
  const params = writeTransactionFilters(new URLSearchParams({ month }), {
    ...DEFAULT_TRANSACTION_FILTERS,
    categoryIds: [UNCATEGORIZED_FILTER],
    direction: "expense",
  });
  return `../transactions?${params.toString()}`;
};

const hasCategory = (row: OutsideRow): row is OutsideRow & { id: string } => row.id !== null;

/** Spending or recurring without a limit of its own, each with Add limit; Uncategorized links to Transactions. */
export const PlanOutsideList = ({ rows, mainCurrency, month, onAdd, onOpen, disabled }: PlanOutsideListProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const recurring = ({ recurringExpected }: OutsideRow) =>
    recurringExpected > 0 && (
      <span className={styles.recurring}>
        <Repeat aria-hidden="true" />
        {t("budget.planner.outsideRecurring", { amount: format(recurringExpected, mainCurrency) })}
      </span>
    );

  return (
    <ul className={styles.root} aria-label={t("budget.planner.sections.outside")}>
      {rows.map((row) => {
        if (!hasCategory(row) || !row.category) {
          return (
            <li key="uncategorized" className={styles.row}>
              <span className={styles.name}>
                <span className={cn(styles.tile, styles.uncategorizedTile)}>
                  <CircleHelp aria-hidden="true" />
                </span>
                <span className={styles.label}>{t("budget.planner.uncategorized")}</span>
              </span>
              {recurring(row)}
              <span className={styles.spent}>{format(row.spent, mainCurrency)}</span>
              {/* Not `Button asChild`: Slot needs a single child and Button adds its busy spinner slot */}
              <Link to={uncategorizedHref(month)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {t("budget.planner.reviewInTransactions")}
              </Link>
            </li>
          );
        }

        const Icon = BUDGET_CATEGORY_ICON_COMPONENTS[row.category.icon];
        const name = row.subcategory?.name ?? row.category.name;
        return (
          <li key={row.id} className={styles.row}>
            <button
              type="button"
              className={styles.nameButton}
              aria-label={t("budget.planner.openDetails", { name })}
              onClick={() => onOpen(row.id)}
            >
              <span className={cn(styles.tile, BUDGET_CATEGORY_COLOR_CLASSES[row.category.color])}>
                <Icon aria-hidden="true" />
              </span>
              <span className={styles.label}>
                {row.subcategory && <span className={styles.parent}>{row.category.name} / </span>}
                {name}
              </span>
            </button>
            {recurring(row)}
            <span className={styles.spent}>{format(row.spent, mainCurrency)}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={t("budget.planner.addLimitFor", {
                name: row.subcategory ? `${row.category.name} / ${name}` : name,
              })}
              onClick={() => onAdd(row)}
            >
              <Plus aria-hidden="true" />
              {t("budget.planner.addLimit")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
};
