export const splitOffRowStyles = {
  row: "transition-shadow",
  // The open part gets the same brand ring as an open transaction
  // Two open parts in a row meet square-edged, so their rings read as one stack
  open: "relative z-10 rounded-xl ring-1 ring-brand ring-inset has-[+li[data-open]]:rounded-b-none [[data-open]+&]:rounded-t-none",
  excluded: "[&>div:first-child]:opacity-60",
  // Phone: the category under the name, the amount and the chevron beside both
  summary:
    "flex min-h-11 cursor-pointer items-center gap-3 px-3 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:gap-y-1 py-1.5 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  static: "cursor-default",
  title: "flex min-w-0 flex-1 items-center gap-1.5",
  // Phone: an open part shows its texts whole (a tap opens it, so there is no tooltip)
  wholeText: "max-md:whitespace-normal max-md:[overflow-wrap:anywhere]",
  name: "truncate text-sm",
  category: "flex min-w-0 flex-[0.9] items-center gap-1.5 text-sm text-muted-foreground max-md:col-start-1 max-md:row-start-2 max-md:text-xs",
  categoryName: "truncate",
  icon: "flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-3.5",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  amounts: "shrink-0 max-md:row-span-2 max-md:row-start-1 max-md:col-start-2 md:w-32 text-right tabular-nums",
  amount: "block text-sm font-semibold",
  income: "text-success-text",
  amountMain: "block text-xs text-muted-foreground",
  chevron: "size-4 shrink-0 text-muted-foreground transition-transform max-md:col-start-3 max-md:row-span-2 max-md:row-start-1",
  chevronOpen: "rotate-180",
  details: "flex flex-col gap-2 px-3 pb-3",
  meta: "text-xs text-muted-foreground",
  actions: "flex flex-wrap gap-2",
  remove: "ml-auto",
};
