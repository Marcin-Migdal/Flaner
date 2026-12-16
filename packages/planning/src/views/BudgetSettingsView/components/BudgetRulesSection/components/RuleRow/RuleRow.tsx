import { Button } from "@flaner/ui-components";
import { Hash, Pencil, TextSearch, Trash2 } from "lucide-react";
import { memo } from "react";
import type { BudgetCategoryTree, BudgetRule, BudgetRuleChanges } from "../../../../../../api/budget";
import { CategoryPicker } from "../../../../../../components/CategoryPicker";
import { InlineEdit } from "../../../../../../components/InlineEdit";
import { OverflowTooltip } from "../../../../../../components/OverflowTooltip";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { letterWords, maskAccountNumber } from "../../../../../../utils/categorizationRules";
import { labelOf, sameRule } from "./ruleRowUtils";
import { ruleRowStyles as styles } from "./RuleRow.styles";

type KeywordsProps = {
  keywords: string[];
  /** The accessible name of a keyword's field. */
  nameOf: (keyword: string) => string;
  onEdit: (keywords: string[]) => void;
  disabled: boolean;
};

/** Keywords as chips that are text fields: saved on blur or Enter; an emptied one goes back to what it was. */
const Keywords = ({ keywords, nameOf, onEdit, disabled }: KeywordsProps) => (
  <span className={styles.keywords}>
    {keywords.map((keyword, index) => (
      // By place: the field stays itself when its keyword changes
      <OverflowTooltip key={index} content={keyword}>
        <span className={styles.keyword}>
          <InlineEdit
            value={keyword}
            className={styles.keywordInput}
            aria-label={nameOf(keyword)}
            disabled={disabled}
            onCommit={(text) => {
              const next = letterWords(text);
              if (!next || next === keyword) return false;
              onEdit(keywords.map((existing, at) => (at === index ? next : existing)));
              return true;
            }}
          />
        </span>
      </OverflowTooltip>
    ))}
  </span>
);

/** The section's actions for its rows: one stable object, each calling the section's latest state. */
export type RuleRowHandlers = {
  edit: (rule: BudgetRule, changes: BudgetRuleChanges) => void;
  remove: (rule: BudgetRule) => void;
  open: (rule: BudgetRule) => void;
};

export type RuleRowProps = {
  rule: BudgetRule;
  tree: BudgetCategoryTree;
  disabled: boolean;
  handlers: RuleRowHandlers;
};

const RuleRowImpl = ({ rule, tree, disabled, handlers }: RuleRowProps) => {
  const { t } = usePlanningTranslations();
  const label = labelOf(rule);
  const nameOf = (keyword: string) => t("budget.rules.keyword", { keyword, counterparty: label });

  return (
    <li className={styles.row}>
      <div className={styles.counterparty}>
        {rule.account ? (
          rule.payee && (
            <OverflowTooltip content={rule.payee}>
              <p className={styles.label}>{rule.payee}</p>
            </OverflowTooltip>
          )
        ) : (
          <Keywords
            keywords={rule.payeeKeywords}
            nameOf={nameOf}
            disabled={disabled}
            onEdit={(payeeKeywords) => handlers.edit(rule, { payeeKeywords })}
          />
        )}
        <div className={styles.meta}>
          {rule.account ? <Hash aria-hidden="true" /> : <TextSearch aria-hidden="true" />}
          <span>
            {[
              rule.account
                ? t("budget.rules.account", { number: maskAccountNumber(rule.account) })
                : t("budget.rules.payeeKeywords"),
              t(`budget.transactionForm.types.${rule.type}`),
            ].join(" · ")}
          </span>
        </div>
      </div>
      <div className={styles.description}>
        <span className={styles.descriptionLabel}>{t("budget.rules.descriptionContains")}</span>
        {rule.descriptionKeywords.length > 0 ? (
          <Keywords
            keywords={rule.descriptionKeywords}
            nameOf={nameOf}
            disabled={disabled}
            onEdit={(descriptionKeywords) => handlers.edit(rule, { descriptionKeywords })}
          />
        ) : (
          <span>{t("budget.rules.anyDescription")}</span>
        )}
      </div>
      <div className={styles.category}>
        <CategoryPicker
          tree={tree}
          subcategoriesOnly
          type={rule.type}
          value={rule.categoryId}
          clearable={false}
          disabled={disabled}
          aria-label={t("budget.rules.category", { counterparty: label })}
          onChange={(categoryId) => {
            if (categoryId && categoryId !== rule.categoryId) handlers.edit(rule, { categoryId });
          }}
        />
      </div>
      <div className={styles.actions}>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={t("budget.rules.edit.open", { counterparty: label })}
          onClick={() => handlers.open(rule)}
        >
          <Pencil aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={t("budget.rules.delete", { counterparty: label })}
          onClick={() => handlers.remove(rule)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
};

/** One rule in Settings → Rules: counterparty, "Description contains" keywords, category and actions. Memoised. */
export const RuleRow = memo(
  RuleRowImpl,
  (prev, next) =>
    prev.tree === next.tree &&
    prev.disabled === next.disabled &&
    prev.handlers === next.handlers &&
    sameRule(prev.rule, next.rule),
);
