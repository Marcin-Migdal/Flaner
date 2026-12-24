import { cva } from "@flaner/shared/utils";

// Heights must match fitGroups.ts
export const groupRowVariants = cva(
  "flex items-center gap-3 rounded-lg hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  {
    variants: {
      isHeading: { true: "h-10", false: "h-12" },
    },
  },
);

export const groupRowStyles = {
  name: "min-w-0 flex-1 truncate text-sm font-semibold text-foreground",
  balances: "flex shrink-0 flex-col items-end font-semibold tabular-nums",
  more: "text-xs leading-4 text-muted-foreground",
  tooltipLine: "block",
};

export const groupBalanceVariants = cva("whitespace-nowrap", {
  variants: {
    tone: {
      positive: "text-success-text",
      negative: "text-danger-text",
      neutral: "text-muted-foreground",
    },
    isFirst: { true: "text-sm leading-5", false: "text-xs leading-4" },
  },
});
