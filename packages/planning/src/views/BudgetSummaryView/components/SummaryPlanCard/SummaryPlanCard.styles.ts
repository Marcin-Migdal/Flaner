export const summaryPlanCardStyles = {
  amounts: "flex items-baseline justify-between gap-3",
  value: "text-base font-semibold tabular-nums text-foreground",
  percent: "text-sm tabular-nums text-muted-foreground",
  // The fade at the list's end takes the gap above it as its own
  limits: "gap-3 lg:after:-mt-3",
  limit: "flex flex-col gap-1",
  // One line: a long name is cut off (with a tooltip), the amounts never are
  limitHeader: "flex items-baseline justify-between gap-3",
  limitName: "text-sm text-foreground",
  limitValue: "shrink-0 text-sm whitespace-nowrap tabular-nums text-muted-foreground",
  over: "inline-flex items-center gap-1 text-xs font-medium text-danger-text [&_svg]:size-3.5 [&_svg]:shrink-0",
  empty: "text-sm text-muted-foreground",
};
