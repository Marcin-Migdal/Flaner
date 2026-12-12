export const splitOffRowStyles = {
  row: "transition-shadow",
  // The open part gets the same brand ring as an open transaction
  // Two open parts in a row meet square-edged, so their rings read as one stack
  open: "relative z-10 rounded-xl ring-1 ring-brand ring-inset has-[+li[data-open]]:rounded-b-none [[data-open]+&]:rounded-t-none",
  excluded: "[&>div:first-child]:opacity-60",
  summary:
    "flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  static: "cursor-default",
  title: "flex min-w-0 flex-1 items-center gap-1.5",
  name: "truncate text-sm",
  category: "flex min-w-0 flex-[0.9] items-center gap-1.5 text-sm text-muted-foreground",
  categoryName: "truncate",
  icon: "flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-3.5",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  amounts: "w-32 shrink-0 text-right tabular-nums",
  amount: "block text-sm font-semibold",
  income: "text-success-text",
  amountMain: "block text-xs text-muted-foreground",
  chevron: "size-4 shrink-0 text-muted-foreground transition-transform",
  chevronOpen: "rotate-180",
  details: "flex flex-col gap-2 px-3 pb-3",
  meta: "text-xs text-muted-foreground",
  actions: "flex flex-wrap gap-2",
  remove: "ml-auto",
};
