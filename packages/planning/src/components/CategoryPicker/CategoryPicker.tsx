import { useIsMobile } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Badge, Select, type SelectOption } from "@flaner/ui-components";
import { OverflowTooltip } from "../OverflowTooltip";
import { ChevronDown, CircleHelp } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { BudgetCategoryIcon, BudgetCategoryTree, BudgetCategoryType, ChartColorIndex } from "../../api/budget";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../utils/budgetCategoryIcons";
import { categoryPickerStyles as styles } from "./CategoryPicker.styles";

type CategoryOption = SelectOption & {
  icon: BudgetCategoryIcon;
  color: ChartColorIndex;
  /** The main category's name for a subcategory, so searching a category also finds its subcategories. */
  parentName: string | null;
  /** The main category's id for a subcategory (shown while that category is expanded). */
  parentId: string | null;
  /** A main category with subcategories: it gets an expand toggle. */
  hasChildren: boolean;
};

export type CategoryPickerProps = {
  /** `inline`: classes for the chip's select (e.g. its max width in that list). */
  selectClassName?: string;
  tree: BudgetCategoryTree;
  /** Only this type's tree is offered. */
  type: BudgetCategoryType;
  /** A category or subcategory id; `null` (or an id not in the tree) reads as no category. */
  value: string | null;
  onChange: (categoryId: string | null) => void;
  /** The categorization rule's suggestion for the transaction (`matchRule`): marked in the list. */
  suggestedId?: string | null;
  /** Offers clearing the category (default); off where a category is required (e.g. a rule's). */
  clearable?: boolean;
  label?: string;
  /** Shown while no category is set (default "Choose a category"). */
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
  /**
   * `inline` (a list row): the category's icon, then the name opening the searchable list. An unconfirmed category
   * shows "?" on the icon, and clicking the icon confirms it. Needs `aria-label` instead of `label`.
   */
  variant?: "field" | "inline";
  /** `inline`: whether the category is confirmed (no "?"). */
  confirmed?: boolean;
  /** `inline`: confirms the shown category (icon click). */
  onConfirm?: () => void;
  /** `inline`: a small mark on the icon's corner (e.g. a transaction's recurring marker). */
  iconMark?: ReactNode;
  "aria-label"?: string;
};

