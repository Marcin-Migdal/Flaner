export const summaryLargestCardStyles = {
  list: "flex flex-col divide-y divide-border-subtle",
  row: "flex min-h-14 items-center gap-2 md:gap-3 rounded-md px-1 py-1.5 text-foreground outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring",
  rank: "w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground",
  tile: "flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-4",
  uncategorizedTile: "border-dashed text-muted-foreground",
  text: "flex min-w-0 flex-1 flex-col gap-0.5",
  payee: "truncate text-sm font-medium",
  // Phone: wraps, so the date (what tells two payments of a payee apart) is never cut off
  meta: "md:truncate text-xs tabular-nums text-muted-foreground",
  amount: "text-sm font-semibold whitespace-nowrap tabular-nums",
  chevron: "size-4 shrink-0 text-muted-foreground",
  empty: "text-sm text-muted-foreground",
};
