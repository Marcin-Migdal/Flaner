# CPU profiles of the untouched code paths, summed by package

Self time from sampled Chrome CPU profiles (100 µs interval, one run, unthrottled, unminified production build of the prototype with every option off). Browser built-ins such as `Intl`, `getComputedStyle` and `focus` are charged to the code that called them.

```text
import-first_render_Settings_to_Preview_.cpuprofile busy 455 ms
   138.4   30.4% react-dom
    67.1   14.7% @radix-ui/react-presence
    34.1    7.5% app: ImportPreviewStep.tsx
    21.9    4.8% i18next
    19.6    4.3% (garbage collector)
    18.8    4.1% app: TransactionRow.tsx
    17.6    3.9% react
    15.1    3.3% react-i18next
    14.8    3.3% react-select
    10.3    2.3% @babel/runtime
     8.1    1.8% lucide-react
     7.6    1.7% app: money.ts
     7.5    1.6% @emotion/react
     7.0    1.5% @emotion/serialize
     7.0    1.5% @radix-ui/react-tooltip
     6.0    1.3% @radix-ui/react-context
     5.2    1.1% date-fns
     4.9    1.1% app: categorizationRules.ts
     4.0    0.9% (playwright / unknown)
     3.4    0.8% @radix-ui/primitive
     3.1    0.7% @radix-ui/react-slot
     3.0    0.7% app: CategoryPicker.tsx
     2.6    0.6% @radix-ui/react-checkbox
     2.1    0.5% @radix-ui/react-compose-refs
```

```text
import-uncheck_a_row.cpuprofile busy 208 ms
    60.8   29.2% react-dom
    16.6    8.0% react
    16.2    7.8% i18next
    14.4    6.9% @babel/runtime
    11.4    5.5% (garbage collector)
    11.1    5.3% react-select
    10.3    5.0% app: TransactionRow.tsx
     7.5    3.6% lucide-react
     6.1    2.9% date-fns
     5.4    2.6% @radix-ui/react-slot
     3.9    1.9% @radix-ui/react-context
     3.8    1.8% app: categorizationRules.ts
     3.6    1.7% @emotion/react
     3.6    1.7% @emotion/serialize
     3.5    1.7% (playwright / unknown)
     3.5    1.7% @radix-ui/react-presence
     3.2    1.5% @emotion/utils
     3.1    1.5% app: money.ts
     2.5    1.2% @radix-ui/react-checkbox
     2.1    1.0% @radix-ui/react-tooltip
     2.0    0.9% react-i18next
     1.6    0.8% @radix-ui/react-use-controllable-state
     1.5    0.7% app: recurringSuggestions.ts
     1.5    0.7% @radix-ui/primitive
```

```text
import-commit_an_amount_Enter_.cpuprofile busy 198 ms
    53.7   27.1% react-dom
    20.6   10.4% i18next
    17.1    8.6% app: TransactionRow.tsx
    14.3    7.2% react-select
    12.5    6.3% react
     9.9    5.0% (garbage collector)
     9.2    4.6% @babel/runtime
     6.6    3.3% @emotion/react
     6.0    3.0% app: money.ts
     5.9    3.0% (playwright / unknown)
     5.0    2.5% lucide-react
     4.0    2.0% date-fns
     3.4    1.7% @radix-ui/react-tooltip
     2.4    1.2% app: categorizationRules.ts
     2.2    1.1% @radix-ui/react-slot
     2.1    1.0% @radix-ui/react-context
     2.0    1.0% @radix-ui/react-use-controllable-state
     2.0    1.0% @emotion/serialize
     1.7    0.9% app: recurringSuggestions.ts
     1.6    0.8% app: OverflowTooltip.tsx
     1.5    0.8% tailwind-merge
     1.5    0.7% @emotion/utils
     1.5    0.7% app: InlineEdit.tsx
     1.4    0.7% @radix-ui/primitive
```

```text
transactions-first_render_tab_switch_.cpuprofile busy 371 ms
   146.1   39.4% react-dom
    22.4    6.0% i18next
    19.8    5.3% (garbage collector)
    19.0    5.1% react-i18next
    16.6    4.5% react-select
    16.0    4.3% react
    14.8    4.0% app: TransactionRow.tsx
    13.9    3.7% @babel/runtime
     9.3    2.5% @radix-ui/react-slot
     8.0    2.2% (playwright / unknown)
     7.6    2.0% lucide-react
     7.1    1.9% app: money.ts
     7.0    1.9% @radix-ui/react-context
     6.5    1.8% @emotion/react
     6.2    1.7% @radix-ui/react-tooltip
     4.8    1.3% @radix-ui/react-presence
     4.6    1.2% @radix-ui/react-use-controllable-state
     4.0    1.1% app: categorizationRules.ts
     3.4    0.9% app: CategoryPicker.tsx
     3.0    0.8% @emotion/utils
     2.5    0.7% @emotion/serialize
     2.5    0.7% @radix-ui/react-checkbox
     2.5    0.7% tailwind-merge
     2.0    0.5% app: InlineEdit.tsx
```

