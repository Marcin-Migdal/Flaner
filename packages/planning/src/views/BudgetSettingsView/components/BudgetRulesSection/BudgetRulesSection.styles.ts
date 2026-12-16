// The header and the rows (`RuleRow.styles`) are separate grids: the same columns keep them aligned
const TABLE_COLUMNS = "desktop:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_16rem_3.5rem] desktop:gap-x-4";

export const budgetRulesSectionStyles = {
  root: "space-y-3",
  header: "flex items-center gap-1",
  title: "text-base font-semibold text-foreground",
  hint: "text-sm text-muted-foreground",
  toolbar: "flex flex-wrap items-center justify-between gap-2",
  // Phone: the category filter shares a row with the view switch where both fit
  filters: "flex w-full max-sm:contents flex-wrap items-center gap-2 sm:w-auto",
  search: "w-full sm:w-sm",
  // By category: each group's card opens with its category, as a category picker shows it
  groupHeader: "flex items-center gap-2 border-b border-border-subtle px-4 py-2.5",
  groupIcon:
    "flex size-6 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-3.5",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  groupName: "min-w-0 flex-1 truncate text-sm font-semibold text-foreground",
  list: "divide-y divide-border",
  // Table from `desktop`: counterparty, "Description contains", category, actions (`columns` heads it)
  columns:
    `hidden rounded-t-2xl border-b border-border-subtle bg-surface-subtle px-4 py-2.5 text-xs font-medium text-muted-foreground desktop:grid ${TABLE_COLUMNS}`,
  empty: "px-4 py-6 text-center text-sm text-muted-foreground",
};
