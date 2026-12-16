import { useIsMobile } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Badge, CustomMenu, CustomMenuList, Select, type SelectOption } from "@flaner/ui-components";
import { OverflowTooltip } from "../OverflowTooltip";
import { ChevronDown, CircleHelp } from "lucide-react";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { components, type GroupBase, type OptionProps } from "react-select";
import {
  BUDGET_CATEGORY_TYPES,
  type BudgetCategoryIcon,
  type BudgetCategoryTree,
  type BudgetCategoryType,
  type ChartColorIndex,
} from "../../api/budget";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS, categoryIconOf } from "../../utils/budgetCategoryIcons";
import { categoryPickerStyles as styles } from "./CategoryPicker.styles";
import { uncategorizedOptionId } from "./uncategorizedOptionId";

type CategoryOption = SelectOption & {
  /** `null` (with no colour) for Uncategorized. */
  icon: BudgetCategoryIcon | null;
  color: ChartColorIndex | null;
  /** The main category's name for a subcategory, so searching a category also finds its subcategories. */
  parentName: string | null;
  /** The main category's id for a subcategory (shown while that category is expanded). */
  parentId: string | null;
  /** A main category with subcategories: it gets an expand toggle. */
  hasChildren: boolean;
  /** `subcategoriesOnly`: a main category that only opens and closes its subcategories. */
  isGroup: boolean;
};

type CategoryGroups = {
  expanded: ReadonlySet<string>;
  toggle: (categoryId: string) => void;
  /** The expand / collapse button's name. */
  toggleLabel: (option: CategoryOption) => string;
  /** The category with subcategories under the list's focus, for the keys the input handles; `null` on any other row. */
  setFocusedParent: (option: CategoryOption | null) => void;
};

const CategoryGroupsContext = createContext<CategoryGroups | null>(null);

/** An option of the list; a group is a button that opens and closes its subcategories, never an option to choose. */
const CategoryListOption = (props: OptionProps<CategoryOption, false, GroupBase<CategoryOption>>) => {
  const groups = use(CategoryGroupsContext);
  const { data, isFocused } = props;
  const { isGroup, value } = data;
  const setFocusedParent = groups?.setFocusedParent;
  useEffect(() => {
    if (!setFocusedParent || !data.hasChildren || !isFocused) return;
    setFocusedParent(data);
    return () => setFocusedParent(null);
  }, [setFocusedParent, isFocused, data]);

  if (!groups || !isGroup) return <components.Option {...props} />;
  return (
    <components.Option
      {...props}
      innerProps={{
        ...props.innerProps,
        role: "button",
        "aria-selected": undefined,
        "aria-expanded": groups.expanded.has(value),
        "aria-label": groups.toggleLabel(data),
        onClick: () => groups.toggle(value),
      }}
    />
  );
};

const listComponents = { Menu: CustomMenu, MenuList: CustomMenuList, Option: CategoryListOption };

