import { cn, cva } from "@flaner/shared/utils";

// Heights must match fitPlan.ts
export const recurringHeadingVariants = cva("truncate text-xs leading-4 text-muted-foreground", {
  variants: {
    isColumn: { true: "h-6 pt-1", false: "h-9 border-t border-border pt-4" },
  },
});

export const recurringSectionVariants = cva("min-w-0", {
  variants: {
    isColumn: { true: "border-l border-border pl-4", false: "" },
  },
});

export const recurringListStyles = {
  list: "divide-y divide-border",
  item: "h-10",
  row: cn(
    "flex h-full items-center gap-2 rounded-lg hover:bg-surface-hover",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  ),
  // The first line has the name, the second the rest
  narrowRow: "flex-col items-stretch justify-center gap-0",
  date: "w-12 shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums",
  // Gives way to the amount, down to a few letters
  name: "min-w-10 flex-1 truncate text-sm text-foreground",
  narrowName: "truncate text-sm leading-4 text-foreground",
  narrowLine: "flex min-w-0 items-center justify-between gap-2 text-xs leading-5 text-muted-foreground tabular-nums",
  // Gives way to the amount, down to a few letters
  narrowStatus: "min-w-6 flex-1 truncate",
  overdue: "text-warning-text",
};