```text
transactions-select_another_row.cpuprofile busy 192 ms
    56.4   29.3% react-dom
    23.4   12.1% app: TransactionRow.tsx
    16.5    8.6% i18next
    13.5    7.0% react
    11.1    5.8% @babel/runtime
    10.0    5.2% (garbage collector)
     7.6    4.0% react-select
     5.9    3.1% app: money.ts
     4.9    2.6% @radix-ui/react-slot
     4.5    2.4% lucide-react
     4.5    2.3% @emotion/react
     3.1    1.6% @radix-ui/react-compose-refs
     3.0    1.6% @radix-ui/react-popper
     2.9    1.5% @radix-ui/react-tooltip
     2.8    1.4% (playwright / unknown)
     2.4    1.2% react-i18next
     2.1    1.1% @radix-ui/react-context
     2.0    1.1% @radix-ui/react-presence
     1.9    1.0% app: categorizationRules.ts
     1.5    0.8% app: Select.tsx
     1.5    0.8% tailwind-merge
     1.0    0.5% app: InlineEdit.tsx
     1.0    0.5% app: button.tsx
     1.0    0.5% @emotion/utils
```

```text
transactions-commit_an_amount_Enter_.cpuprofile busy 539 ms
   160.9   29.8% react-dom
    48.3    8.9% i18next
    45.6    8.5% app: TransactionRow.tsx
    39.6    7.3% react
    32.1    6.0% react-select
    26.8    5.0% @babel/runtime
    21.8    4.0% (garbage collector)
    20.3    3.8% app: money.ts
    11.7    2.2% (playwright / unknown)
    10.3    1.9% tailwind-merge
    10.2    1.9% @emotion/serialize
     9.7    1.8% lucide-react
     8.1    1.5% @radix-ui/react-tooltip
     8.1    1.5% @emotion/react
     7.4    1.4% @radix-ui/react-slot
     6.6    1.2% @radix-ui/react-context
     6.0    1.1% @emotion/utils
     6.0    1.1% @radix-ui/react-checkbox
     6.0    1.1% app: categorizationRules.ts
     5.6    1.0% @radix-ui/react-compose-refs
     4.1    0.8% app: button.tsx
     3.7    0.7% app: CategoryPicker.tsx
     3.4    0.6% app: Select.tsx
     3.0    0.5% react-i18next
```

```text
rules-first_render_tab_switch_.cpuprofile busy 249 ms
    84.3   33.8% react-dom
    22.8    9.1% react-select
    18.9    7.6% react
    17.3    7.0% (garbage collector)
    14.7    5.9% i18next
    13.0    5.2% react-i18next
    11.6    4.7% @babel/runtime
     8.2    3.3% lucide-react
     6.1    2.5% (playwright / unknown)
     4.7    1.9% @emotion/serialize
     4.4    1.8% @radix-ui/react-context
     3.6    1.4% @radix-ui/react-presence
     3.5    1.4% @emotion/react
     3.4    1.4% @radix-ui/react-slot
     2.5    1.0% app: CategoryPicker.tsx
     2.5    1.0% app: button.tsx
     2.5    1.0% class-variance-authority
     2.4    1.0% tailwind-merge
     2.0    0.8% @radix-ui/react-tooltip
     2.0    0.8% @radix-ui/primitive
     2.0    0.8% app: Select.tsx
     1.6    0.6% @radix-ui/react-compose-refs
     1.5    0.6% app: categorizationRules.ts
     1.4    0.6% @tanstack/react-query
```

```text
rules-commit_a_keyword_Enter_.cpuprofile busy 348 ms
   106.7   30.6% react-dom
    31.5    9.0% react
    31.4    9.0% react-select
    30.0    8.6% @babel/runtime
    25.4    7.3% i18next
    18.6    5.4% (garbage collector)
    12.5    3.6% @emotion/react
    11.0    3.2% lucide-react
     9.1    2.6% @emotion/serialize
     7.3    2.1% @radix-ui/react-tooltip
     7.3    2.1% @radix-ui/react-slot
     6.5    1.9% @emotion/utils
     5.9    1.7% @radix-ui/react-compose-refs
     4.9    1.4% @radix-ui/react-context
     4.8    1.4% app: categorizationRules.ts
     4.0    1.1% react-i18next
     3.5    1.0% class-variance-authority
     3.5    1.0% (playwright / unknown)
     2.8    0.8% app: BudgetRulesSection.tsx
     2.5    0.7% @radix-ui/react-presence
     2.0    0.6% @radix-ui/react-primitive
     2.0    0.6% tailwind-merge
     2.0    0.6% app: Select.tsx
     1.5    0.4% @radix-ui/react-use-controllable-state
```

