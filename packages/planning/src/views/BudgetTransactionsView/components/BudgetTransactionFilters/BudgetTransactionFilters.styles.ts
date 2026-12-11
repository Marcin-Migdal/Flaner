export const budgetTransactionFiltersStyles = {
  root: "flex flex-wrap items-center gap-2",
  activeTrigger: "border-brand/50",
  count: "rounded-full bg-brand px-1.5 text-xs font-semibold text-brand-foreground tabular-nums",
  menu: "max-h-96 overflow-y-auto",
  help: "max-w-xs whitespace-pre-line text-pretty",
  // As the category picker's options: the category's icon in its colour, subcategories indented
  categoryItem: "gap-2",
  categoryIcon: "size-4 shrink-0",
  uncategorizedIcon: "text-muted-foreground",
  categoryName: "min-w-0 flex-1 truncate",
  subItem: "pl-14",
  expand:
    "-my-1 ml-auto flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
  expandIcon: "size-4 transition-transform",
  expandIconOpen: "rotate-180",
};
