import { cn } from "@flaner/shared/utils";
import {
  Button,
  Card, CardAction, CardHeader,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@flaner/ui-components";
import { ChevronDown, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { memo, useCallback, useMemo, useState } from "react";
import { OverflowTooltip } from "../../../../components/OverflowTooltip";
import type { BudgetCategory, BudgetCategoryType, BudgetSubcategory } from "../../../../api/budget";
import { useLatest } from "../../../../hooks/useLatest";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../../../utils/budgetCategoryIcons";
import { SortableList } from "../SortableList";
import { categoryTreeCardStyles as styles } from "./CategoryTreeCard.styles";

export type CategoryTreeCardProps = {
  type: BudgetCategoryType;
  categories: BudgetCategory[];
  /** Adds a main category (`parent` `null`) or a subcategory of `parent`. */
  onAdd: (parent: BudgetCategory | null) => void;
  /** Edits a main category (`parent` `null`) or a subcategory of `parent`. */
  onEdit: (item: BudgetCategory | BudgetSubcategory, parent: BudgetCategory | null) => void;
  onDelete: (categoryId: string) => void;
  /** Moves a main category (`parentId` `null`) or a subcategory within its parent. */
  onMove: (parentId: string | null, activeId: string, overId: string) => void;
  /** Offline: nothing can be changed. */
  disabled?: boolean;
};

type RowActionsProps = {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
  disabled: boolean;
};

const RowActions = ({ name, onEdit, onDelete, disabled }: RowActionsProps) => {
  const { t } = usePlanningTranslations();

  return (
    // Not modal: a modal menu restyles the whole page (body pointer-events); the page stays scrollable behind it
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("budget.categories.actions", { name })} disabled={disabled}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={styles.menu}>
        <DropdownMenuItem onClick={onEdit}>
          <Pencil aria-hidden="true" />
          {t("budget.categories.edit")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete} className={styles.destructiveItem}>
          <Trash2 aria-hidden="true" />
          {t("budget.categories.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

type RowHandlers = Pick<CategoryTreeCardProps, "onAdd" | "onEdit" | "onDelete" | "onMove"> & {
  toggle: (categoryId: string) => void;
};

type MainRowBodyProps = { category: BudgetCategory; isOpen: boolean; subListId: string; disabled: boolean; handlers: RowHandlers };

/**
 * A main row without its drag handle. Memoised, like the subcategory list: a drag re-renders every sortable row (and
 * its handle), and only the moved rows' transforms change.
 */
const MainRowBody = memo(({ category, isOpen, subListId, disabled, handlers }: MainRowBodyProps) => {
  const { t } = usePlanningTranslations();
  const Icon = BUDGET_CATEGORY_ICON_COMPONENTS[category.icon];

  return (
    <>
      <span className={cn(styles.tile, BUDGET_CATEGORY_COLOR_CLASSES[category.color])}>
        <Icon aria-hidden="true" />
      </span>
      <span className={styles.text}>
        <OverflowTooltip content={category.name}>
          <span className={styles.name}>{category.name}</span>
        </OverflowTooltip>
        <span className={styles.meta}>
          {t("budget.categories.subcategoryCount", { count: category.subcategories.length })}
        </span>
      </span>
      <RowActions
        name={category.name}
        onEdit={() => handlers.onEdit(category, null)}
        onDelete={() => handlers.onDelete(category.id)}
        disabled={disabled}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-expanded={isOpen}
        aria-controls={subListId}
        aria-label={t(isOpen ? "budget.categories.collapse" : "budget.categories.expand", {
          name: category.name,
        })}
        onClick={() => handlers.toggle(category.id)}
      >
        <ChevronDown aria-hidden="true" className={cn(styles.chevron, isOpen && styles.chevronOpen)} />
      </Button>
    </>
  );
});

type SubRowBodyProps = { category: BudgetCategory; subcategory: BudgetSubcategory; disabled: boolean; handlers: RowHandlers };

const SubRowBody = memo(({ category, subcategory, disabled, handlers }: SubRowBodyProps) => {
  const SubIcon = BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(category, subcategory)];

  return (
    <>
      <span className={cn(styles.subTile, BUDGET_CATEGORY_COLOR_CLASSES[category.color])}>
        <SubIcon aria-hidden="true" />
      </span>
      <OverflowTooltip content={subcategory.name}>
        <span className={styles.subName}>{subcategory.name}</span>
      </OverflowTooltip>
      <RowActions
        name={subcategory.name}
        onEdit={() => handlers.onEdit(subcategory, category)}
        onDelete={() => handlers.onDelete(subcategory.id)}
        disabled={disabled}
      />
    </>
  );
});

type SubListProps = { category: BudgetCategory; subListId: string; disabled: boolean; handlers: RowHandlers };

/** An expanded category's subcategories (reordered within it) and "Add subcategory". */
const SubList = memo(({ category, subListId, disabled, handlers }: SubListProps) => {
  const { t } = usePlanningTranslations();

  return (
    <div id={subListId} className={styles.subcategories}>
      <SortableList
        items={category.subcategories}
        onMove={(activeId, overId) => handlers.onMove(category.id, activeId, overId)}
        disabled={disabled}
        className={styles.list}
        itemClassName={styles.item}
        renderItem={(subcategory, subHandle) => (
          <div className={styles.subRow}>
            {subHandle}
            <SubRowBody category={category} subcategory={subcategory} disabled={disabled} handlers={handlers} />
          </div>
        )}
      />
      <Button variant="ghost" size="sm" className={styles.addSub} onClick={() => handlers.onAdd(category)} disabled={disabled}>
        <Plus aria-hidden="true" />
        {t("budget.categories.addSubcategory")}
      </Button>
    </div>
  );
});

/**
 * One type's category tree (Settings → Categories): rows with a drag handle, the icon tile in the category's colour,
 * name, subcategory count, actions and an expand chevron; expanded, its subcategories (reordered within it) and
 * "Add subcategory".
 */
export const CategoryTreeCard = ({
  type,
  categories,
  onAdd,
  onEdit,
  onDelete,
  onMove,
  disabled = false,
}: CategoryTreeCardProps) => {
  const { t } = usePlanningTranslations();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const titleId = `budget-categories-${type}-title`;

  const toggle = useCallback(
    (categoryId: string) =>
      setExpanded((current) => {
        const next = new Set(current);
        if (!next.delete(categoryId)) next.add(categoryId);
        return next;
      }),
    [],
  );
  // Stable for the memoised rows, though the section passes new callbacks on each render (e.g. after a drop's save)
  const latest = useLatest({ onAdd, onEdit, onDelete, onMove });
  const handlers = useMemo<RowHandlers>(
    () => ({
      onAdd: (parent) => latest.current.onAdd(parent),
      onEdit: (item, parent) => latest.current.onEdit(item, parent),
      onDelete: (categoryId) => latest.current.onDelete(categoryId),
      onMove: (parentId, activeId, overId) => latest.current.onMove(parentId, activeId, overId),
      toggle,
    }),
    [latest, toggle],
  );

  return (
    // The header sits in the card; its padding keeps the rows inside the rounded corners
    <Card role="region" aria-labelledby={titleId} className={styles.root}>
      <CardHeader>
        <h2 id={titleId} className={styles.title}>
          {t(`budget.categories.${type}Title`)}
        </h2>
        <CardAction>
          <Button variant="outline" onClick={() => onAdd(null)} disabled={disabled}>
            <Plus aria-hidden="true" />
            {t("budget.categories.add")}
          </Button>
        </CardAction>
      </CardHeader>
      <div>
        {categories.length === 0 ? (
          <p className={styles.empty}>{t("budget.categories.empty")}</p>
        ) : (
          <SortableList
            items={categories}
            onMove={(activeId, overId) => onMove(null, activeId, overId)}
            disabled={disabled}
            className={styles.list}
            itemClassName={styles.item}
            renderItem={(category, handle) => {
              const isOpen = expanded.has(category.id);
              const subListId = `budget-category-${category.id}-subcategories`;
              return (
                <>
                  <div className={styles.row}>
                    {handle}
                    <MainRowBody
                      category={category}
                      isOpen={isOpen}
                      subListId={subListId}
                      disabled={disabled}
                      handlers={handlers}
                    />
                  </div>
                  {isOpen && <SubList category={category} subListId={subListId} disabled={disabled} handlers={handlers} />}
                </>
              );
            }}
          />
        )}
      </div>
    </Card>
  );
};
