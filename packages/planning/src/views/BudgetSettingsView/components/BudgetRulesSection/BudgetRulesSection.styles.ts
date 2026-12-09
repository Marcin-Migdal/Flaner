export const budgetRulesSectionStyles = {
  root: "space-y-3",
  header: "space-y-1",
  title: "text-base font-semibold text-foreground",
  hint: "text-sm text-muted-foreground",
  // Desktop: expense and income side by side, like Categories; phone: stacked
  grid: "grid gap-6 lg:grid-cols-2 lg:items-start",
  panel: "min-w-0",
  panelTitle: "flex items-center gap-2 text-base font-semibold text-foreground",
  // Same columns as `row`: title over the counterparty, search over the category and delete
  panelHeader:
    "grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_14rem_2rem]",
  search: "col-span-2 min-w-0 sm:col-span-2 sm:col-start-2",
  list: "divide-y divide-border-subtle",
  // Phone and narrow cards: counterparty + delete on one line, the category below; wide: one line
  // The delete column has a fixed width (the 32 px icon button), so the header's search, which has no button
  // under it, starts where the pickers do
  row: "grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-3 gap-y-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_14rem_2rem]",
  counterparty: "min-w-0 space-y-0.5",
  label: "block truncate text-sm font-medium text-foreground",
  keyword: "w-full text-sm font-medium",
  meta: "flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground",
  category: "col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1",
  delete: "col-start-2 row-start-1 sm:col-start-3",
  empty: "py-6 text-center text-sm text-muted-foreground",
};
