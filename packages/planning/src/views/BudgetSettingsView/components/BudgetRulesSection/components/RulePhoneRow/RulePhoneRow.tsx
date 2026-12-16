import { cn } from "@flaner/shared/utils";
import { ChevronRight, CircleHelp } from "lucide-react";
import { memo } from "react";
import type { BudgetCategoryTree, BudgetRule } from "../../../../../../api/budget";
import { CategoryPath } from "../../../../../../components/CategoryPath";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import {
  BUDGET_CATEGORY_COLOR_CLASSES,
  BUDGET_CATEGORY_ICON_COMPONENTS,
  categoryIconOf,
} from "../../../../../../utils/budgetCategoryIcons";
import { maskAccountNumber } from "../../../../../../utils/categorizationRules";
import { resolveTransactionCategory } from "../../../../../../utils/monthLedger";
import { labelOf, sameRule } from "../RuleRow";
import { rulePhoneRowStyles as styles } from "./RulePhoneRow.styles";

export type RulePhoneRowProps = {
  rule: BudgetRule;
  tree: BudgetCategoryTree;
  /** Under a category's heading: the row leaves its category out. */
  grouped?: boolean;
  onOpen: (rule: BudgetRule) => void;
};

const RulePhoneRowImpl = ({ rule, tree, grouped = false, onOpen }: RulePhoneRowProps) => {
  const { t } = usePlanningTranslations();
  const resolved = resolveTransactionCategory(tree, rule);
  const Icon = resolved
    ? BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(resolved.category, resolved.subcategory)]
    : CircleHelp;
  const account = rule.account && t("budget.rules.account", { number: maskAccountNumber(rule.account) });

  return (
    <li>
      <button type="button" className={styles.row} aria-haspopup="dialog" onClick={() => onOpen(rule)}>
        {!grouped && (
          <span
            className={cn(
              styles.tile,
              resolved ? BUDGET_CATEGORY_COLOR_CLASSES[resolved.category.color] : styles.uncategorizedTile,
            )}
          >
            <Icon aria-hidden="true" />
          </span>
        )}
        <span className={styles.text}>
          <span className={styles.counterparty}>
            {account ? [rule.payee, account].filter(Boolean).join(" · ") : labelOf(rule)}
          </span>
          {rule.descriptionKeywords.length > 0 && (
            <span className={styles.description}>
              <span className={styles.descriptionLabel}>{t("budget.rules.andDescription")}</span>{" "}
              {rule.descriptionKeywords.join(", ")}
            </span>
          )}
          {!grouped && (
            <span className={styles.line}>
              <CategoryPath
                category={resolved?.category.name ?? t("budget.transactionList.uncategorized")}
                subcategory={resolved?.subcategory?.name}
              />
            </span>
          )}
        </span>
        <ChevronRight className={styles.chevron} aria-hidden="true" />
      </button>
    </li>
  );
};

/** One rule on a phone: what it matches and the category it sets; a tap opens its edit dialog. Memoised. */
export const RulePhoneRow = memo(
  RulePhoneRowImpl,
  (prev, next) =>
    prev.tree === next.tree &&
    prev.grouped === next.grouped &&
    prev.onOpen === next.onOpen &&
    sameRule(prev.rule, next.rule),
);
