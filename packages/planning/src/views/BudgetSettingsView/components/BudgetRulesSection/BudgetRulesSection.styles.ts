export const budgetRulesSectionStyles = {
  root: "space-y-3",
  header: "space-y-1",
  title: "text-base font-semibold text-foreground",
  hint: "text-sm text-muted-foreground",
  toolbar: "flex flex-wrap items-center justify-between gap-2",
  filters: "flex w-full flex-wrap items-center gap-2 sm:w-auto",
  search: "w-full sm:w-sm",
  // By category: each group's card opens with its category, as a category picker shows it
  groupHeader: "flex items-center gap-2 border-b border-border-subtle px-4 py-2.5",
  groupIcon:
    "flex size-6 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-3.5",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  groupName: "min-w-0 flex-1 truncate text-sm font-semibold text-foreground",
  list: "divide-y divide-border",
  // Phone: counterparty + delete on one line, the category below; desktop: one line
  row: "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_16rem_auto]",
  counterparty: "min-w-0 space-y-0.5",
  label: "flex min-w-0 items-baseline gap-2 truncate text-sm font-medium text-foreground",
  account: "shrink-0 text-xs font-normal text-muted-foreground",
  keywords: "flex flex-wrap gap-1",
  meta: "flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground",
  category: "col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1",
  delete: "col-start-2 row-start-1 sm:col-start-3",
  empty: "px-4 py-6 text-center text-sm text-muted-foreground",
};