export type CategoryPickerProps = {
  /** `inline`: classes for the chip's select (e.g. its max width in that list). */
  selectClassName?: string;
  tree: BudgetCategoryTree;
  /**
   * Only this type's tree is offered. `all`: both, under their headings, each ending with an Uncategorized to choose
   * (`uncategorizedOptionId`), for looking at a category rather than assigning one.
   */
  type: BudgetCategoryType | "all";
  /** A category or subcategory id; `null` (or an id not in the tree) reads as no category. */
  value: string | null;
  onChange: (categoryId: string | null) => void;
  /** The categorization rule's suggestion for the transaction (`matchRule`): marked in the list. */
  suggestedId?: string | null;
  /**
   * Where a transaction gets its category: a main category with subcategories cannot be chosen, it only opens and
   * closes them. One without subcategories can. Off by default (limits, replacements).
   */
  subcategoriesOnly?: boolean;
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

/** Searchable list of categories and subcategories, each with its icon in its category's colour. */
export const CategoryPicker = ({
  tree,
  type,
  value,
  onChange,
  suggestedId,
  subcategoriesOnly = false,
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

  const typeGroups = useMemo(
    () =>
      (type === "all" ? BUDGET_CATEGORY_TYPES : [type]).map((groupType) => ({
        label: t(`budget.categoryPicker.types.${groupType}`),
        options: [
          ...tree[groupType].flatMap((category): CategoryOption[] => [
            {
              value: category.id,
              label: category.name,
              icon: category.icon,
              color: category.color,
              parentName: null,
              parentId: null,
              hasChildren: category.subcategories.length > 0,
              isGroup: subcategoriesOnly && category.subcategories.length > 0,
            },
            ...category.subcategories.map((sub) => ({
              value: sub.id,
              label: sub.name,
              icon: categoryIconOf(category, sub),
              color: category.color,
              parentName: category.name,
              parentId: category.id,
              hasChildren: false,
              isGroup: false,
            })),
          ]),
          ...(type === "all"
            ? [
                {
                  value: uncategorizedOptionId(groupType),
                  label: t("budget.transactionFilters.uncategorized"),
                  icon: null,
                  color: null,
                  parentName: null,
                  parentId: null,
                  hasChildren: false,
                  isGroup: false,
                },
              ]
            : []),
        ],
      })),
    [tree, type, subcategoriesOnly, t],
  );
  const options = typeGroups.flatMap((group) => group.options);
  const selected = options.find((option) => option.value === value) ?? null;
  const fullName = (option: CategoryOption) => (option.parentName ? `${option.parentName} / ${option.label}` : option.label);
  const isInline = variant === "inline";
  // Main categories start collapsed, except those holding the chosen or the suggested subcategory; a search shows
  // every match
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        [selected, options.find((option) => option.value === suggestedId)].flatMap((option) =>
          option?.parentId ? [option.parentId] : option?.isGroup ? [option.value] : [],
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
  const toggleLabel = (option: CategoryOption) =>
    t(expanded.has(option.value) ? "budget.categoryPicker.collapse" : "budget.categoryPicker.expand", {
      category: option.label,
    });
  const [focusedParent, setFocusedParent] = useState<CategoryOption | null>(null);
  const focusedGroup = focusedParent?.isGroup ? focusedParent.value : null;

  const select = (
    <CategoryGroupsContext value={{ expanded, toggle, toggleLabel, setFocusedParent }}>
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
        // A new array each time: react-select numbers the shown options (what a screen reader follows) only when it changes
        options={type === "all" ? [...typeGroups] : options}
        components={listComponents}
        // The built-in messages read every row as an option to select
        ariaLiveMessages={
          subcategoriesOnly
            ? {
                guidance: ({ context }) => (context === "menu" ? t("budget.categoryPicker.guidance") : ""),
                // Elsewhere the focused row is read by itself (aria-activedescendant)
                onFocus: ({ context, focused, isSelected, isAppleDevice }) => {
                  if (context !== "menu" || !isAppleDevice) return "";
                  if (focused.isGroup) return toggleLabel(focused);
                  return isSelected ? t("budget.categoryPicker.selected", { category: focused.label }) : focused.label;
                },
              }
            : undefined
        }
        // On a group, Enter and Space open or close it and Tab leaves the list
        tabSelectsValue={focusedGroup === null}
        onKeyDown={(event) => {
          // Enter chooses the whole category here: the arrows open (right) and close (left) it
          if (type === "all" && focusedParent && !event.currentTarget.querySelector("input")?.value) {
            const isOpen = expanded.has(focusedParent.value);
            if (event.key === (isOpen ? "ArrowLeft" : "ArrowRight")) toggle(focusedParent.value);
          }
          if (focusedGroup === null || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          toggle(focusedGroup);
        }}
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
          if (data.isGroup) return false;
          return [data.label, data.parentName ?? ""].some((name) => name.toLowerCase().includes(query));
        }}
        formatOptionLabel={(option, { context, inputValue }) => {
          // Found by a search without its group above it, a subcategory says which category it is in
          const isFoundAlone = (subcategoriesOnly || type === "all") && inputValue.trim() !== "";
          const Icon = option.icon ? BUDGET_CATEGORY_ICON_COMPONENTS[option.icon] : CircleHelp;
          return (
            <span className={cn(styles.option, context === "menu" && option.parentName && !isFoundAlone && styles.subOption)}>
              {/* Inline, the icon is shown (and clickable) beside the select */}
              {!(isInline && context === "value") && (
                <Icon aria-hidden="true" className={cn(styles.icon, option.color && BUDGET_CATEGORY_COLOR_CLASSES[option.color])} />
              )}
              {context === "value" ? (
                <OverflowTooltip content={fullName(option)}>
                  <span className={styles.valueLabel}>{fullName(option)}</span>
                </OverflowTooltip>
              ) : (
                <span className={styles.label}>{isFoundAlone ? fullName(option) : option.label}</span>
              )}
              {context === "menu" && (option.value === suggestedId || option.hasChildren) && (
                <span className={styles.trailing}>
                  {option.value === suggestedId && (
                    <Badge variant="neutral" size="sm">
                      {t("budget.categoryPicker.suggested")}
                    </Badge>
                  )}
                  {option.isGroup && (
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(styles.expandIcon, expanded.has(option.value) && styles.expandIconOpen)}
                    />
                  )}
                  {option.hasChildren && !option.isGroup && (
                    // Its own click: the option itself still picks the main category
                    <button
                      type="button"
                      className={styles.expand}
                      aria-expanded={expanded.has(option.value)}
                      aria-label={toggleLabel(option)}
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
    </CategoryGroupsContext>
  );

  if (!isInline) return select;

  const Icon = selected?.icon ? BUDGET_CATEGORY_ICON_COMPONENTS[selected.icon] : CircleHelp;
  const tileClass = cn(
    styles.inlineIcon,
    selected?.color ? BUDGET_CATEGORY_COLOR_CLASSES[selected.color] : styles.uncategorizedIcon,
  );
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
