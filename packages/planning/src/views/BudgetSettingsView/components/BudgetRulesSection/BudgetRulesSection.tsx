import { useIsMobile } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import {
  Badge,
  Card,
  EmptyState,
  HelpTooltip,
  LoadingFallback,
  Tabs,
  TabsList,
  TabsTrigger,
  TextField,
} from "@flaner/ui-components";
import { CircleHelp, Wand2 } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import {
  BUDGET_CATEGORY_TYPES,
  type BudgetCategoryTree,
  type BudgetRule,
  type BudgetRuleChanges,
} from "../../../../api/budget";
import { OverflowTooltip } from "../../../../components/OverflowTooltip";
import { CategoryFilterMenu } from "../../../../components/CategoryFilterMenu";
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
import { useLatest } from "../../../../hooks/useLatest";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { editRule, ruleId } from "../../../../utils/categorizationRules";
import {
  BUDGET_CATEGORY_COLOR_CLASSES,
  BUDGET_CATEGORY_ICON_COMPONENTS,
  categoryIconOf,
} from "../../../../utils/budgetCategoryIcons";
import { resolveTransactionCategory } from "../../../../utils/monthLedger";
import { UNCATEGORIZED_FILTER } from "../../../../utils/transactionFilters";
import { budgetRulesSectionStyles as styles } from "./BudgetRulesSection.styles";
import { RuleEditDialog } from "./components/RuleEditDialog";
import { RulePhoneRow } from "./components/RulePhoneRow";
import { labelOf, RuleRow, type RuleRowHandlers } from "./components/RuleRow";

const categoryNameOf = (tree: BudgetCategoryTree, rule: BudgetRule) => {
  const resolved = resolveTransactionCategory(tree, rule);
  return resolved ? (resolved.subcategory?.name ?? resolved.category.name) : "";
};

/** Rules in the first render of a view: a tall screen shows fewer. The rest follow in a deferred render. */
const FIRST_RULES = 45;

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
 * or grouped by category. A rule's category and keywords can be changed in its row, everything in its edit dialog; a rule
 * can be deleted. On a phone a row only sums the rule up: its edit dialog changes and deletes it.
 */
export const BudgetRulesSection = () => {
  const { t, i18n } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const isMobile = useIsMobile();
  const showWriteError = useBudgetWriteErrorToast();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<RulesView>("list");
  // As the Transactions filter: empty = every category; a main category also matches its subcategories
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [edited, setEdited] = useState<BudgetRule | null>(null);
  // Typing and filtering respond at once; the rows follow in a deferred (interruptible) render
  const deferredSearch = useDeferredValue(search);
  const deferredCategoryIds = useDeferredValue(categoryIds);

  const rules = useGetBudgetRulesQuery();
  const categories = useGetBudgetCategoriesQuery();
  const { mutateAsync: saveRule } = useEditBudgetRuleMutation();
  const { mutateAsync: deleteRule } = useDeleteBudgetRuleMutation();

  // Editing a keyword changes the rule's id and label: its row keeps its key and place, so neither the focus nor the
  // next click is lost
  const [rows, setRows] = useState<ReadonlyMap<string, { key: string; label: string }>>(new Map());
  const rowOf = (rule: BudgetRule) => rows.get(ruleId(rule)) ?? { key: ruleId(rule), label: labelOf(rule) };
  const sorted = [...(rules.data ?? [])].sort((a, b) => rowOf(a).label.localeCompare(rowOf(b).label, i18n.language));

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

  const editInRow = (rule: BudgetRule, changes: BudgetRuleChanges) => {
    const [edited] = editRule([rule], ruleId(rule), changes);
    setRows((current) => new Map(current).set(ruleId(edited), rowOf(rule)));
    void writeWithRetry(() => saveRule({ ruleId: ruleId(rule), changes }));
  };

  // Rows are memoised: they get one stable object that calls the latest state
  const latest = useLatest({ editInRow, remove: (rule: BudgetRule) => void writeWithRetry(() => deleteRule(ruleId(rule))) });
  const handlers = useMemo<RuleRowHandlers>(
    () => ({
      edit: (rule, changes) => latest.current.editInRow(rule, changes),
      remove: (rule) => latest.current.remove(rule),
      open: setEdited,
    }),
    [latest],
  );

  // The first render of each view (and the first with data) shows the first rules; the deferred one after it, all
  const shownView = useDeferredValue(rules.data && categories.data ? view : null, null);
  const showAll = shownView === view;

  if (rules.isPending || categories.isPending) return <LoadingFallback />;
  if (rules.isError || categories.isError || !categories.data) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }
  const tree = categories.data;

  const query = deferredSearch.trim().toLowerCase();
  const picked = new Set(deferredCategoryIds);
  const inPickedCategory = (rule: BudgetRule) => {
    if (picked.size === 0) return true;
    const resolved = resolveTransactionCategory(tree, rule);
    return resolved
      ? picked.has(resolved.category.id) || (!!resolved.subcategory && picked.has(resolved.subcategory.id))
      : picked.has(UNCATEGORIZED_FILTER);
  };
  const matching = sorted.filter(
    (rule) =>
      inPickedCategory(rule) &&
      (!query ||
        [labelOf(rule), ...rule.descriptionKeywords, categoryNameOf(tree, rule)].some((text) =>
          text.toLowerCase().includes(query),
        )),
  );
  const visible = showAll ? matching : matching.slice(0, FIRST_RULES);

  const renderRule = (rule: BudgetRule) =>
    isMobile ? (
      <RulePhoneRow
        key={rowOf(rule).key}
        rule={rule}
        tree={tree}
        grouped={view === "grouped"}
        onOpen={handlers.open}
      />
    ) : (
      <RuleRow key={rowOf(rule).key} rule={rule} tree={tree} disabled={!isOnline} handlers={handlers} />
    );

  return (
    <section className={styles.root} aria-labelledby="budget-rules-title">
      <div className={styles.header}>
        <h2 id="budget-rules-title" className={styles.title}>
          {t("budget.rules.title")}
        </h2>
        <HelpTooltip label={t("budget.actions.moreAbout", { title: t("budget.rules.title") })} text={t("budget.rules.hint")} />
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
                    <OverflowTooltip content={name}>
                      <span className={styles.groupName}>{name}</span>
                    </OverflowTooltip>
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
        <RuleEditDialog
          rule={edited}
          tree={tree}
          saveDisabled={!isOnline}
          onClose={() => setEdited(null)}
          // Wider screens delete from the row
          onDelete={isMobile ? handlers.remove : undefined}
        />
      )}
    </section>
  );
};
