import { Badge, Button, Card, EmptyState, LoadingFallback, TextField } from "@flaner/ui-components";
import { Trash2, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { BudgetCategoryTree, BudgetRule } from "../../../../api/budget";
import { CategoryPicker } from "../../../../components/CategoryPicker";
import { InlineEdit } from "../../../../components/BudgetTransactionList/components/InlineEdit";
import { useDeleteBudgetRuleMutation, useEditBudgetRuleMutation } from "../../../../hooks/api/mutation";
import { useGetBudgetCategoriesQuery, useGetBudgetRulesQuery } from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { maskAccountNumber, ruleId, shortenedKeyword } from "../../../../utils/categorizationRules";
import { resolveTransactionCategory } from "../../../../utils/monthLedger";
import { budgetRulesSectionStyles as styles } from "./BudgetRulesSection.styles";

/** The rule's counterparty as listed: the keyword, or an account-number rule's latest payee. */
const labelOf = (rule: BudgetRule) => (rule.kind === "keyword" ? rule.key : rule.payee || maskAccountNumber(rule.key));

const categoryNameOf = (tree: BudgetCategoryTree, rule: BudgetRule) => {
  const resolved = resolveTransactionCategory(tree, rule);
  return resolved ? (resolved.subcategory?.name ?? resolved.category.name) : "";
};

type RulesPanelProps = {
  type: BudgetRule["type"];
  rules: BudgetRule[];
  tree: BudgetCategoryTree;
  disabled: boolean;
  onEdit: (ruleId: string, changes: Partial<Pick<BudgetRule, "key" | "categoryId">>) => void;
  onDelete: (ruleId: string) => void;
};

/** One type's rules (expense or income) in a card of its own, with its own search. */
const RulesPanel = ({ type, rules, tree, disabled, onEdit, onDelete }: RulesPanelProps) => {
  const { t } = usePlanningTranslations();
  const [search, setSearch] = useState("");
  const titleId = `budget-rules-${type}-title`;

  const query = search.trim().toLowerCase();
  const visible = query
    ? rules.filter((rule) =>
        [labelOf(rule), rule.key, categoryNameOf(tree, rule)].some((text) => text.toLowerCase().includes(query)),
      )
    : rules;

  return (
    <Card role="region" aria-labelledby={titleId} className={styles.panel}>
      {/* The rows' columns: the search starts where the category pickers do */}
      <div className={styles.panelHeader}>
        <h3 id={titleId} className={styles.panelTitle}>
          {t(`budget.rules.${type}Title`)}
          <Badge variant="neutral" size="sm">
            {rules.length}
          </Badge>
        </h3>
        <TextField
          type="search"
          className={styles.search}
          aria-label={t(`budget.rules.search.${type}`)}
          placeholder={t("budget.rules.search.placeholder")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {visible.length === 0 ? (
        <p className={styles.empty}>{t(rules.length === 0 ? "budget.rules.none" : "budget.rules.noMatches")}</p>
      ) : (
        <ul className={styles.list}>
          {visible.map((rule) => {
            const id = ruleId(rule);
            const label = labelOf(rule);
            return (
              <li key={id} className={styles.row}>
                <div className={styles.counterparty}>
                  {rule.kind === "keyword" ? (
                    <InlineEdit
                      className={styles.keyword}
                      value={rule.key}
                      disabled={disabled}
                      aria-label={t("budget.rules.keyword", { keyword: rule.key })}
                      onCommit={(input) => {
                        const key = shortenedKeyword(rule, input);
                        if (!key) return false;
                        onEdit(id, { key });
                        return true;
                      }}
                    />
                  ) : (
                    <span className={styles.label}>{label}</span>
                  )}
                  <span className={styles.meta}>
                    <Badge variant="neutral" size="sm">
                      {t(`budget.rules.kinds.${rule.kind}`)}
                    </Badge>
                    {rule.kind === "accountNumber" && <span>{maskAccountNumber(rule.key)}</span>}
                  </span>
                </div>
                <div className={styles.category}>
                  <CategoryPicker
                    tree={tree}
                    type={rule.type}
                    value={rule.categoryId}
                    clearable={false}
                    disabled={disabled}
                    aria-label={t("budget.rules.category", { counterparty: label })}
                    onChange={(categoryId) => {
                      if (categoryId && categoryId !== rule.categoryId) onEdit(id, { categoryId });
                    }}
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className={styles.delete}
                  disabled={disabled}
                  aria-label={t("budget.rules.delete", { counterparty: label })}
                  onClick={() => onDelete(id)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};

/**
 * Settings, Rules tab: the categorization rules learned from the user's category choices, expense and income in
 * two cards, each with its own search. A keyword can be shortened in place, a rule's category changed or the rule
 * deleted; account-number rules show their latest payee and a masked number.
 */
export const BudgetRulesSection = () => {
  const { t, i18n } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();

  const rules = useGetBudgetRulesQuery();
  const categories = useGetBudgetCategoriesQuery();
  const { mutateAsync: editRule } = useEditBudgetRuleMutation();
  const { mutateAsync: deleteRule } = useDeleteBudgetRuleMutation();

  const sorted = useMemo(
    () => [...(rules.data ?? [])].sort((a, b) => labelOf(a).localeCompare(labelOf(b), i18n.language)),
    [rules.data, i18n.language],
  );

  const writeWithRetry = async (write: () => Promise<BudgetRule[]>) => {
    try {
      await write();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void writeWithRetry(write), fallbackKey: "toasts.budget.ruleSaveError" });
      }
    }
  };

  if (rules.isPending || categories.isPending) return <LoadingFallback />;
  if (rules.isError || categories.isError || !categories.data) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }
  const tree = categories.data;

  return (
    <section className={styles.root} aria-labelledby="budget-rules-title">
      <div className={styles.header}>
        <h2 id="budget-rules-title" className={styles.title}>
          {t("budget.rules.title")}
        </h2>
        <p className={styles.hint}>{t("budget.rules.hint")}</p>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Wand2 aria-hidden="true" />}
          title={t("budget.rules.empty.title")}
          description={t("budget.rules.empty.description")}
        />
      ) : (
        <>
          <div className={styles.grid}>
            {(["expense", "income"] as const).map((type) => (
              <RulesPanel
                key={type}
                type={type}
                rules={sorted.filter((rule) => rule.type === type)}
                tree={tree}
                disabled={!isOnline}
                onEdit={(id, changes) => void writeWithRetry(() => editRule({ ruleId: id, changes }))}
                onDelete={(id) => void writeWithRetry(() => deleteRule(id))}
              />
            ))}
          </div>
          <p className={styles.hint}>{t("budget.rules.shortenHint")}</p>
        </>
      )}
    </section>
  );
};