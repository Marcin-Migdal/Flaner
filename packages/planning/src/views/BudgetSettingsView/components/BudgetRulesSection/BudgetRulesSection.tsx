import { cn } from "@flaner/shared/utils";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingFallback,
  Tabs,
  TabsList,
  TabsTrigger,
  TextField,
} from "@flaner/ui-components";
import { CircleHelp, Hash, Pencil, TextSearch, Trash2, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  BUDGET_CATEGORY_TYPES,
  type BudgetCategoryTree,
  type BudgetRule,
} from "../../../../api/budget";
import { CategoryFilterMenu } from "../../../../components/CategoryFilterMenu";
import { CategoryPicker } from "../../../../components/CategoryPicker";
import {
  useDeleteBudgetRuleMutation,
  useEditBudgetRuleMutation,
} from "../../../../hooks/api/mutation";
import {
  useGetBudgetCategoriesQuery,
  useGetBudgetRulesQuery,
} from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import {
  maskAccountNumber,
  ruleId,
} from "../../../../utils/categorizationRules";
import {
  BUDGET_CATEGORY_COLOR_CLASSES,
  BUDGET_CATEGORY_ICON_COMPONENTS,
  categoryIconOf,
} from "../../../../utils/budgetCategoryIcons";
import { resolveTransactionCategory } from "../../../../utils/monthLedger";
import { UNCATEGORIZED_FILTER } from "../../../../utils/transactionFilters";
import { budgetRulesSectionStyles as styles } from "./BudgetRulesSection.styles";
import { RuleEditDialog } from "./components/RuleEditDialog";

/** The rule's counterparty in one line: an account rule's payee (else its masked number), or its payee keywords. */
const labelOf = (rule: BudgetRule) =>
  rule.account
    ? rule.payee || maskAccountNumber(rule.account)
    : rule.payeeKeywords.join(", ");

const Keywords = ({ keywords }: { keywords: string[] }) => (
  <span className={styles.keywords}>
    {keywords.map((keyword) => (
      <Badge key={keyword} variant="neutral" shape="tag" className={styles.keyword}>
        <span className={styles.keywordText}>{keyword}</span>
      </Badge>
    ))}
  </span>
);

const categoryNameOf = (tree: BudgetCategoryTree, rule: BudgetRule) => {
  const resolved = resolveTransactionCategory(tree, rule);
  return resolved ? (resolved.subcategory?.name ?? resolved.category.name) : "";
};

const RULES_VIEWS = ["list", "grouped"] as const;
type RulesView = (typeof RULES_VIEWS)[number];
const isRulesView = (value: string): value is RulesView =>
  RULES_VIEWS.some((view) => view === value);

/**
 * The rules grouped by their category or subcategory, in the tree's order (expenses, then income); rules whose
 * category is gone come last, in one Uncategorized group.
 */
const groupsOf = (tree: BudgetCategoryTree, rules: BudgetRule[]) => {
  const groups = BUDGET_CATEGORY_TYPES.flatMap((type) =>
    tree[type]
      .flatMap((main) => [main.id, ...main.subcategories.map((sub) => sub.id)])
      .map((categoryId) => ({
        key: `${type}:${categoryId}`,
        resolved: resolveTransactionCategory(tree, { type, categoryId }),
        rules: rules.filter(
          (rule) => rule.type === type && rule.categoryId === categoryId,
        ),
      })),
  );
  const orphans = rules.filter(
    (rule) => !resolveTransactionCategory(tree, rule),
  );
  return [
    ...groups,
    { key: "uncategorized", resolved: null, rules: orphans },
  ].filter((group) => group.rules.length > 0);
};

/**
 * Settings → Rules: the categorization rules learned from the user's category choices (counterparty — payee and masked
 * account number, or payee keywords — then "Description contains" keywords and the category), with search, as one list
 * or grouped by category. A rule's category can be changed in its row, everything else in its edit dialog; a rule can be
 * deleted.
 */
