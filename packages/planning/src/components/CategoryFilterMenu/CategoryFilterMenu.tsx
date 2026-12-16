import { cn } from "@flaner/shared/utils";
import { DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from "@flaner/ui-components";
import { ChevronDown, CircleHelp, Shapes, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { BUDGET_CATEGORY_TYPES, type BudgetCategoryTree } from "../../api/budget";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import {
  BUDGET_CATEGORY_COLOR_CLASSES,
  BUDGET_CATEGORY_ICON_COMPONENTS,
  categoryIconOf,
} from "../../utils/budgetCategoryIcons";
import { UNCATEGORIZED_FILTER } from "../../utils/transactionFilters";
import { FilterMenu, keepOpen, pickedLabel, toggleId, type FilterMenuProps } from "../FilterMenu";
import { categoryFilterMenuStyles as styles } from "./CategoryFilterMenu.styles";

export type CategoryFilterMenuProps = {
  categories: BudgetCategoryTree;
  /** The picked category and subcategory ids (`UNCATEGORIZED_FILTER` for Uncategorized); empty: every category. */
  value: string[];
  onChange: (categoryIds: string[]) => void;
} & Pick<FilterMenuProps, "inDialog">;

/**
 * The "All categories" filter button (Transactions, Settings → Rules): a multi-select menu of both trees, each category
 * with its icon in its colour, subcategories indented and collapsed under their category (open when one is picked),
 * then Uncategorized.
 */
export const CategoryFilterMenu = ({ categories, value, onChange, inDialog }: CategoryFilterMenuProps) => {
  const { t } = usePlanningTranslations();
  const categoryName = (id: string) =>
    id === UNCATEGORIZED_FILTER
      ? t("budget.transactionFilters.uncategorized")
      : BUDGET_CATEGORY_TYPES.flatMap((type) => categories[type])
          .flatMap((category) => [category, ...category.subcategories])
          .find((category) => category.id === id)?.name;
  // As in the category picker: main categories start collapsed, except those holding a picked subcategory
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        BUDGET_CATEGORY_TYPES.flatMap((type) => categories[type])
          .filter((category) => category.subcategories.some((sub) => value.includes(sub.id)))
          .map((category) => category.id),
      ),
  );
  const toggleExpanded = (categoryId: string) =>
    setExpanded((ids) => {
      const next = new Set(ids);
      if (!next.delete(categoryId)) next.add(categoryId);
      return next;
    });

  return (
    <FilterMenu
      icon={<Shapes aria-hidden="true" />}
      label={pickedLabel(
        value,
        categoryName,
        t("budget.transactionFilters.allCategories"),
        t("budget.transactionFilters.categories"),
      )}
      count={value.length > 1 ? value.length : 0}
      inDialog={inDialog}
    >
      {BUDGET_CATEGORY_TYPES.map((type) => (
        <div key={type}>
          <DropdownMenuLabel>{t(`budget.transactionFilters.directions.${type}`)}</DropdownMenuLabel>
          {categories[type].flatMap((category) => {
            const isOpen = expanded.has(category.id);
            const item = (id: string, name: string, Icon: LucideIcon, isSub: boolean) => (
              <DropdownMenuCheckboxItem
                key={id}
                className={cn(styles.categoryItem, isSub && styles.subItem)}
                checked={value.includes(id)}
                onCheckedChange={() => onChange(toggleId(value, id))}
                onSelect={keepOpen}
              >
                <Icon aria-hidden="true" className={cn(styles.categoryIcon, BUDGET_CATEGORY_COLOR_CLASSES[category.color])} />
                <span className={styles.categoryName}>{name}</span>
                {!isSub && category.subcategories.length > 0 && (
                  // Its own click: the item itself still picks the main category
                  <button
                    type="button"
                    className={styles.expand}
                    aria-expanded={isOpen}
                    aria-label={t(isOpen ? "budget.categoryPicker.collapse" : "budget.categoryPicker.expand", {
                      category: name,
                    })}
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerUp={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      toggleExpanded(category.id);
                    }}
                  >
                    <ChevronDown aria-hidden="true" className={cn(styles.expandIcon, isOpen && styles.expandIconOpen)} />
                  </button>
                )}
              </DropdownMenuCheckboxItem>
            );
            return [
              item(category.id, category.name, BUDGET_CATEGORY_ICON_COMPONENTS[category.icon], false),
              ...(isOpen
                ? category.subcategories.map((sub) =>
                    item(sub.id, sub.name, BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(category, sub)], true),
                  )
                : []),
            ];
          })}
          <DropdownMenuSeparator />
        </div>
      ))}
      <DropdownMenuCheckboxItem
        checked={value.includes(UNCATEGORIZED_FILTER)}
        onCheckedChange={() => onChange(toggleId(value, UNCATEGORIZED_FILTER))}
        onSelect={keepOpen}
        className={styles.categoryItem}
      >
        <CircleHelp aria-hidden="true" className={cn(styles.categoryIcon, styles.uncategorizedIcon)} />
        {t("budget.transactionFilters.uncategorized")}
      </DropdownMenuCheckboxItem>
    </FilterMenu>
  );
};