/** Searchable list of one type's categories and subcategories, each with its category's icon and colour. */
export const CategoryPicker = ({
  tree,
  type,
  value,
  onChange,
  suggestedId,
  clearable = true,
  label,
  placeholder,
  error,
  disabled,
  id,
  variant = "field",
  confirmed = true,
  onConfirm,
  iconMark,
  "aria-label": ariaLabel,
  selectClassName,
}: CategoryPickerProps) => {
  const { t } = usePlanningTranslations();
  const isMobile = useIsMobile();

  const options = useMemo(
    () =>
      tree[type].flatMap((category): CategoryOption[] => [
        {
          value: category.id,
          label: category.name,
          icon: category.icon,
          color: category.color,
          parentName: null,
          parentId: null,
          hasChildren: category.subcategories.length > 0,
        },
        ...category.subcategories.map((sub) => ({
          value: sub.id,
          label: sub.name,
          icon: categoryIconOf(category, sub),
          color: category.color,
          parentName: category.name,
          parentId: category.id,
          hasChildren: false,
        })),
      ]),
    [tree, type],
  );
  const selected = options.find((option) => option.value === value) ?? null;
  const fullName = (option: CategoryOption) => (option.parentName ? `${option.parentName} / ${option.label}` : option.label);
  const isInline = variant === "inline";
  // Main categories start collapsed, except those holding the chosen or the suggested subcategory; a search shows
  // every match
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        [selected, options.find((option) => option.value === suggestedId)].flatMap((option) =>
          option?.parentId ? [option.parentId] : [],
        ),
      ),
  );
  const toggle = (categoryId: string) =>
    setExpanded((ids) => {
      const next = new Set(ids);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });

  const select = (
    <Select<CategoryOption>
      id={id}
      aria-label={ariaLabel}
      containerClassName={isInline ? cn(styles.inlineSelect, selectClassName) : undefined}
      // Inline it reads as a quiet chip (name + chevron), a field only in forms
      classNames={
        isInline
          ? {
              control: () => styles.chipControl,
              valueContainer: () => styles.chipValue,
              indicatorsContainer: () => styles.chipIndicators,
            }
          : undefined
      }
      label={label}
      error={error}
      disabled={disabled}
      options={options}
      value={selected}
      onChange={(option) => onChange(option ? option.value : null)}
      placeholder={placeholder ?? t("budget.categoryPicker.placeholder")}
      noOptionsMessage={() => t("budget.categoryPicker.noResults")}
      isClearable={clearable && !isInline}
      isSearchable
      // Blurring hides a phone's keyboard; by default react-select also does it on a laptop with a touchscreen, where the
      // next Tab then starts from nowhere
      blurInputOnSelect={isMobile}
      filterOption={({ data }, input) => {
        const query = input.trim().toLowerCase();
        if (!query) return data.parentId === null || expanded.has(data.parentId);
        return [data.label, data.parentName ?? ""].some((name) => name.toLowerCase().includes(query));
      }}
      formatOptionLabel={(option, { context }) => {
        const Icon = BUDGET_CATEGORY_ICON_COMPONENTS[option.icon];
        return (
          <span className={cn(styles.option, context === "menu" && option.parentName && styles.subOption)}>
            {/* Inline, the icon is shown (and clickable) beside the select */}
            {!(isInline && context === "value") && (
              <Icon aria-hidden="true" className={cn(styles.icon, BUDGET_CATEGORY_COLOR_CLASSES[option.color])} />
            )}
            {context === "value" ? (
              <OverflowTooltip content={fullName(option)}>
                <span className={styles.valueLabel}>{fullName(option)}</span>
              </OverflowTooltip>
            ) : (
              <span className={styles.label}>{option.label}</span>
            )}
            {context === "menu" && (option.value === suggestedId || option.hasChildren) && (
              <span className={styles.trailing}>
                {option.value === suggestedId && (
                  <Badge variant="neutral" size="sm">
                    {t("budget.categoryPicker.suggested")}
                  </Badge>
                )}
                {option.hasChildren && (
                  // Its own click: the option itself still picks the main category
                  <button
                    type="button"
                    className={styles.expand}
                    aria-expanded={expanded.has(option.value)}
                    aria-label={t(
                      expanded.has(option.value) ? "budget.categoryPicker.collapse" : "budget.categoryPicker.expand",
                      { category: option.label },
                    )}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggle(option.value);
                    }}
                  >
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(styles.expandIcon, expanded.has(option.value) && styles.expandIconOpen)}
                    />
                  </button>
                )}
              </span>
            )}
          </span>
        );
      }}
    />
  );

  if (!isInline) return select;

  const Icon = selected ? BUDGET_CATEGORY_ICON_COMPONENTS[selected.icon] : CircleHelp;
  const tileClass = cn(styles.inlineIcon, selected ? BUDGET_CATEGORY_COLOR_CLASSES[selected.color] : styles.uncategorizedIcon);
  // Only a set category can be confirmed; Uncategorized is fixed by picking one
  const canConfirm = !!selected && !confirmed;

  return (
    <span className={styles.inline}>
      {canConfirm ? (
        <button
          type="button"
          className={tileClass}
          disabled={disabled}
          onClick={onConfirm}
          aria-label={t("budget.categoryPicker.confirm", { category: selected.label })}
          title={t("budget.categoryPicker.confirm", { category: selected.label })}
        >
          <Icon aria-hidden="true" className={styles.icon} />
          <span aria-hidden="true" className={styles.unconfirmedMark}>
            ?
          </span>
          {iconMark}
        </button>
      ) : (
        <span className={tileClass}>
          <Icon aria-hidden="true" className={styles.icon} />
          {iconMark}
        </span>
      )}
      {select}
    </span>
  );
};
