// The header (`BudgetRulesSection`) and the rows are separate grids: the same columns keep them aligned
export const RULE_TABLE_COLUMNS = "desktop:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_16rem_3.5rem] desktop:gap-x-4";

export const ruleRowStyles = {
  // Phone: counterparty + actions on one line, then the description keywords, then the category
  row: `grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 ${RULE_TABLE_COLUMNS}`,
  counterparty: "min-w-0 space-y-0.5",
  label: "truncate text-sm font-medium text-foreground",
  keywords: "flex min-w-0 flex-wrap gap-1",
  keyword: "flex min-w-0 max-w-full",
  // A `Badge` (neutral tag) to look at, as wide as its text
  keywordInput:
    "w-auto min-w-6 max-w-full field-sizing-content cursor-text border-border bg-muted text-xs font-semibold text-muted-foreground enabled:hover:border-input-border focus:bg-muted",
  meta: "flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground [&_svg]:size-3 [&_svg]:shrink-0",
  description:
    "col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground desktop:col-span-1 desktop:col-start-2 desktop:row-start-1",
  descriptionLabel: "desktop:sr-only",
  category: "col-span-2 min-w-0 desktop:col-span-1 desktop:col-start-3 desktop:row-start-1",
  actions: "col-start-2 row-start-1 flex justify-end desktop:col-start-4",
};
