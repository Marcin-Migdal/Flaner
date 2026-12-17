import { useIsMobile } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Badge, CustomMenu, CustomMenuList, Field, Select, type SelectOption } from "@flaner/ui-components";
import { OverflowTooltip } from "@flaner/ui-components";
import { ChevronDown, CircleHelp } from "lucide-react";
import { createContext, use, useEffect, useId, useMemo, useState, type ReactNode } from "react";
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

type ActivatedProps = {
  /** Focuses the select on mount (it replaces the focused or pressed static chip). */
  focusOnMount?: boolean;
  /** Opens the list on that first focus (the static chip was pressed). */
  startOpen?: boolean;
};

/** The react-select picker itself; `CategoryPicker` shows a static chip in its place until an inline one is used. */
export const SelectCategoryPicker = ({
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
  focusOnMount = false,
  startOpen = false,
}: CategoryPickerProps & ActivatedProps) => {
  const { t } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const [openOnFocus, setOpenOnFocus] = useState(startOpen);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  // The focus the static chip had (or was pressed for) moves to the real input
  useEffect(() => {
    if (focusOnMount) document.getElementById(inputId)?.focus();
  }, [focusOnMount, inputId]);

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
        id={inputId}
        aria-label={ariaLabel}
        // Only the focus that replaced a pressed static chip opens the list (as the press would have)
        openMenuOnFocus={openOnFocus}
        onMenuOpen={() => setOpenOnFocus(false)}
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

  return (
    <InlineFrame selected={selected} confirmed={confirmed} onConfirm={onConfirm} iconMark={iconMark} disabled={disabled}>
      {select}
    </InlineFrame>
  );
};

type InlineFrameProps = Pick<CategoryPickerProps, "confirmed" | "onConfirm" | "iconMark" | "disabled"> & {
  selected: Pick<CategoryOption, "label" | "icon" | "color"> | null;
  children: ReactNode;
};

/** The inline picker's icon tile (the confirm button while unconfirmed) beside the chip. */
const InlineFrame = ({ selected, confirmed, onConfirm, iconMark, disabled, children }: InlineFrameProps) => {
  const { t } = usePlanningTranslations();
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
      {children}
    </span>
  );
};

/** The chosen category of the tree as the inline chip shows it: its own name, full name, icon and colour. */
const findSelected = (tree: BudgetCategoryTree, type: CategoryPickerProps["type"], value: string | null) => {
  for (const category of type === "all" ? BUDGET_CATEGORY_TYPES.flatMap((groupType) => tree[groupType]) : tree[type]) {
    if (category.id === value) return { label: category.name, fullName: category.name, icon: category.icon, color: category.color };
    const sub = category.subcategories.find(({ id }) => id === value);
    if (sub) {
      return {
        label: sub.name,
        fullName: `${category.name} / ${sub.name}`,
        icon: categoryIconOf(category, sub),
        color: category.color,
      };
    }
  }
  return null;
};

type Activation = "focus" | "press";

/**
 * The closed inline picker as plain markup: the same box and classes as react-select's closed control (its own
 * layout styles as utilities) and a real `<input role="combobox">` with the same name. The first focus or press
 * mounts the real picker in its place. A long list then pays for markup instead of a react-select per row.
 * Keep it in step with `Select` (`CategoryPicker.stories.tsx` shows both).
 */
export const StaticCategoryChip = ({
  tree,
  type,
  value,
  placeholder,
  disabled = false,
  id,
  confirmed = true,
  onConfirm,
  iconMark,
  "aria-label": ariaLabel,
  selectClassName,
  onActivate,
}: CategoryPickerProps & { onActivate: (how: Activation) => void }) => {
  const { t } = usePlanningTranslations();
  const placeholderId = useId();
  const selected = findSelected(tree, type, value);

  return (
    <InlineFrame selected={selected} confirmed={confirmed} onConfirm={onConfirm} iconMark={iconMark} disabled={disabled}>
      <Field
        data-invalid={false}
        data-disabled={disabled}
        className={cn(styles.inlineSelect, selectClassName, styles.staticField)}
      >
        <div className={styles.staticBox}>
          <div className={cn(styles.staticContainer, disabled && styles.staticContainerDisabled)}>
            {/* react-select opens on a press of its control, not on a click */}
            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the input inside is the control's focusable part */}
            <div
              className={cn(styles.chipControl, styles.staticControl)}
              onMouseDown={(event) => {
                if (disabled || event.button !== 0) return;
                // The real picker takes the focus once it is mounted
                event.preventDefault();
                onActivate("press");
              }}
            >
              <div className={cn(styles.chipValue, styles.staticValue)}>
                {selected ? (
                  <div className={styles.staticSingleValue}>
                    <span className={styles.option}>
                      <OverflowTooltip content={selected.fullName}>
                        <span className={styles.valueLabel}>{selected.fullName}</span>
                      </OverflowTooltip>
                    </span>
                  </div>
                ) : (
                  <div id={placeholderId} className={styles.staticPlaceholder}>
                    {placeholder ?? t("budget.categoryPicker.placeholder")}
                  </div>
                )}
                <div className={cn(styles.staticInputContainer, disabled && styles.staticInputHidden)} data-value="">
                  {/* As react-select's closed input: it names no list until one is open */}
                  {/* eslint-disable-next-line jsx-a11y/role-has-required-aria-props */}
                  <input role="combobox"
                    id={id}
                    className={styles.staticInput}
                    type="text"
                    defaultValue=""
                    disabled={disabled}
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-autocomplete="list"
                    aria-expanded={false}
                    aria-haspopup
                    aria-label={ariaLabel}
                    aria-describedby={selected ? undefined : placeholderId}
                    onFocus={() => onActivate("focus")}
                  />
                </div>
              </div>
              <div className={cn(styles.chipIndicators, styles.staticIndicators)}>
                <span className={styles.staticSeparator} />
                <div className={styles.staticIndicator} aria-hidden="true">
                  <ChevronDownIcon />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Field>
    </InlineFrame>
  );
};

/** react-select's own dropdown chevron. */
const ChevronDownIcon = () => (
  <svg height="20" width="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false" className={styles.staticSvg}>
    <path d="M4.516 7.548c0.436-0.446 1.043-0.481 1.576 0l3.908 3.747 3.908-3.747c0.533-0.481 1.141-0.446 1.574 0 0.436 0.445 0.408 1.197 0 1.615-0.406 0.418-4.695 4.502-4.695 4.502-0.217 0.223-0.502 0.335-0.787 0.335s-0.57-0.112-0.789-0.335c0 0-4.287-4.084-4.695-4.502s-0.436-1.17 0-1.615z" />
  </svg>
);

/**
 * Searchable list of categories and subcategories, each with its icon in its category's colour. Inline (a
 * list row) it is a static chip until it is focused or pressed.
 */
export const CategoryPicker = (props: CategoryPickerProps) => {
  const [activation, setActivation] = useState<Activation | null>(null);
  if (props.variant !== "inline") return <SelectCategoryPicker {...props} />;
  if (!activation) return <StaticCategoryChip {...props} onActivate={setActivation} />;
  return <SelectCategoryPicker {...props} focusOnMount startOpen={activation === "press"} />;
};
