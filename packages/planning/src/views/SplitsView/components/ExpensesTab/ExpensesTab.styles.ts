export const expensesTabStyles = {
  tools: "flex shrink-0 items-center gap-1 py-0.5",
  monthHeader:
    "flex items-baseline justify-between gap-3 border-b px-3.5 pt-3.5 pb-1 text-xs font-semibold text-muted-foreground",
  // "grudzień 2026" from date-fns
  monthLabel: "first-letter:uppercase",
  monthTotal: "text-right tabular-nums",
  rows: "divide-y border-b [section:last-child>&]:border-b-0",
  skeletons: "divide-y",
  skeleton: "m-3.5 h-9 animate-pulse rounded-xl bg-surface-subtle",
};
