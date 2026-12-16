export const summaryTotalsCardStyles = {
  list: "flex flex-col gap-3",
  // Label on the left; the amount and, under it, its change against last month on the right
  row: "grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5",
  label: "text-sm text-muted-foreground",
  value: "text-right text-base font-semibold tabular-nums text-foreground",
  income: "text-success-text",
  change: "flex max-md:col-span-2 md:col-start-2 items-center justify-end gap-1 text-xs text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0",
};
