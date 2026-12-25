import type { VariantProps } from "@flaner/shared/utils";
import { CircleHelp } from "lucide-react";
import type { ReactNode } from "react";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../utils/budgetCategoryIcons";
import type { ResolvedCategory } from "../../utils/monthLedger";
import { transactionIconVariants, unconfirmedMarkVariants } from "./TransactionIcon.styles";

export type TransactionIconProps = Pick<VariantProps<typeof transactionIconVariants>, "size"> & {
  /** The transaction's category; `null`: a dashed tile with a question mark */
  resolved: ResolvedCategory | null;
  confirmed: boolean;
  /** Another mark on the tile */
  children?: ReactNode;
};

/** A transaction's category as a tile, with a "?" on its corner while the category is unconfirmed. */
export const TransactionIcon = ({ resolved, confirmed, size, children }: TransactionIconProps) => {
  const { t } = usePlanningTranslations();
  const Icon = resolved ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)] : CircleHelp;
  const color = resolved && BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color];

  return (
    <span className={transactionIconVariants({ size, isUncategorized: !resolved, className: color })}>
      <Icon aria-hidden="true" />
      {resolved && !confirmed && (
        <span className={unconfirmedMarkVariants({ size })}>
          <span aria-hidden="true">?</span>
          <span className="sr-only">{t("budget.transactionList.unconfirmed")}</span>
        </span>
      )}
      {children}
    </span>
  );
};
