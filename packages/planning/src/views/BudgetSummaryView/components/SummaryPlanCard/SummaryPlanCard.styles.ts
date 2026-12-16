export const summaryPlanCardStyles = {
  amounts: "flex items-baseline justify-between gap-3",
  value: "text-base font-semibold tabular-nums text-foreground",
  percent: "text-sm tabular-nums text-muted-foreground",
  // The fade at the list's end takes the gap above it as its own
  limits: "gap-3 lg:after:-mt-3",
  limit: "flex flex-col gap-1",
  // Desktop: one line, a long name cut off (with a tooltip); phone: the amounts wrap under it, still on the right
  limitHeader: "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 lg:flex-nowrap",
  limitName: "min-w-0 truncate text-sm text-foreground",
  limitValue: "ml-auto shrink-0 text-sm whitespace-nowrap tabular-nums text-muted-foreground",
  over: "inline-flex items-center gap-1 text-xs font-medium text-danger-text [&_svg]:size-3.5 [&_svg]:shrink-0",
  empty: "text-sm text-muted-foreground",
};
