import { cva } from "@flaner/shared/utils";

export const balancesTabStyles = {
  root: "grid grid-cols-[minmax(0,1fr)] items-start gap-4 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]",
  settled: "flex items-center justify-center gap-2 px-4 py-8 text-sm text-success-text",
  settledIcon: "size-4 shrink-0",
  rows: "divide-y",
  personRow: "flex min-h-15 items-center gap-3 px-3.5 py-2",
  personAvatar: "size-9 text-sm",
  personBody: "flex min-w-0 flex-1 flex-col",
  personName: "truncate text-sm font-semibold text-foreground",
  personState: "truncate text-xs text-muted-foreground",
  personAmounts: "flex shrink-0 flex-col items-end",
};

export const personAmountVariants = cva("text-sm font-semibold tabular-nums", {
  variants: {
    tone: {
      positive: "text-success-text",
      negative: "text-danger-text",
      neutral: "text-muted-foreground",
    },
  },
});