export const BudgetRulesSection = () => {
  const { t, i18n } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<RulesView>("list");
  // As the Transactions filter: empty = every category; a main category also matches its subcategories
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [edited, setEdited] = useState<BudgetRule | null>(null);

  const rules = useGetBudgetRulesQuery();
  const categories = useGetBudgetCategoriesQuery();
  const { mutateAsync: editRule } = useEditBudgetRuleMutation();
  const { mutateAsync: deleteRule } = useDeleteBudgetRuleMutation();

  const sorted = useMemo(
    () =>
      [...(rules.data ?? [])].sort((a, b) =>
        labelOf(a).localeCompare(labelOf(b), i18n.language),
      ),
    [rules.data, i18n.language],
  );

  const writeWithRetry = async (write: () => Promise<BudgetRule[]>) => {
    try {
      await write();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void writeWithRetry(write),
          fallbackKey: "toasts.budget.ruleSaveError",
        });
      }
    }
  };

  if (rules.isPending || categories.isPending) return <LoadingFallback />;
  if (rules.isError || categories.isError || !categories.data) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }
  const tree = categories.data;

  const query = search.trim().toLowerCase();
  const picked = new Set(categoryIds);
  const inPickedCategory = (rule: BudgetRule) => {
    if (picked.size === 0) return true;
    const resolved = resolveTransactionCategory(tree, rule);
    return resolved
      ? picked.has(resolved.category.id) || (!!resolved.subcategory && picked.has(resolved.subcategory.id))
      : picked.has(UNCATEGORIZED_FILTER);
  };
  const visible = sorted.filter(
    (rule) =>
      inPickedCategory(rule) &&
      (!query ||
        [labelOf(rule), ...rule.descriptionKeywords, categoryNameOf(tree, rule)].some((text) =>
          text.toLowerCase().includes(query),
        )),
  );

  const renderRule = (rule: BudgetRule) => {
    const id = ruleId(rule);
    const label = labelOf(rule);
    return (
      <li key={id} className={styles.row}>
        <div className={styles.counterparty}>
          {rule.account ? (
            rule.payee && <p className={styles.label}>{rule.payee}</p>
          ) : (
            <Keywords keywords={rule.payeeKeywords} />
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
            <Keywords keywords={rule.descriptionKeywords} />
          ) : (
            <span>{t("budget.rules.anyDescription")}</span>
          )}
        </div>
        <div className={styles.category}>
          <CategoryPicker
            tree={tree}
            type={rule.type}
            value={rule.categoryId}
            clearable={false}
            disabled={!isOnline}
            aria-label={t("budget.rules.category", { counterparty: label })}
            onChange={(categoryId) => {
              if (categoryId && categoryId !== rule.categoryId) {
                void writeWithRetry(() =>
                  editRule({ ruleId: id, changes: { categoryId } }),
                );
              }
            }}
          />
        </div>
        <div className={styles.actions}>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!isOnline}
            aria-label={t("budget.rules.edit.open", { counterparty: label })}
            onClick={() => setEdited(rule)}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!isOnline}
            aria-label={t("budget.rules.delete", { counterparty: label })}
            onClick={() => void writeWithRetry(() => deleteRule(id))}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </li>
    );
  };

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
          <div className={styles.toolbar}>
            <span className={styles.filters}>
              <TextField
                type="search"
                className={styles.search}
                aria-label={t("budget.rules.search")}
                placeholder={t("budget.rules.search")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <CategoryFilterMenu categories={tree} value={categoryIds} onChange={setCategoryIds} />
            </span>
            <Tabs
              value={view}
              onValueChange={(value) => isRulesView(value) && setView(value)}
            >
              <TabsList aria-label={t("budget.rules.view.label")}>
                {RULES_VIEWS.map((value) => (
                  <TabsTrigger key={value} value={value}>
                    {t(`budget.rules.view.${value}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          {visible.length === 0 ? (
            <Card padding="none">
              <p className={styles.empty}>{t("budget.rules.noMatches")}</p>
            </Card>
          ) : view === "list" ? (
            <Card padding="none">
              {/* Each row names its own values for screen readers */}
              <div className={styles.columns} aria-hidden="true">
                <span>{t("budget.rules.columns.counterparty")}</span>
                <span>{t("budget.rules.descriptionContains")}</span>
                <span>{t("budget.rules.columns.category")}</span>
              </div>
              <ul className={styles.list}>{visible.map(renderRule)}</ul>
            </Card>
          ) : (
            // By category: one card per category or subcategory, in the tree's order (expenses, then income)
            groupsOf(tree, visible).map(({ key, resolved, rules: grouped }) => {
              const Icon = resolved
                ? BUDGET_CATEGORY_ICON_COMPONENTS[
                    categoryIconOf(resolved.category, resolved.subcategory)
                  ]
                : CircleHelp;
              const name = resolved
                ? resolved.subcategory
                  ? t("budget.planner.categoryPath", {
                      category: resolved.category.name,
                      subcategory: resolved.subcategory.name,
                    })
                  : resolved.category.name
                : t("budget.transactionList.uncategorized");
              return (
                <Card key={key} padding="none" role="region" aria-label={name}>
                  <div className={styles.groupHeader}>
                    <span
                      className={cn(
                        styles.groupIcon,
                        resolved
                          ? BUDGET_CATEGORY_COLOR_CLASSES[
                              resolved.category.color
                            ]
                          : styles.uncategorizedIcon,
                      )}
                    >
                      <Icon aria-hidden="true" />
                    </span>
                    <span className={styles.groupName}>{name}</span>
                    <Badge variant="neutral" size="sm">
                      {grouped.length}
                    </Badge>
                  </div>
                  <ul className={styles.list}>{grouped.map(renderRule)}</ul>
                </Card>
              );
            })
          )}
          <p className={styles.hint}>{t("budget.rules.priority")}</p>
        </>
      )}

      {edited && (
        <RuleEditDialog rule={edited} tree={tree} saveDisabled={!isOnline} onClose={() => setEdited(null)} />
      )}
    </section>
  );
};