```text
rules-open_the_edit_dialog.cpuprofile busy 182 ms
    55.0   30.2% @radix-ui/react-focus-scope
    35.4   19.5% react-dom
    11.0    6.1% react-select
     9.1    5.0% react
     8.6    4.7% i18next
     7.9    4.3% @babel/runtime
     7.8    4.3% @radix-ui/react-presence
     6.5    3.5% (garbage collector)
     4.1    2.3% lucide-react
     3.9    2.2% @emotion/serialize
     3.5    1.9% @emotion/react
     3.0    1.7% (playwright / unknown)
     2.7    1.5% aria-hidden
     2.7    1.5% @radix-ui/react-slot
     2.1    1.1% app: BudgetRulesSection.tsx
     2.0    1.1% tailwind-merge
     1.5    0.8% @radix-ui/react-context
     1.4    0.8% @radix-ui/react-tooltip
     1.0    0.6% react-remove-scroll-bar
     1.0    0.5% @radix-ui/primitive
     1.0    0.5% react-hook-form
     1.0    0.5% @emotion/utils
     1.0    0.5% @radix-ui/react-primitive
     0.9    0.5% @radix-ui/react-popper
```

```text
categories-first_render_tab_switch_.cpuprofile busy 29 ms
     9.1   31.4% react-dom
     3.4   11.7% i18next
     2.2    7.4% @radix-ui/react-slot
     2.0    6.9% @radix-ui/react-presence
     1.1    3.9% @dnd-kit/core
     1.1    3.7% (garbage collector)
     1.0    3.6% lucide-react
     1.0    3.5% @dnd-kit/utilities
     1.0    3.4% @radix-ui/react-context
     1.0    3.3% @dnd-kit/sortable
     0.7    2.5% tailwind-merge
     0.6    1.9% @radix-ui/react-use-controllable-state
     0.5    1.8% react-i18next
     0.5    1.7% react-router
     0.5    1.7% app: ListItem.tsx
     0.5    1.7% app: useHashTab.ts
     0.5    1.7% app: SortableList.tsx
     0.5    1.7% app: BudgetCategoryDialog.tsx
     0.5    1.7% react
     0.5    1.6% @radix-ui/react-tabs
     0.5    1.6% clsx
     0.4    1.5% app: cn.ts
```

```text
categories-drag_pick_up.cpuprofile busy 50 ms
    14.6   29.1% react-dom
     7.0   13.9% (garbage collector)
     4.5    9.0% i18next
     4.3    8.5% lucide-react
     3.4    6.8% @radix-ui/react-context
     3.0    6.0% @dnd-kit/core
     2.1    4.2% (playwright / unknown)
     1.8    3.5% @dnd-kit/utilities
     1.7    3.4% @radix-ui/react-dropdown-menu
     1.0    2.1% clsx
     1.0    2.0% @radix-ui/react-use-controllable-state
     1.0    2.0% class-variance-authority
     1.0    2.0% @radix-ui/react-slot
     0.9    1.7% @dnd-kit/sortable
     0.5    1.0% @radix-ui/react-presence
     0.5    1.0% app: SortableList.tsx
     0.5    1.0% @radix-ui/react-menu
     0.5    1.0% scheduler
     0.5    1.0% react
     0.3    0.6% @radix-ui/react-compose-refs
     0.1    0.3% app: CategoryTreeCard.tsx
```

```text
categories-open_a_row_menu.cpuprofile busy 33 ms
    10.5   31.5% @floating-ui/utils
     9.1   27.5% @radix-ui/react-menu
     4.0   12.1% react-dom
     3.0    9.0% @floating-ui/dom
     2.0    5.9% @radix-ui/react-presence
     1.2    3.6% react-remove-scroll-bar
     1.0    3.1% @radix-ui/react-popper
     0.6    1.7% @radix-ui/react-context
     0.6    1.7% @radix-ui/react-dismissable-layer
     0.5    1.6% @floating-ui/core
     0.4    1.1% aria-hidden
     0.2    0.5% @radix-ui/react-dropdown-menu
     0.1    0.4% @radix-ui/primitive
     0.1    0.2% use-callback-ref
     0.0    0.1% @radix-ui/react-slot
     0.0    0.1% react
```
